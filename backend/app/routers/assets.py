import mimetypes
from pathlib import Path
from typing import Literal
from urllib.parse import quote, unquote, urlparse
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel
from sqlalchemy import and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.asset import Asset
from app.models.project import Project
from app.models.subject import Subject
from app.models.user import User
from app.dependencies import get_current_user
from app.schemas.asset import AssetCreate, AssetUpdate, AssetResponse
from app.services.asset_recycle import (
    apply_asset_visibility,
    mark_asset_deleted,
    restore_asset,
)
from app.services.media_references import delete_managed_upload_if_unreferenced
from app.services.media_storage import (
    build_managed_storage_metadata,
    get_media_fallback_extension,
    is_external_media_url,
    is_managed_upload_url,
    persist_if_external,
    persist_many_if_external,
    resolve_upload_path,
)
from app.services.video_frame import ExtractedVideoFrame, extract_video_frame
from app.utils.url_security import validate_outbound_url

router = APIRouter()
ASSET_IMPORT_SUBDIRS = {
    "image": "assets/imported/images",
    "video": "assets/imported/videos",
    "audio": "assets/imported/audios",
    "document": "assets/imported/documents",
}


def _sanitize_download_name(value: str | None) -> str:
    raw = (value or "").strip()
    cleaned = "".join(ch if ch not in '<>:"/\\|?*' else "_" for ch in raw)
    collapsed = " ".join(cleaned.split())
    return collapsed[:80] or "asset"


def _guess_download_extension(url: str | None, asset_type: str | None) -> str:
    parsed = urlparse(url or "")
    suffix = Path(unquote(parsed.path or url or "")).suffix.lower()
    if suffix:
        return suffix
    return get_media_fallback_extension(asset_type)


def _build_asset_download_filename(asset: Asset, url: str | None) -> str:
    safe_name = _sanitize_download_name(asset.name)
    if Path(safe_name).suffix:
        return safe_name
    return f"{safe_name}{_guess_download_extension(url, asset.asset_type)}"


async def _read_media_bytes(url: str, *, label: str, timeout: float = 60.0) -> bytes:
    if url.startswith("/uploads/"):
        local_path = resolve_upload_path(url)
        if not local_path.exists() or not local_path.is_file():
            raise FileNotFoundError(f"本地文件不存在: {url}")
        return local_path.read_bytes()

    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"}:
        raise ValueError(f"不支持的下载地址: {url}")
    safe_url = validate_outbound_url(url, label=label)

    async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
        response = await client.get(safe_url)
        response.raise_for_status()
        return response.content


def _is_creation_scope_asset() -> object:
    return or_(
        Asset.metadata_json["source"].as_string().like("creation_%"),
        and_(
            Asset.metadata_json["source"].as_string() == "upload",
            Asset.metadata_json["uploaded_via"].as_string() == "creation",
        ),
    )


def _to_response(a: Asset) -> AssetResponse:
    return AssetResponse(
        id=str(a.id),
        user_id=str(a.user_id),
        project_id=str(a.project_id) if a.project_id else None,
        subject_id=str(a.subject_id) if a.subject_id else None,
        name=a.name,
        asset_type=a.asset_type,
        category=a.category,
        file_url=a.file_url,
        thumbnail_url=a.thumbnail_url,
        prompt=a.prompt,
        model=a.model,
        size=a.size,
        is_primary=a.is_primary,
        is_starred=a.is_starred,
        metadata_json=a.metadata_json,
        description=a.description,
        reference_image_urls=a.reference_image_urls,
        is_deleted=a.is_deleted,
        deleted_at=a.deleted_at.isoformat() if a.deleted_at else None,
        created_at=a.created_at.isoformat(),
    )


def _is_creation_video_asset(asset: Asset) -> bool:
    metadata = asset.metadata_json or {}
    source = metadata.get("source")
    if source in {"creation_video", "creation_shot_video", "creation_upload"}:
        return True
    return source == "upload" and metadata.get("uploaded_via") == "creation"


def _build_extracted_frame_metadata(asset: Asset, extracted: ExtractedVideoFrame) -> dict:
    original_metadata = dict(asset.metadata_json or {})
    source = "creation_video_frame_extract" if _is_creation_video_asset(asset) else "video_frame_extract"
    extra: dict = {
        "source": source,
        "frame_position": extracted.frame_position,
        "extracted_from": "video_frame",
        "source_video_asset_id": str(asset.id),
        "source_video_url": asset.file_url,
        "source_video_name": asset.name,
        "source_video_category": asset.category,
        "source_video_source": original_metadata.get("source"),
    }
    if extracted.duration is not None:
        extra["source_video_duration"] = extracted.duration
    if original_metadata.get("ratio"):
        extra["ratio"] = original_metadata.get("ratio")
    if original_metadata.get("resolution") or asset.size:
        extra["resolution"] = original_metadata.get("resolution") or asset.size
    for field_name in ("uploaded_via", "session_id", "shot_id"):
        if original_metadata.get(field_name) is not None:
            extra[field_name] = original_metadata.get(field_name)
    return build_managed_storage_metadata(import_source="video_frame_extract", extra=extra)


def _sanitize_asset_url(url: str | None, *, field_name: str) -> str | None:
    if url is None:
        return None
    cleaned = url.strip()
    if not cleaned:
        return None
    if is_managed_upload_url(cleaned):
        return cleaned
    return validate_outbound_url(cleaned, label=field_name)


def _resolve_asset_import_subdir(asset_type: str, *, variant: str = "file") -> str:
    base_dir = ASSET_IMPORT_SUBDIRS.get(asset_type, "assets/imported/others")
    if variant == "thumbnail":
        return f"{base_dir}/thumbnails"
    if variant == "reference":
        return "assets/imported/references"
    return base_dir


async def _persist_asset_media_url(
    url: str | None,
    *,
    asset_type: str,
    field_name: str,
    variant: str = "file",
) -> tuple[str | None, str | None]:
    cleaned = _sanitize_asset_url(url, field_name=field_name)
    if not cleaned:
        return None, None

    fallback_type = "image" if variant in {"thumbnail", "reference"} else asset_type
    persisted = await persist_if_external(
        cleaned,
        _resolve_asset_import_subdir(asset_type, variant=variant),
        fallback_extension=get_media_fallback_extension(fallback_type),
        url_label=field_name,
    )
    origin_url = cleaned if is_external_media_url(cleaned) else None
    return persisted, origin_url


async def _persist_asset_reference_urls(asset_type: str, urls: list[str] | None) -> tuple[list[str] | None, list[str] | None]:
    sanitized_urls = [
        sanitized
        for sanitized in (
            _sanitize_asset_url(url, field_name="参考图片地址")
            for url in (urls or [])
        )
        if sanitized
    ]
    if not sanitized_urls:
        return None, None

    persisted_urls = await persist_many_if_external(
        sanitized_urls,
        _resolve_asset_import_subdir(asset_type, variant="reference"),
        fallback_extension=get_media_fallback_extension("image"),
        url_label="参考图片地址",
    )
    origin_urls = [url for url in sanitized_urls if is_external_media_url(url)]
    return persisted_urls, origin_urls or None


def _merge_asset_metadata(existing: dict | None, updates: dict | None = None) -> dict | None:
    metadata = dict(existing or {})
    if updates:
        metadata.update(updates)
    return metadata or None


async def _validate_project_binding(project_id: str | None, user: User, db: AsyncSession) -> UUID | None:
    if not project_id:
        return None
    pid = UUID(project_id)
    result = await db.execute(select(Project).where(Project.id == pid, Project.user_id == user.id))
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="项目不存在")
    return project.id


async def _validate_subject_binding(subject_id: str | None, project_id: UUID | None, user: User, db: AsyncSession) -> UUID | None:
    if not subject_id:
        return None
    sid = UUID(subject_id)
    query = (
        select(Subject)
        .join(Project, Subject.project_id == Project.id)
        .where(Subject.id == sid, Project.user_id == user.id)
    )
    if project_id is not None:
        query = query.where(Subject.project_id == project_id)
    result = await db.execute(query)
    subject = result.scalar_one_or_none()
    if not subject:
        raise HTTPException(status_code=404, detail="主体不存在")
    return subject.id


@router.get("", response_model=list[AssetResponse])
async def list_assets(
    project_id: str | None = Query(None),
    scope: Literal["project", "creation"] | None = Query(None),
    asset_type: str | None = Query(None),
    category: str | None = Query(None),
    is_starred: bool | None = Query(None),
    is_primary: bool | None = Query(None),
    search: str | None = Query(None),
    include_deleted: bool = Query(False),
    deleted_only: bool = Query(False),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    query = apply_asset_visibility(
        select(Asset).where(Asset.user_id == user.id),
        include_deleted=include_deleted,
        deleted_only=deleted_only,
    )

    if project_id:
        query = query.where(Asset.project_id == UUID(project_id))
    if scope == "project":
        query = query.where(Asset.project_id.is_not(None))
    elif scope == "creation":
        query = query.where(_is_creation_scope_asset())
    if asset_type:
        query = query.where(Asset.asset_type == asset_type)
    if category:
        query = query.where(Asset.category == category)
    if is_starred is not None:
        query = query.where(Asset.is_starred == is_starred)
    if is_primary is not None:
        query = query.where(Asset.is_primary == is_primary)
    if search:
        query = query.where(
            or_(Asset.name.ilike(f"%{search}%"), Asset.prompt.ilike(f"%{search}%"))
        )

    if deleted_only:
        query = query.order_by(Asset.deleted_at.desc(), Asset.created_at.desc())
    else:
        query = query.order_by(Asset.created_at.desc())
    result = await db.execute(query)
    return [_to_response(a) for a in result.scalars().all()]


@router.get("/{asset_id}", response_model=AssetResponse)
async def get_asset(
    asset_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        apply_asset_visibility(
            select(Asset).where(Asset.id == UUID(asset_id), Asset.user_id == user.id)
        )
    )
    asset = result.scalar_one_or_none()
    if not asset:
        raise HTTPException(status_code=404, detail="资产不存在")
    return _to_response(asset)


class ExtractAssetFrameRequest(BaseModel):
    position: Literal["first", "last"]


@router.post("/{asset_id}/extract-frame", response_model=AssetResponse)
async def extract_asset_frame(
    asset_id: str,
    req: ExtractAssetFrameRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        apply_asset_visibility(
            select(Asset).where(Asset.id == UUID(asset_id), Asset.user_id == user.id)
        )
    )
    asset = result.scalar_one_or_none()
    if not asset:
        raise HTTPException(status_code=404, detail="资产不存在")
    if asset.asset_type != "video":
        raise HTTPException(status_code=400, detail="仅支持对视频资产提取首帧或尾帧")
    if not asset.file_url:
        raise HTTPException(status_code=400, detail="当前视频资产缺少文件地址")

    try:
        extracted = await extract_video_frame(asset.file_url, req.position)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    image_asset = Asset(
        user_id=asset.user_id,
        project_id=asset.project_id,
        subject_id=asset.subject_id,
        name=f"{_sanitize_download_name(asset.name)}-{'首帧' if req.position == 'first' else '尾帧'}",
        asset_type="image",
        category=asset.category or "reference",
        file_url=extracted.frame_url,
        thumbnail_url=extracted.frame_url,
        prompt=asset.prompt,
        model=asset.model,
        size=(asset.metadata_json or {}).get("resolution") or asset.size,
        is_primary=False,
        is_starred=False,
        metadata_json=_build_extracted_frame_metadata(asset, extracted),
        description=asset.description or asset.prompt,
        reference_image_urls=None,
    )
    db.add(image_asset)
    await db.commit()
    await db.refresh(image_asset)
    return _to_response(image_asset)


@router.get("/{asset_id}/download")
async def download_asset(
    asset_id: str,
    prefer_origin: bool = Query(True),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        apply_asset_visibility(
            select(Asset).where(Asset.id == UUID(asset_id), Asset.user_id == user.id),
            include_deleted=True,
        )
    )
    asset = result.scalar_one_or_none()
    if not asset:
        raise HTTPException(status_code=404, detail="资产不存在")

    metadata = dict(asset.metadata_json or {})
    origin_url = metadata.get("origin_url") if isinstance(metadata.get("origin_url"), str) else None
    candidate_urls: list[tuple[str, str]] = []
    if prefer_origin and origin_url:
        candidate_urls.append((origin_url, "资产原始地址"))
    if asset.file_url:
        candidate_urls.append((asset.file_url, "资产文件地址"))
    elif origin_url:
        candidate_urls.append((origin_url, "资产原始地址"))

    if not candidate_urls:
        raise HTTPException(status_code=404, detail="资产暂无可下载文件")

    download_url = candidate_urls[0][0]
    content: bytes | None = None
    for url, label in candidate_urls:
        try:
            content = await _read_media_bytes(url, label=label)
            download_url = url
            break
        except FileNotFoundError:
            continue
        except (httpx.HTTPError, ValueError):
            continue

    if content is None:
        raise HTTPException(status_code=502, detail="资产下载失败，请稍后重试")

    filename = _build_asset_download_filename(asset, download_url)
    media_type = mimetypes.guess_type(filename)[0] or "application/octet-stream"
    return Response(
        content=content,
        media_type=media_type,
        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{quote(filename)}"},
    )


@router.post("", response_model=AssetResponse, status_code=201)
async def create_asset(
    req: AssetCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    bound_project_id = await _validate_project_binding(req.project_id, user, db)
    bound_subject_id = await _validate_subject_binding(req.subject_id, bound_project_id, user, db)
    file_url, origin_file_url = await _persist_asset_media_url(
        req.file_url,
        asset_type=req.asset_type,
        field_name="资产文件地址",
    )
    thumbnail_url, origin_thumbnail_url = await _persist_asset_media_url(
        req.thumbnail_url,
        asset_type=req.asset_type,
        field_name="资产缩略图地址",
        variant="thumbnail",
    )
    reference_image_urls, origin_reference_urls = await _persist_asset_reference_urls(
        req.asset_type,
        req.reference_image_urls,
    )

    metadata_updates: dict = {}
    if is_managed_upload_url(file_url):
        metadata_updates["storage_mode"] = "managed_upload"
        metadata_updates["import_source"] = "manual_asset_import"
    if origin_file_url:
        metadata_updates.update(
            build_managed_storage_metadata(
                origin_url=origin_file_url,
                import_source="manual_asset_import",
            )
        )
    if origin_thumbnail_url:
        metadata_updates["origin_thumbnail_url"] = origin_thumbnail_url
    if origin_reference_urls:
        metadata_updates["origin_reference_urls"] = origin_reference_urls

    asset = Asset(
        user_id=user.id,
        project_id=bound_project_id,
        subject_id=bound_subject_id,
        name=req.name,
        asset_type=req.asset_type,
        category=req.category,
        file_url=file_url or "",
        thumbnail_url=thumbnail_url,
        prompt=req.prompt,
        model=req.model,
        size=req.size,
        is_primary=req.is_primary,
        is_starred=req.is_starred,
        metadata_json=_merge_asset_metadata(req.metadata_json, metadata_updates),
        description=req.description,
        reference_image_urls=reference_image_urls,
    )
    db.add(asset)
    await db.commit()
    await db.refresh(asset)
    return _to_response(asset)


@router.patch("/{asset_id}", response_model=AssetResponse)
async def update_asset(
    asset_id: str,
    req: AssetUpdate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Asset).where(Asset.id == UUID(asset_id), Asset.user_id == user.id)
    )
    asset = result.scalar_one_or_none()
    if not asset:
        raise HTTPException(status_code=404, detail="资产不存在")

    if req.name is not None:
        asset.name = req.name
    if req.is_primary is not None:
        asset.is_primary = req.is_primary
    if req.is_starred is not None:
        asset.is_starred = req.is_starred
    if req.category is not None:
        asset.category = req.category
    if req.subject_id is not None:
        asset.subject_id = await _validate_subject_binding(
            req.subject_id,
            asset.project_id,
            user,
            db,
        )
    metadata = dict(asset.metadata_json or {})
    if req.metadata_json is not None:
        metadata.update(req.metadata_json)
    if req.description is not None:
        asset.description = req.description
    if req.reference_image_urls is not None:
        reference_image_urls, origin_reference_urls = await _persist_asset_reference_urls(
            asset.asset_type,
            req.reference_image_urls,
        )
        asset.reference_image_urls = reference_image_urls
        if reference_image_urls and any(is_managed_upload_url(url) for url in reference_image_urls):
            metadata["storage_mode"] = "managed_upload"
        if origin_reference_urls:
            metadata["import_source"] = "manual_asset_import"
            metadata["origin_reference_urls"] = origin_reference_urls

    asset.metadata_json = metadata or None

    await db.commit()
    await db.refresh(asset)
    return _to_response(asset)


@router.delete("/{asset_id}")
async def delete_asset(
    asset_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        apply_asset_visibility(
            select(Asset).where(Asset.id == UUID(asset_id), Asset.user_id == user.id)
        )
    )
    asset = result.scalar_one_or_none()
    if not asset:
        raise HTTPException(status_code=404, detail="资产不存在")

    mark_asset_deleted(asset)
    await db.commit()
    return {"message": "已移入回收站"}


class BatchDeleteRequest(BaseModel):
    asset_ids: list[str]


@router.post("/batch-delete")
async def batch_delete_assets(
    req: BatchDeleteRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    deleted = 0
    for aid in req.asset_ids:
        result = await db.execute(
            apply_asset_visibility(
                select(Asset).where(Asset.id == UUID(aid), Asset.user_id == user.id)
            )
        )
        asset = result.scalar_one_or_none()
        if asset and mark_asset_deleted(asset):
            deleted += 1

    await db.commit()
    return {"message": f"已移入回收站 {deleted} 个资产"}


class BatchRestoreRequest(BaseModel):
    asset_ids: list[str]


@router.post("/restore")
async def batch_restore_assets(
    req: BatchRestoreRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    restored = 0
    for aid in req.asset_ids:
        result = await db.execute(
            apply_asset_visibility(
                select(Asset).where(Asset.id == UUID(aid), Asset.user_id == user.id),
                include_deleted=True,
            )
        )
        asset = result.scalar_one_or_none()
        if asset and restore_asset(asset):
            restored += 1

    await db.commit()
    return {"message": f"已恢复 {restored} 个资产"}


@router.post("/{asset_id}/restore", response_model=AssetResponse)
async def restore_deleted_asset(
    asset_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        apply_asset_visibility(
            select(Asset).where(Asset.id == UUID(asset_id), Asset.user_id == user.id),
            include_deleted=True,
        )
    )
    asset = result.scalar_one_or_none()
    if not asset:
        raise HTTPException(status_code=404, detail="资产不存在")
    if not asset.is_deleted:
        raise HTTPException(status_code=400, detail="资产未被删除")

    restore_asset(asset)
    await db.commit()
    await db.refresh(asset)
    return _to_response(asset)
