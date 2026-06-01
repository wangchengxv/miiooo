import io
import re
import zipfile
from math import gcd
from pathlib import Path
from urllib.parse import quote, unquote, urlparse
from uuid import UUID

import httpx
from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import func as sa_func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import async_session, get_db
from app.dependencies import get_current_user
from app.models.asset import Asset
from app.models.audio_clip import AudioClip
from app.models.gen_task import GenTask
from app.models.model_config import ModelConfig
from app.models.notification import Notification
from app.models.project import Project
from app.models.user import User
from app.models.video_clip import VideoClip
from app.services.asset_recycle import apply_asset_visibility, mark_asset_deleted
from app.services.image_gen import image_gen_service
from app.services.model_capabilities import resolve_user_model, validate_image_request
from app.services.media_storage import (
    delete_managed_upload,
    is_managed_upload_url,
    persist_remote_file,
    persist_uploaded_file,
    resolve_upload_path,
)
from app.services.user_api_key import get_user_model_provider_runtime
from app.services.visual_styles import append_visual_styles
from app.utils.url_security import validate_outbound_url

router = APIRouter()

ALLOWED_MEDIA_TYPES = {"image", "audio", "video"}
ALLOWED_IMAGE_CATEGORIES = {"character", "scene", "prop", "storyboard", "reference"}
WORKBENCH_IMAGE_SOURCES = {"workbench_image", "workbench_upload"}
IMAGE_ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".webp"}
IMAGE_ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/png", "image/gif", "image/webp"}
MAX_WORKBENCH_IMAGE_SIZE = 20 * 1024 * 1024
async def _get_project(project_id: str, user: User, db: AsyncSession) -> Project:
    result = await db.execute(
        select(Project).where(Project.id == UUID(project_id), Project.user_id == user.id)
    )
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="项目不存在")
    return project


async def _get_default_image_model(user_id: UUID, db: AsyncSession) -> str:
    default_result = await db.execute(
        select(ModelConfig).where(
            ModelConfig.user_id == user_id,
            ModelConfig.category == "image",
            ModelConfig.is_enabled == True,
            ModelConfig.is_default == True,
        )
    )
    default_model = default_result.scalar_one_or_none()
    if default_model:
        return default_model.model_id

    fallback_result = await db.execute(
        select(ModelConfig).where(
            ModelConfig.user_id == user_id,
            ModelConfig.category == "image",
            ModelConfig.is_enabled == True,
        )
    )
    fallback_model = fallback_result.scalar_one_or_none()
    if fallback_model:
        return fallback_model.model_id

    return "dall-e-3"


async def _create_notification(
    db: AsyncSession,
    user_id: UUID,
    notif_type: str,
    title: str,
    content: str | None = None,
    link: str | None = None,
):
    notif = Notification(
        user_id=user_id,
        type=notif_type,
        title=title,
        content=content,
        link=link,
    )
    db.add(notif)
    await db.commit()


class WorkbenchTaskResponse(BaseModel):
    id: str
    user_id: str
    project_id: str
    task_type: str
    status: str
    total_count: int
    success_count: int
    fail_count: int
    model: str | None
    size: str | None
    params: dict | None
    results: list | None
    created_at: str
    updated_at: str


def _task_to_response(task: GenTask) -> WorkbenchTaskResponse:
    return WorkbenchTaskResponse(
        id=str(task.id),
        user_id=str(task.user_id),
        project_id=str(task.project_id),
        task_type=task.task_type,
        status=task.status,
        total_count=task.total_count,
        success_count=task.success_count,
        fail_count=task.fail_count,
        model=task.model,
        size=task.size,
        params=task.params,
        results=task.results,
        created_at=task.created_at.isoformat(),
        updated_at=task.updated_at.isoformat(),
    )


def _sanitize_zip_segment(value: str | None) -> str:
    cleaned = re.sub(r'[\\/:*?"<>|]+', "_", (value or "").strip())
    return cleaned or "project"


def _extract_ratio_from_size(size: str | None) -> str | None:
    if not size or "x" not in size.lower():
        return None

    left, right = size.lower().split("x", 1)
    if not left.isdigit() or not right.isdigit():
        return None

    width = int(left)
    height = int(right)
    if width <= 0 or height <= 0:
        return None

    divisor = gcd(width, height)
    return f"{width // divisor}:{height // divisor}"


def _normalize_string_list(value: object) -> list[str]:
    if value is None:
        return []
    if isinstance(value, str):
        cleaned = value.strip()
        return [cleaned] if cleaned else []
    if not isinstance(value, list):
        return []

    normalized: list[str] = []
    for item in value:
        if item is None:
            continue
        cleaned = str(item).strip()
        if cleaned:
            normalized.append(cleaned)
    return normalized


def _resolve_workbench_reference_images(payload: dict | None) -> list[str]:
    data = payload or {}
    return _normalize_string_list(
        data.get("reference_images") or data.get("referenceImages")
    )


def _resolve_workbench_aspect_ratio(payload: dict | None, size: str | None) -> str | None:
    data = payload or {}
    return (
        _normalize_workbench_aspect_ratio(data.get("aspect_ratio"))
        or _normalize_workbench_aspect_ratio(data.get("aspectRatio"))
        or _normalize_workbench_aspect_ratio(data.get("ratio"))
        or _extract_ratio_from_size(size)
    )


def _resolve_workbench_resolution(payload: dict | None, size: str | None) -> str | None:
    data = payload or {}
    return (
        _normalize_workbench_resolution(data.get("resolution"))
        or _infer_workbench_resolution_from_size(size)
        or size
    )


def _normalize_workbench_aspect_ratio(value: object) -> str | None:
    if value is None:
        return None
    normalized = str(value).strip().replace(" ", "")
    return normalized or None


def _normalize_workbench_resolution(value: object) -> str | None:
    if value is None:
        return None
    normalized = str(value).strip().upper()
    return normalized or None


def _infer_workbench_resolution_from_size(size: str | None) -> str | None:
    normalized = (size or "").strip().lower()
    size_map = {
        "1024x1024": "1K",
        "1536x1024": "2K",
        "1024x1536": "2K",
        "1792x1024": "2K",
        "1024x1792": "2K",
        "1k": "1K",
        "2k": "2K",
        "4k": "4K",
    }
    return size_map.get(normalized)


def _is_workbench_managed_image(asset: Asset) -> bool:
    metadata = asset.metadata_json or {}
    source = metadata.get("source")
    if source in WORKBENCH_IMAGE_SOURCES:
        return True
    return source == "upload" and metadata.get("uploaded_via") == "workbench"


def _normalize_requested_image_sources(sources: str | None) -> set[str] | None:
    if not sources:
        return None

    raw_sources = {item.strip().lower() for item in sources.split(",") if item.strip()}
    normalized: set[str] = set()
    for item in raw_sources:
        if item in {"generated", "workbench_image"}:
            normalized.add("workbench_image")
        elif item in {"uploaded", "workbench_upload", "upload"}:
            normalized.add("workbench_upload")
        else:
            raise HTTPException(status_code=422, detail=f"不支持的图片来源: {item}")
    return normalized


async def _read_media_bytes(url: str, timeout: float) -> bytes:
    if url.startswith("/uploads/"):
        local_path = resolve_upload_path(url)
        if not local_path.exists() or not local_path.is_file():
            raise FileNotFoundError(f"本地文件不存在: {url}")
        return local_path.read_bytes()

    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"}:
        raise ValueError(f"不支持的下载地址: {url}")
    safe_url = validate_outbound_url(url, label="工作台资源地址")

    async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
        response = await client.get(safe_url)
        response.raise_for_status()
        return response.content


def _build_download_filename(asset: Asset, fallback_index: int) -> str:
    parsed = urlparse(asset.file_url)
    suffix = Path(unquote(parsed.path or asset.file_url)).suffix.lower() or ".png"
    safe_name = _sanitize_zip_segment(asset.name or f"image_{fallback_index}")
    return f"{safe_name}_{fallback_index}{suffix}"


class WorkbenchImageCard(BaseModel):
    id: str
    asset_id: str | None = None
    name: str
    category: str
    thumbnail_url: str
    thumbnailUrl: str
    original_url: str
    originalUrl: str
    aspect_ratio: str | None = None
    aspectRatio: str | None = None
    resolution: str | None = None
    model: str | None = None
    prompt: str | None = None
    reference_images: list[str] = []
    referenceImages: list[str] = []
    created_at: str
    createdAt: str
    is_liked: bool
    isLiked: bool
    is_owner: bool = True
    isOwner: bool = True
    source: str | None = None
    metadata_json: dict | None = None


def _asset_to_image_card(asset: Asset) -> WorkbenchImageCard:
    metadata = asset.metadata_json or {}
    reference_images = _resolve_workbench_reference_images(metadata)
    ratio = _resolve_workbench_aspect_ratio(metadata, asset.size)
    resolution = _resolve_workbench_resolution(metadata, asset.size)
    created_at = asset.created_at.isoformat()
    thumbnail_url = asset.thumbnail_url or asset.file_url

    return WorkbenchImageCard(
        id=str(asset.id),
        asset_id=str(asset.id),
        name=asset.name,
        category=asset.category,
        thumbnail_url=thumbnail_url,
        thumbnailUrl=thumbnail_url,
        original_url=asset.file_url,
        originalUrl=asset.file_url,
        aspect_ratio=ratio,
        aspectRatio=ratio,
        resolution=resolution,
        model=asset.model,
        prompt=asset.prompt,
        reference_images=reference_images,
        referenceImages=reference_images,
        created_at=created_at,
        createdAt=created_at,
        is_liked=asset.is_starred,
        isLiked=asset.is_starred,
        is_owner=True,
        isOwner=True,
        source=metadata.get("source"),
        metadata_json=metadata,
    )


def _task_result_to_image_card(task: GenTask, result: dict) -> WorkbenchImageCard:
    params = task.params or {}
    fallback_url = str(result.get("url") or "")
    reference_images = _resolve_workbench_reference_images(params)
    ratio = _resolve_workbench_aspect_ratio(params, task.size)
    resolution = _resolve_workbench_resolution(params, task.size)
    created_at = task.updated_at.isoformat()
    fallback_id = str(result.get("asset_id") or f"{task.id}:{result.get('index', 0)}")
    name = params.get("asset_name") or "工作台图片"

    return WorkbenchImageCard(
        id=fallback_id,
        asset_id=str(result.get("asset_id")) if result.get("asset_id") else None,
        name=name,
        category=str(params.get("category") or "reference"),
        thumbnail_url=fallback_url,
        thumbnailUrl=fallback_url,
        original_url=fallback_url,
        originalUrl=fallback_url,
        aspect_ratio=ratio,
        aspectRatio=ratio,
        resolution=resolution,
        model=task.model,
        prompt=str(params.get("prompt") or ""),
        reference_images=reference_images,
        referenceImages=reference_images,
        created_at=created_at,
        createdAt=created_at,
        is_liked=False,
        isLiked=False,
        is_owner=True,
        isOwner=True,
        source="workbench_image",
        metadata_json={
            "task_id": str(task.id),
            "source": "workbench_image",
            "aspect_ratio": ratio,
            "ratio": ratio,
            "resolution": resolution,
            "reference_images": reference_images,
            "referenceImages": reference_images,
        },
    )


async def _build_task_image_cards(task: GenTask, db: AsyncSession) -> list[WorkbenchImageCard]:
    result_items = task.results or []
    asset_ids = [
        UUID(item["asset_id"])
        for item in result_items
        if item.get("success") and item.get("asset_id")
    ]
    asset_map: dict[str, Asset] = {}
    if asset_ids:
        asset_result = await db.execute(select(Asset).where(Asset.id.in_(asset_ids)))
        asset_map = {str(asset.id): asset for asset in asset_result.scalars().all()}

    image_cards: list[WorkbenchImageCard] = []
    for item in result_items:
        if not item.get("success"):
            continue
        asset_id = str(item.get("asset_id")) if item.get("asset_id") else None
        if asset_id and asset_id in asset_map:
            image_cards.append(_asset_to_image_card(asset_map[asset_id]))
        elif item.get("url"):
            image_cards.append(_task_result_to_image_card(task, item))

    return image_cards


async def _get_workbench_image_asset(
    project_id: str,
    asset_id: str,
    user: User,
    db: AsyncSession,
) -> Asset:
    await _get_project(project_id, user, db)
    result = await db.execute(
        apply_asset_visibility(
            select(Asset).where(
                Asset.id == UUID(asset_id),
                Asset.user_id == user.id,
                Asset.project_id == UUID(project_id),
                Asset.asset_type == "image",
            )
        )
    )
    asset = result.scalar_one_or_none()
    if not asset or not _is_workbench_managed_image(asset):
        raise HTTPException(status_code=404, detail="图片不存在")
    return asset


async def _delete_asset_files_if_orphan(asset: Asset, db: AsyncSession) -> None:
    urls_to_check = {
        url
        for url in [asset.file_url, asset.thumbnail_url]
        if is_managed_upload_url(url)
    }
    if not urls_to_check:
        return

    for url in urls_to_check:
        result = await db.execute(
            select(sa_func.count(Asset.id)).where(
                Asset.id != asset.id,
                (Asset.file_url == url) | (Asset.thumbnail_url == url),
            )
        )
        reference_count = int(result.scalar_one() or 0)
        if reference_count == 0:
            delete_managed_upload(url)


class WorkbenchImageGenerateRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=4000)
    model: str | None = None
    size: str | None = None
    aspect_ratio: str | None = None
    aspectRatio: str | None = None
    resolution: str | None = None
    reference_images: list[str | None] | None = None
    referenceImages: list[str | None] | None = None
    count: int | None = Field(default=None, ge=1, le=4)
    image_count: int | None = Field(default=None, ge=1, le=4)
    imageCount: int | None = Field(default=None, ge=1, le=4)
    asset_name: str | None = Field(default=None, max_length=200)
    category: str = Field(default="reference")
    save_to_assets: bool = True
    inherit_project_style: bool = True

    def resolved_aspect_ratio(self) -> str:
        return (
            _normalize_workbench_aspect_ratio(self.aspect_ratio)
            or _normalize_workbench_aspect_ratio(self.aspectRatio)
            or _extract_ratio_from_size(self.size)
            or "1:1"
        )

    def resolved_resolution(self) -> str:
        return (
            _normalize_workbench_resolution(self.resolution)
            or _infer_workbench_resolution_from_size(self.size)
            or "1K"
        )

    def resolved_count(self) -> int:
        return self.image_count or self.imageCount or self.count or 1

    def resolved_size(self) -> str | None:
        normalized_size = (self.size or "").strip()
        return normalized_size or None


async def _run_workbench_image_task(
    *,
    task_id: UUID,
    user_id: UUID,
    project_id: UUID,
    prompt: str,
    model: str,
    size: str,
    aspect_ratio: str | None,
    resolution: str | None,
    reference_images: list[str],
    count: int,
    asset_name: str | None,
    category: str,
    save_to_assets: bool,
    inherit_project_style: bool,
):
    async with async_session() as db:
        result = await db.execute(select(GenTask).where(GenTask.id == task_id))
        task = result.scalar_one_or_none()
        if not task:
            return

        task.status = "running"
        await db.commit()

        provider_runtime = await get_user_model_provider_runtime(
            user_id,
            db,
            category="image",
            requested_model=model,
        )
        if not provider_runtime:
            task.status = "failed"
            task.fail_count = count
            task.results = [{"success": False, "error": "未配置图片模型对应服务商"}]
            await db.commit()
            await _create_notification(
                db,
                user_id,
                "task_failed",
                "工作台图片生成失败",
                "未配置图片模型对应服务商，请先在设置中配置",
                "/config",
            )
            return

        project_result = await db.execute(select(Project).where(Project.id == project_id))
        project = project_result.scalar_one_or_none()

        api_key, base_url, _, model, _, _ = provider_runtime
        final_prompt = prompt
        if inherit_project_style and project and project.visual_style:
            final_prompt = await append_visual_styles(prompt, [project.visual_style], user_id, db)

        results: list[dict] = []
        try:
            urls = await image_gen_service.generate(
                prompt=final_prompt,
                api_key=api_key,
                base_url=base_url,
                model=model,
                size=size,
                aspect_ratio=aspect_ratio,
                resolution=resolution,
                reference_images=reference_images,
                n=count,
            )

            for index, url in enumerate(urls, start=1):
                persisted_url = await persist_remote_file(
                    url,
                    f"workbench/{project_id}/images",
                    fallback_extension=".png",
                )

                asset_id = None
                if save_to_assets:
                    base_name = asset_name or "工作台图片"
                    if count > 1:
                        base_name = f"{base_name} {index}"
                    asset = Asset(
                        user_id=user_id,
                        project_id=project_id,
                        name=base_name,
                        asset_type="image",
                        category=category,
                        file_url=persisted_url,
                        prompt=final_prompt,
                        model=model,
                        size=size,
                        metadata_json={
                            "source": "workbench_image",
                            "task_id": str(task_id),
                            "sequence": index,
                            "original_prompt": prompt,
                            "inherit_project_style": inherit_project_style,
                            "aspect_ratio": aspect_ratio,
                            "ratio": aspect_ratio,
                            "resolution": resolution,
                            "reference_images": reference_images,
                            "referenceImages": reference_images,
                        },
                    )
                    db.add(asset)
                    await db.flush()
                    asset_id = str(asset.id)

                results.append(
                    {
                        "success": True,
                        "index": index,
                        "url": persisted_url,
                        "asset_id": asset_id,
                    }
                )
                task.success_count += 1
                task.results = results
                await db.commit()

            if len(urls) < count:
                for index in range(len(urls) + 1, count + 1):
                    results.append(
                        {
                            "success": False,
                            "index": index,
                            "error": "图片服务未返回足够结果",
                        }
                    )
                    task.fail_count += 1
                task.results = results
                await db.commit()

        except Exception as exc:
            results.append({"success": False, "error": str(exc)})
            task.fail_count = max(task.fail_count, count - task.success_count)
            task.results = results
            await db.commit()

        if task.fail_count == 0 and task.success_count > 0:
            task.status = "completed"
        elif task.success_count == 0:
            task.status = "failed"
        else:
            task.status = "partial"
        await db.commit()

        if task.status == "completed":
            await _create_notification(
                db,
                user_id,
                "task_complete",
                "工作台图片生成完成",
                f"成功生成 {task.success_count} 张图片",
                "/tasks",
            )
        elif task.status == "partial":
            await _create_notification(
                db,
                user_id,
                "task_complete",
                "工作台图片生成部分完成",
                f"成功 {task.success_count} 张，失败 {task.fail_count} 张",
                "/tasks",
            )
        else:
            await _create_notification(
                db,
                user_id,
                "task_failed",
                "工作台图片生成失败",
                "任务执行失败，请检查模型配置、提示词和网络状态",
                "/tasks",
            )


@router.post("/images/generate", response_model=WorkbenchTaskResponse, status_code=201)
async def generate_workbench_images(
    project_id: str,
    req: WorkbenchImageGenerateRequest,
    background_tasks: BackgroundTasks,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _get_project(project_id, user, db)

    if req.category not in ALLOWED_IMAGE_CATEGORIES:
        raise HTTPException(status_code=422, detail="category 仅支持 character、scene、prop、storyboard、reference")

    requested_model = req.model or await _get_default_image_model(user.id, db)
    model = await resolve_user_model(
        db=db,
        user_id=user.id,
        category="image",
        requested_model=requested_model,
        fallback_model=requested_model,
    )
    reference_images = _resolve_workbench_reference_images(req.model_dump())
    aspect_ratio = req.resolved_aspect_ratio()
    resolution = req.resolved_resolution()
    count = req.resolved_count()
    validated = validate_image_request(
        model=model,
        size=req.size,
        aspect_ratio=aspect_ratio,
        resolution=resolution,
        count=count,
        reference_images=reference_images,
    )
    aspect_ratio = validated["aspect_ratio"]
    resolution = validated["resolution"]
    count = validated["count"]
    reference_images = validated["reference_images"]
    resolved_size = validated["size"]
    task = GenTask(
        user_id=user.id,
        project_id=UUID(project_id),
        task_type="workbench_image",
        status="pending",
        total_count=count,
        model=model,
        size=resolved_size,
        params={
            "prompt": req.prompt,
            "asset_name": req.asset_name,
            "category": req.category,
            "save_to_assets": req.save_to_assets,
            "inherit_project_style": req.inherit_project_style,
            "aspect_ratio": aspect_ratio,
            "aspectRatio": aspect_ratio,
            "ratio": aspect_ratio,
            "resolution": resolution,
            "image_count": count,
            "imageCount": count,
            "count": count,
            "reference_images": reference_images,
            "referenceImages": reference_images,
        },
        results=[],
    )
    db.add(task)
    await db.commit()
    await db.refresh(task)

    background_tasks.add_task(
        _run_workbench_image_task,
        task_id=task.id,
        user_id=user.id,
        project_id=UUID(project_id),
        prompt=req.prompt,
        model=model,
        size=resolved_size,
        aspect_ratio=aspect_ratio,
        resolution=resolution,
        reference_images=reference_images,
        count=count,
        asset_name=req.asset_name,
        category=req.category,
        save_to_assets=req.save_to_assets,
        inherit_project_style=req.inherit_project_style,
    )
    return _task_to_response(task)


class WorkbenchImageListResponse(BaseModel):
    list: list[WorkbenchImageCard]
    total: int
    has_more: bool
    hasMore: bool
    page: int
    page_size: int
    pageSize: int


class WorkbenchImageUploadResponse(BaseModel):
    asset_id: str
    file_id: str
    fileId: str
    uploaded_url: str
    uploadedUrl: str
    image: WorkbenchImageCard


class WorkbenchImageDeleteResponse(BaseModel):
    success: bool
    deleted_count: int
    deletedCount: int
    message: str


class WorkbenchBatchImageRequest(BaseModel):
    asset_ids: list[str] | None = None
    ids: list[str] | None = None


class WorkbenchBatchFavoriteRequest(BaseModel):
    liked: bool


class WorkbenchFavoriteResponse(BaseModel):
    success: bool
    asset_id: str
    is_liked: bool
    isLiked: bool


class WorkbenchImageTaskStatusResponse(BaseModel):
    task_id: str
    taskId: str
    status: str
    raw_status: str
    rawStatus: str
    progress: int
    total_count: int
    totalCount: int
    success_count: int
    successCount: int
    fail_count: int
    failCount: int
    params: dict | None = None
    aspect_ratio: str | None = None
    aspectRatio: str | None = None
    resolution: str | None = None
    reference_images: list[str] = []
    referenceImages: list[str] = []
    images: list[WorkbenchImageCard] = []
    error_msg: str | None = None
    errorMsg: str | None = None
    partial: bool = False


def _resolve_batch_asset_ids(req: WorkbenchBatchImageRequest) -> list[str]:
    return [asset_id for asset_id in (req.asset_ids or req.ids or []) if asset_id]


@router.get("/images", response_model=WorkbenchImageListResponse)
async def list_workbench_images(
    project_id: str,
    category: str | None = Query(None),
    search: str | None = Query(None),
    is_liked: bool | None = Query(None),
    sources: str | None = Query(None),
    include_all: bool = Query(False),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _get_project(project_id, user, db)
    requested_sources = _normalize_requested_image_sources(sources)

    result = await db.execute(
        apply_asset_visibility(
            select(Asset)
            .where(
                Asset.user_id == user.id,
                Asset.project_id == UUID(project_id),
                Asset.asset_type == "image",
            )
        )
        .order_by(Asset.created_at.desc())
    )
    assets = result.scalars().all()
    normalized_search = search.strip().lower() if search else None

    filtered: list[Asset] = []
    for asset in assets:
        metadata = asset.metadata_json or {}
        source = str(metadata.get("source") or "")

        if not include_all and not _is_workbench_managed_image(asset):
            continue
        if requested_sources and source not in requested_sources:
            continue
        if category and asset.category != category:
            continue
        if is_liked is not None and asset.is_starred != is_liked:
            continue
        if normalized_search:
            haystack = f"{asset.name} {asset.prompt or ''}".lower()
            if normalized_search not in haystack:
                continue
        filtered.append(asset)

    total = len(filtered)
    start = (page - 1) * page_size
    end = start + page_size
    page_assets = filtered[start:end]
    has_more = end < total

    return WorkbenchImageListResponse(
        list=[_asset_to_image_card(asset) for asset in page_assets],
        total=total,
        has_more=has_more,
        hasMore=has_more,
        page=page,
        page_size=page_size,
        pageSize=page_size,
    )


@router.post("/images/upload", response_model=WorkbenchImageUploadResponse, status_code=201)
async def upload_workbench_image(
    project_id: str,
    file: UploadFile = File(...),
    category: str = Query("reference"),
    asset_name: str | None = Query(None, max_length=200),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    project = await _get_project(project_id, user, db)

    if category not in ALLOWED_IMAGE_CATEGORIES:
        raise HTTPException(status_code=422, detail="category 仅支持 character、scene、prop、storyboard、reference")

    try:
        file_url = await persist_uploaded_file(
            file,
            f"workbench/{project_id}/uploads",
            allowed_extensions=IMAGE_ALLOWED_EXTENSIONS,
            allowed_content_types=IMAGE_ALLOWED_CONTENT_TYPES,
            max_size=MAX_WORKBENCH_IMAGE_SIZE,
            fallback_extension=".png",
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    original_filename = file.filename or "上传图片"
    asset = Asset(
        user_id=user.id,
        project_id=UUID(project_id),
        name=asset_name or Path(original_filename).stem or f"{project.name} 参考图",
        asset_type="image",
        category=category,
        file_url=file_url,
        thumbnail_url=file_url,
        metadata_json={
            "source": "workbench_upload",
            "uploaded_via": "workbench",
            "original_filename": original_filename,
        },
    )
    db.add(asset)
    await db.commit()
    await db.refresh(asset)

    image = _asset_to_image_card(asset)
    return WorkbenchImageUploadResponse(
        asset_id=str(asset.id),
        file_id=str(asset.id),
        fileId=str(asset.id),
        uploaded_url=file_url,
        uploadedUrl=file_url,
        image=image,
    )


@router.get("/tasks/{task_id}", response_model=WorkbenchImageTaskStatusResponse)
async def poll_workbench_image_task(
    project_id: str,
    task_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _get_project(project_id, user, db)
    result = await db.execute(
        select(GenTask).where(
            GenTask.id == UUID(task_id),
            GenTask.user_id == user.id,
            GenTask.project_id == UUID(project_id),
            GenTask.task_type == "workbench_image",
        )
    )
    task = result.scalar_one_or_none()
    if not task:
        raise HTTPException(status_code=404, detail="任务不存在")

    images = await _build_task_image_cards(task, db)
    raw_status = task.status
    status = raw_status
    progress = 0
    partial = raw_status == "partial"
    if raw_status == "pending":
        status = "pending"
        progress = 0
    elif raw_status == "running":
        status = "generating"
        completed_count = task.success_count + task.fail_count
        progress = min(99, max(5, int((completed_count / max(task.total_count, 1)) * 100)))
    elif raw_status in {"completed", "partial"}:
        status = "completed"
        progress = 100
    elif raw_status == "cancelled":
        status = "failed"
        progress = 0
    else:
        status = "failed"
        progress = 0

    error_messages = [
        str(item.get("error"))
        for item in (task.results or [])
        if item.get("error")
    ]
    error_msg = "；".join(error_messages) if error_messages else None
    if raw_status == "cancelled":
        error_msg = "任务已取消"
    elif partial and not error_msg:
        error_msg = f"部分完成，成功 {task.success_count} 张，失败 {task.fail_count} 张"

    params = task.params or {}
    aspect_ratio = _resolve_workbench_aspect_ratio(params, task.size)
    resolution = _resolve_workbench_resolution(params, task.size)
    reference_images = _resolve_workbench_reference_images(params)

    return WorkbenchImageTaskStatusResponse(
        task_id=str(task.id),
        taskId=str(task.id),
        status=status,
        raw_status=raw_status,
        rawStatus=raw_status,
        progress=progress,
        total_count=task.total_count,
        totalCount=task.total_count,
        success_count=task.success_count,
        successCount=task.success_count,
        fail_count=task.fail_count,
        failCount=task.fail_count,
        params=params,
        aspect_ratio=aspect_ratio,
        aspectRatio=aspect_ratio,
        resolution=resolution,
        reference_images=reference_images,
        referenceImages=reference_images,
        images=images,
        error_msg=error_msg,
        errorMsg=error_msg,
        partial=partial,
    )


@router.post("/images/batch-delete", response_model=WorkbenchImageDeleteResponse)
async def batch_delete_workbench_images(
    project_id: str,
    req: WorkbenchBatchImageRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _get_project(project_id, user, db)
    asset_ids = _resolve_batch_asset_ids(req)
    if not asset_ids:
        raise HTTPException(status_code=400, detail="请至少选择一张图片")

    deleted_count = 0
    for asset_id in asset_ids:
        result = await db.execute(
            apply_asset_visibility(
                select(Asset).where(
                    Asset.id == UUID(asset_id),
                    Asset.user_id == user.id,
                    Asset.project_id == UUID(project_id),
                    Asset.asset_type == "image",
                )
            )
        )
        asset = result.scalar_one_or_none()
        if asset and _is_workbench_managed_image(asset):
            if mark_asset_deleted(asset):
                deleted_count += 1

    await db.commit()
    return WorkbenchImageDeleteResponse(
        success=True,
        deleted_count=deleted_count,
        deletedCount=deleted_count,
        message=f"已删除 {deleted_count} 张图片",
    )


@router.post("/images/batch-download")
async def batch_download_workbench_images(
    project_id: str,
    req: WorkbenchBatchImageRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    project = await _get_project(project_id, user, db)
    asset_ids = _resolve_batch_asset_ids(req)
    if not asset_ids:
        raise HTTPException(status_code=400, detail="请至少选择一张图片")

    result = await db.execute(
        select(Asset).where(
            Asset.id.in_([UUID(asset_id) for asset_id in asset_ids]),
            Asset.user_id == user.id,
            Asset.project_id == UUID(project_id),
            Asset.asset_type == "image",
        )
    )
    assets = [asset for asset in result.scalars().all() if _is_workbench_managed_image(asset)]
    if not assets:
        raise HTTPException(status_code=404, detail="没有可下载的图片")

    zip_buffer = io.BytesIO()
    added_count = 0
    with zipfile.ZipFile(zip_buffer, "w", zipfile.ZIP_DEFLATED) as zip_file:
        for index, asset in enumerate(assets, start=1):
            try:
                content = await _read_media_bytes(asset.file_url, timeout=60.0)
            except Exception:
                continue
            filename = _build_download_filename(asset, index)
            zip_file.writestr(f"{_sanitize_zip_segment(project.name)}/{filename}", content)
            added_count += 1

    if added_count == 0:
        raise HTTPException(status_code=502, detail="没有可成功下载的图片")

    zip_buffer.seek(0)
    download_name = f"{_sanitize_zip_segment(project.name)}_工作台图片.zip"
    return StreamingResponse(
        zip_buffer,
        media_type="application/zip",
        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{quote(download_name)}"},
    )


@router.post("/images/{image_id}/favorite", response_model=WorkbenchFavoriteResponse)
@router.post("/images/{image_id}/like", response_model=WorkbenchFavoriteResponse)
async def toggle_workbench_image_favorite(
    project_id: str,
    image_id: str,
    req: WorkbenchBatchFavoriteRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    asset = await _get_workbench_image_asset(project_id, image_id, user, db)
    asset.is_starred = req.liked
    await db.commit()
    await db.refresh(asset)
    return WorkbenchFavoriteResponse(
        success=True,
        asset_id=str(asset.id),
        is_liked=asset.is_starred,
        isLiked=asset.is_starred,
    )


@router.get("/images/{image_id}", response_model=WorkbenchImageCard)
async def get_workbench_image_detail(
    project_id: str,
    image_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    asset = await _get_workbench_image_asset(project_id, image_id, user, db)
    return _asset_to_image_card(asset)


@router.get("/images/{image_id}/download")
async def download_workbench_image(
    project_id: str,
    image_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    asset = await _get_workbench_image_asset(project_id, image_id, user, db)
    try:
        content = await _read_media_bytes(asset.file_url, timeout=60.0)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"下载图片失败: {str(exc)}") from exc

    filename = _build_download_filename(asset, 1)
    return StreamingResponse(
        io.BytesIO(content),
        media_type="application/octet-stream",
        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{quote(filename)}"},
    )


@router.delete("/images/{image_id}", response_model=WorkbenchImageDeleteResponse)
async def delete_workbench_image(
    project_id: str,
    image_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    asset = await _get_workbench_image_asset(project_id, image_id, user, db)
    mark_asset_deleted(asset)
    await db.commit()
    return WorkbenchImageDeleteResponse(
        success=True,
        deleted_count=1,
        deletedCount=1,
        message="已删除",
    )


class WorkbenchMediaResult(BaseModel):
    asset_id: str
    media_type: str
    source_type: str
    source_id: str | None = None
    name: str
    category: str
    file_url: str
    thumbnail_url: str | None = None
    prompt: str | None = None
    model: str | None = None
    size: str | None = None
    storyboard_id: str | None = None
    duration: float | None = None
    voice_id: str | None = None
    speed: float | None = None
    emotion: str | None = None
    created_at: str
    metadata_json: dict | None = None


class WorkbenchMediaQueryResponse(BaseModel):
    total: int
    counts: dict[str, int]
    items: list[WorkbenchMediaResult]


def _normalize_requested_media_types(types: str) -> set[str]:
    normalized = {item.strip().lower() for item in types.split(",") if item.strip()}
    if not normalized:
        return set(ALLOWED_MEDIA_TYPES)
    invalid = normalized - ALLOWED_MEDIA_TYPES
    if invalid:
        raise HTTPException(status_code=422, detail=f"不支持的媒体类型: {', '.join(sorted(invalid))}")
    return normalized


@router.get("/results", response_model=WorkbenchMediaQueryResponse)
async def list_workbench_results(
    project_id: str,
    media_types: str = Query("image,audio,video"),
    category: str | None = Query(None),
    storyboard_id: str | None = Query(None),
    limit: int = Query(100, ge=1, le=200),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _get_project(project_id, user, db)
    requested_types = _normalize_requested_media_types(media_types)
    project_uuid = UUID(project_id)

    asset_query = select(Asset).where(
        Asset.user_id == user.id,
        Asset.project_id == project_uuid,
        Asset.asset_type.in_(list(requested_types)),
        Asset.is_deleted == False,
    )
    if category:
        asset_query = asset_query.where(Asset.category == category)
    asset_query = asset_query.order_by(Asset.created_at.desc()).limit(limit)
    asset_result = await db.execute(asset_query)
    assets = asset_result.scalars().all()

    audio_result = await db.execute(
        select(AudioClip).where(AudioClip.user_id == user.id, AudioClip.project_id == project_uuid)
    )
    audio_clip_by_url = {clip.audio_url: clip for clip in audio_result.scalars().all() if clip.audio_url}

    video_result = await db.execute(
        select(VideoClip).where(VideoClip.user_id == user.id, VideoClip.project_id == project_uuid)
    )
    video_clip_by_url = {clip.video_url: clip for clip in video_result.scalars().all() if clip.video_url}

    items: list[WorkbenchMediaResult] = []
    counts = {"image": 0, "audio": 0, "video": 0}

    for asset in assets:
        metadata = asset.metadata_json or {}
        audio_clip = audio_clip_by_url.get(asset.file_url) if asset.asset_type == "audio" else None
        video_clip = video_clip_by_url.get(asset.file_url) if asset.asset_type == "video" else None

        resolved_storyboard_id = metadata.get("storyboard_id")
        if not resolved_storyboard_id and audio_clip and audio_clip.storyboard_id:
            resolved_storyboard_id = str(audio_clip.storyboard_id)
        if not resolved_storyboard_id and video_clip and video_clip.storyboard_id:
            resolved_storyboard_id = str(video_clip.storyboard_id)

        if storyboard_id and resolved_storyboard_id != storyboard_id:
            continue

        source_type = str(metadata.get("source") or "asset")
        source_id = None
        duration = metadata.get("duration")
        voice_id = metadata.get("voice_id")
        speed = metadata.get("speed")
        emotion = metadata.get("emotion")

        if audio_clip:
            source_type = "audio_clip"
            source_id = str(audio_clip.id)
            duration = audio_clip.duration
            voice_id = audio_clip.voice_id
            speed = audio_clip.speed
            emotion = audio_clip.emotion
        elif video_clip:
            source_type = "video_clip"
            source_id = str(video_clip.id)
            duration = video_clip.duration

        items.append(
            WorkbenchMediaResult(
                asset_id=str(asset.id),
                media_type=asset.asset_type,
                source_type=source_type,
                source_id=source_id,
                name=asset.name,
                category=asset.category,
                file_url=asset.file_url,
                thumbnail_url=asset.thumbnail_url,
                prompt=asset.prompt,
                model=asset.model,
                size=asset.size,
                storyboard_id=resolved_storyboard_id,
                duration=duration,
                voice_id=voice_id,
                speed=speed,
                emotion=emotion,
                created_at=asset.created_at.isoformat(),
                metadata_json=metadata,
            )
        )
        counts[asset.asset_type] += 1

    return WorkbenchMediaQueryResponse(
        total=len(items),
        counts={key: value for key, value in counts.items() if key in requested_types},
        items=items,
    )
