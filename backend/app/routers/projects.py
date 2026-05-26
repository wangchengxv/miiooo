import io
import zipfile
from collections import defaultdict
from pathlib import Path
from urllib.parse import quote, unquote, urlparse
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import select, or_, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.models.project import Project
from app.models.subject import Subject
from app.models.storyboard import Storyboard
from app.models.asset import Asset
from app.models.episode import Episode
from app.schemas.project import CreateProjectRequest, UpdateProjectRequest, ProjectResponse
from app.schemas.project_overview import (
    ProjectOverviewResponse,
    AssetCounts,
    StoryboardThumbnail,
    EpisodeProgress,
    StoryboardOperationRecord,
)
from app.services.asset_recycle import apply_asset_visibility
from app.services.media_storage import (
    get_media_fallback_extension,
    persist_if_external,
    resolve_upload_path,
)
from app.services.visual_styles import resolve_visual_style_label
from app.utils.url_security import validate_outbound_url

router = APIRouter()


def _sanitize_zip_segment(value: str | None) -> str:
    raw = (value or "").strip()
    cleaned = "".join(ch if ch not in '<>:"/\\|?*' else "_" for ch in raw)
    collapsed = " ".join(cleaned.split())
    return collapsed[:80] or "untitled"


async def _persist_project_cover_url(cover_url: str | None, *, user_id: UUID) -> str | None:
    return await persist_if_external(
        cover_url,
        f"projects/{user_id}/covers",
        fallback_extension=get_media_fallback_extension("image"),
        url_label="项目封面地址",
    )


async def _read_media_bytes(url: str, timeout: float = 60.0) -> bytes:
    if url.startswith("/uploads/"):
        local_path = resolve_upload_path(url)
        if not local_path.exists() or not local_path.is_file():
            raise FileNotFoundError(f"本地文件不存在: {url}")
        return local_path.read_bytes()

    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"}:
        raise ValueError(f"不支持的下载地址: {url}")
    safe_url = validate_outbound_url(url, label="项目资产地址")

    async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
        response = await client.get(safe_url)
        response.raise_for_status()
        return response.content


def _guess_asset_extension(asset: Asset) -> str:
    parsed = urlparse(asset.file_url)
    suffix = Path(unquote(parsed.path or asset.file_url)).suffix.lower()
    if suffix:
        return suffix
    if asset.asset_type == "image":
        return ".png"
    if asset.asset_type == "audio":
        return ".mp3"
    if asset.asset_type == "video":
        return ".mp4"
    return ".bin"


def _build_project_asset_download_filename(asset: Asset, fallback_index: int) -> str:
    safe_name = _sanitize_zip_segment(asset.name or f"asset_{fallback_index}")
    return f"{safe_name}_{fallback_index}{_guess_asset_extension(asset)}"


async def _to_response(p: Project, user_id: UUID | None, db: AsyncSession) -> ProjectResponse:
    return ProjectResponse(
        id=str(p.id),
        name=p.name,
        description=p.description,
        cover_url=p.cover_url,
        aspect_ratio=p.aspect_ratio,
        visual_style=p.visual_style,
        visual_style_label=await resolve_visual_style_label(p.visual_style, user_id, db),
        project_type=p.project_type,
        language=p.language,
        notes=p.notes,
        status=p.status,
        created_at=p.created_at.isoformat(),
        updated_at=p.updated_at.isoformat(),
    )


@router.get("", response_model=list[ProjectResponse])
async def list_projects(
    search: str | None = Query(None),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    query = select(Project).where(Project.user_id == user.id).order_by(Project.updated_at.desc())
    if search:
        query = query.where(
            or_(Project.name.ilike(f"%{search}%"), Project.description.ilike(f"%{search}%"))
        )
    result = await db.execute(query)
    return [await _to_response(p, user.id, db) for p in result.scalars().all()]


@router.post("", response_model=ProjectResponse)
async def create_project(req: CreateProjectRequest, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    cover_url = await _persist_project_cover_url(req.cover_url, user_id=user.id)
    project = Project(
        user_id=user.id,
        name=req.name,
        description=req.description,
        aspect_ratio=req.aspect_ratio,
        visual_style=req.visual_style,
        project_type=req.project_type,
        cover_url=cover_url,
    )
    db.add(project)
    await db.commit()
    await db.refresh(project)
    return await _to_response(project, user.id, db)


@router.get("/{project_id}", response_model=ProjectResponse)
async def get_project(project_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Project).where(Project.id == UUID(project_id), Project.user_id == user.id))
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="项目不存在")
    return await _to_response(project, user.id, db)


@router.post("/{project_id}/assets/download")
async def download_project_assets(
    project_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    project_result = await db.execute(
        select(Project).where(Project.id == UUID(project_id), Project.user_id == user.id)
    )
    project = project_result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="项目不存在")

    assets_result = await db.execute(
        apply_asset_visibility(
            select(Asset).where(Asset.project_id == project.id, Asset.user_id == user.id)
        )
        .order_by(Asset.created_at.desc())
    )
    assets = assets_result.scalars().all()
    if not assets:
        raise HTTPException(status_code=404, detail="该项目暂无可下载的项目资产")

    zip_buffer = io.BytesIO()
    added_count = 0
    project_segment = _sanitize_zip_segment(project.name)

    with zipfile.ZipFile(zip_buffer, "w", zipfile.ZIP_DEFLATED) as zip_file:
        for index, asset in enumerate(assets, start=1):
            try:
                content = await _read_media_bytes(asset.file_url)
            except Exception:
                continue

            category_segment = _sanitize_zip_segment(asset.category or asset.asset_type or "assets")
            filename = _build_project_asset_download_filename(asset, index)
            zip_file.writestr(f"{project_segment}/{category_segment}/{filename}", content)
            added_count += 1

    if added_count == 0:
        raise HTTPException(status_code=502, detail="该项目资产暂时无法打包下载")

    zip_buffer.seek(0)
    download_name = f"{project_segment}_项目资产.zip"
    return StreamingResponse(
        zip_buffer,
        media_type="application/zip",
        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{quote(download_name)}"},
    )


@router.patch("/{project_id}", response_model=ProjectResponse)
async def update_project(project_id: str, req: UpdateProjectRequest, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Project).where(Project.id == UUID(project_id), Project.user_id == user.id))
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="项目不存在")

    if req.name is not None:
        if not req.name.strip():
            raise HTTPException(status_code=400, detail="项目名称不能为空")
        project.name = req.name.strip()
    if req.description is not None:
        project.description = req.description
    if req.cover_url is not None:
        project.cover_url = await _persist_project_cover_url(req.cover_url, user_id=user.id)
    if req.aspect_ratio is not None:
        project.aspect_ratio = req.aspect_ratio
    if req.visual_style is not None:
        project.visual_style = req.visual_style
    if req.project_type is not None:
        project.project_type = req.project_type
    if req.language is not None:
        project.language = req.language
    if req.notes is not None:
        project.notes = req.notes
    if req.status is not None:
        project.status = req.status

    await db.commit()
    await db.refresh(project)
    return await _to_response(project, user.id, db)


@router.delete("/{project_id}")
async def delete_project(project_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Project).where(Project.id == UUID(project_id), Project.user_id == user.id))
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="项目不存在")

    await db.delete(project)
    await db.commit()
    return {"message": "已删除"}


@router.get("/{project_id}/overview", response_model=ProjectOverviewResponse)
async def get_project_overview(
    project_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    pid = UUID(project_id)

    # Verify project ownership
    result = await db.execute(
        select(Project).where(Project.id == pid, Project.user_id == user.id)
    )
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="项目不存在")

    # --- Asset counts ---
    # Subject counts by type
    subject_counts_result = await db.execute(
        select(Subject.type, func.count(Subject.id))
        .where(Subject.project_id == pid)
        .group_by(Subject.type)
    )
    subject_counts = {row[0]: row[1] for row in subject_counts_result.all()}

    # Storyboard count
    storyboard_count_result = await db.execute(
        select(func.count(Storyboard.id)).where(Storyboard.project_id == pid)
    )
    storyboard_count = storyboard_count_result.scalar() or 0

    # Asset counts by type (image, video)
    asset_counts_result = await db.execute(
        apply_asset_visibility(
            select(Asset.asset_type, func.count(Asset.id))
            .where(Asset.project_id == pid)
            .where(Asset.asset_type.in_(["image", "video"]))
        )
        .group_by(Asset.asset_type)
    )
    asset_type_counts = {row[0]: row[1] for row in asset_counts_result.all()}

    asset_counts = AssetCounts(
        character=subject_counts.get("character", 0),
        prop=subject_counts.get("prop", 0),
        scene=subject_counts.get("scene", 0),
        storyboard=storyboard_count,
        image=asset_type_counts.get("image", 0),
        video=asset_type_counts.get("video", 0),
    )

    # --- Storyboard thumbnails (up to 8 with image_url) ---
    thumbnails_result = await db.execute(
        select(Storyboard.id, Storyboard.image_url, Storyboard.shot_number)
        .where(Storyboard.project_id == pid, Storyboard.image_url.isnot(None))
        .order_by(Storyboard.shot_number)
        .limit(8)
    )
    storyboard_thumbnails = [
        StoryboardThumbnail(
            id=str(row.id),
            image_url=row.image_url,
            shot_number=row.shot_number,
        )
        for row in thumbnails_result.all()
    ]

    # --- Episode progress ---
    episodes_result = await db.execute(
        select(Episode)
        .where(Episode.project_id == pid)
        .order_by(Episode.episode_number)
    )
    episodes = episodes_result.scalars().all()

    project_storyboards_result = await db.execute(
        select(Storyboard)
        .where(Storyboard.project_id == pid)
        .order_by(Storyboard.episode_id, Storyboard.sort_order, Storyboard.shot_number)
    )
    project_storyboards = project_storyboards_result.scalars().all()

    storyboards_by_episode: dict[UUID, list[Storyboard]] = defaultdict(list)
    storyboard_lookup: dict[str, Storyboard] = {}
    for storyboard in project_storyboards:
        storyboard_lookup[str(storyboard.id)] = storyboard
        if storyboard.episode_id is not None:
            storyboards_by_episode[storyboard.episode_id].append(storyboard)

    storyboard_assets_result = await db.execute(
        apply_asset_visibility(
            select(Asset).where(
                Asset.project_id == pid,
                Asset.category == "storyboard",
                Asset.asset_type.in_(["image", "video"]),
            )
        )
        .order_by(Asset.created_at.desc())
    )
    storyboard_assets = storyboard_assets_result.scalars().all()

    asset_times_by_storyboard: dict[str, list] = defaultdict(list)
    episode_history_events: dict[UUID, list[tuple[object, StoryboardOperationRecord]]] = defaultdict(list)

    def append_history_event(
        storyboard: Storyboard,
        action: str,
        action_label: str,
        occurred_at,
        description: str,
    ) -> None:
        if storyboard.episode_id is None or occurred_at is None:
            return
        episode_history_events[storyboard.episode_id].append(
            (
                occurred_at,
                StoryboardOperationRecord(
                    storyboard_id=str(storyboard.id),
                    shot_number=storyboard.shot_number,
                    action=action,
                    action_label=action_label,
                    occurred_at=occurred_at.isoformat(),
                    description=description,
                ),
            )
        )

    for asset in storyboard_assets:
        metadata = asset.metadata_json if isinstance(asset.metadata_json, dict) else {}
        storyboard_id = metadata.get("storyboard_id")
        if not storyboard_id:
            continue
        storyboard = storyboard_lookup.get(str(storyboard_id))
        if storyboard is None or storyboard.episode_id is None:
            continue

        asset_times_by_storyboard[str(storyboard.id)].append(asset.created_at)
        if asset.asset_type == "image":
            append_history_event(
                storyboard,
                "generate_image",
                "生成图片",
                asset.created_at,
                f"分镜 {storyboard.shot_number} 已生成图片",
            )
        elif asset.asset_type == "video":
            append_history_event(
                storyboard,
                "generate_video",
                "生成视频",
                asset.created_at,
                f"分镜 {storyboard.shot_number} 已生成视频",
            )

    for storyboard in project_storyboards:
        append_history_event(
            storyboard,
            "create",
            "新建分镜",
            storyboard.created_at,
            f"新增了分镜 {storyboard.shot_number}",
        )

        updated_at = storyboard.updated_at
        created_at = storyboard.created_at
        if updated_at is None or created_at is None or updated_at <= created_at:
            continue

        nearby_asset_update = any(
            abs((asset_time - updated_at).total_seconds()) <= 5
            for asset_time in asset_times_by_storyboard.get(str(storyboard.id), [])
        )
        if nearby_asset_update:
            continue

        append_history_event(
            storyboard,
            "edit",
            "编辑分镜",
            updated_at,
            f"更新了分镜 {storyboard.shot_number}",
        )

    episode_progress: list[EpisodeProgress] = []
    for ep in episodes:
        episode_storyboards = storyboards_by_episode.get(ep.id, [])
        sb_count = len(episode_storyboards)
        img_count = sum(1 for storyboard in episode_storyboards if storyboard.image_url)
        vid_count = sum(1 for storyboard in episode_storyboards if storyboard.video_url)

        # Determine status
        if sb_count == 0:
            status = "no_storyboard"
        elif img_count == 0:
            status = "no_image"
        elif vid_count == sb_count:
            status = "videos_ready"
        elif img_count == sb_count:
            status = "images_ready"
        else:
            status = "in_progress"

        thumbnail_storyboard = next(
            (storyboard for storyboard in episode_storyboards if storyboard.image_url),
            None,
        )
        thumbnail_url = thumbnail_storyboard.image_url if thumbnail_storyboard else None

        operation_history = [
            record
            for _, record in sorted(
                episode_history_events.get(ep.id, []),
                key=lambda item: item[0],
                reverse=True,
            )[:4]
        ]

        episode_progress.append(
            EpisodeProgress(
                episode_id=str(ep.id),
                title=ep.title,
                episode_number=ep.episode_number,
                storyboard_count=sb_count,
                image_generated_count=img_count,
                video_generated_count=vid_count,
                thumbnail_url=thumbnail_url,
                status=status,
                operation_history=operation_history,
            )
        )

    return ProjectOverviewResponse(
        asset_counts=asset_counts,
        storyboard_thumbnails=storyboard_thumbnails,
        episode_progress=episode_progress,
    )
