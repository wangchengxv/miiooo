import io
import re
import zipfile
from pathlib import Path
from typing import Literal
from urllib.parse import quote, unquote, urlparse
from uuid import UUID

import httpx
from fastapi import APIRouter, Body, Depends, HTTPException, Query, UploadFile, File
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.models.project import Project
from app.models.episode import Episode
from app.models.subject import Subject
from app.models.storyboard import Storyboard
from app.models.asset import Asset
from app.models.model_config import ModelConfig
from app.services.storyboard_gen import generate_storyboard
from app.services.image_gen import image_gen_service
from app.services.model_capabilities import (
    infer_video_reference_mode,
    resolve_optional_model_toggle,
    resolve_user_model,
    validate_image_request,
    validate_video_request,
)
from app.services.asset_recycle import apply_asset_visibility
from app.services.media_storage import (
    build_upload_url,
    get_media_fallback_extension,
    persist_if_external,
    persist_many_if_external,
    persist_remote_file,
    persist_uploaded_file,
    resolve_upload_dir,
    resolve_upload_path,
)
from app.services.project_script_service import finalize_project_script, get_or_create_project_script
from app.services.video_gen import video_gen_service
from app.services.user_api_key import get_user_api_key, get_user_model_provider_runtime
from app.services.visual_styles import append_visual_styles, resolve_visual_style_text

router = APIRouter()

STORYBOARD_IMAGE_ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
STORYBOARD_IMAGE_ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/png", "image/webp"}
STORYBOARD_VIDEO_ALLOWED_EXTENSIONS = {".mp4", ".webm", ".mov"}
STORYBOARD_VIDEO_ALLOWED_CONTENT_TYPES = {"video/mp4", "video/webm", "video/quicktime"}
MAX_STORYBOARD_IMAGE_SIZE = 20 * 1024 * 1024
MAX_STORYBOARD_VIDEO_SIZE = 100 * 1024 * 1024


def _normalize_string_list(value) -> list[str]:
    if not isinstance(value, list):
        return []
    normalized: list[str] = []
    for item in value:
        if item is None:
            continue
        text = str(item).strip()
        if text:
            normalized.append(text)
    return normalized


def _resolve_reference_images(payload: dict | None) -> list[str]:
    data = payload or {}
    return _normalize_string_list(
        data.get("reference_images") or data.get("referenceImages")
    )


async def _get_project(project_id: str, user: User, db: AsyncSession) -> Project:
    result = await db.execute(select(Project).where(Project.id == UUID(project_id), Project.user_id == user.id))
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="项目不存在")
    return project


async def _list_storyboards_in_scope(
    db: AsyncSession,
    project_uuid: UUID,
    episode_uuid: UUID | None,
) -> list[Storyboard]:
    query = select(Storyboard).where(Storyboard.project_id == project_uuid)
    if episode_uuid is None:
        query = query.where(Storyboard.episode_id.is_(None))
    else:
        query = query.where(Storyboard.episode_id == episode_uuid)
    query = query.order_by(Storyboard.sort_order, Storyboard.shot_number, Storyboard.created_at)
    result = await db.execute(query)
    return result.scalars().all()


def _normalize_subject_name(value: str | None) -> str:
    if not value:
        return ""
    normalized = value.strip().lower()
    normalized = re.sub(r"^(角色|人物|场景|地点|道具|物件|props?|characters?|scene)[:：\s-]+", "", normalized)
    normalized = normalized.strip("[]【】()（）\"'“”‘’")
    normalized = re.sub(r"\s+", "", normalized)
    normalized = re.sub(r"[^0-9a-z_\u4e00-\u9fff]+", "", normalized)
    return normalized


def _build_subject_id_maps(subjects: list[Subject], subject_type: str) -> tuple[dict[str, str], dict[str, str]]:
    exact_map: dict[str, str] = {}
    normalized_map: dict[str, str] = {}
    for subject in subjects:
        if subject.type != subject_type:
            continue
        exact_name = (subject.name or "").strip()
        if not exact_name:
            continue
        subject_id = str(subject.id)
        exact_map[exact_name] = subject_id
        normalized_name = _normalize_subject_name(exact_name)
        if normalized_name and normalized_name not in normalized_map:
            normalized_map[normalized_name] = subject_id
    return exact_map, normalized_map


def _resolve_subject_id(
    value: str | None,
    *,
    exact_map: dict[str, str],
    normalized_map: dict[str, str],
) -> str | None:
    if not value:
        return None

    stripped = value.strip()
    if not stripped:
        return None

    if stripped in exact_map:
        return exact_map[stripped]

    normalized = _normalize_subject_name(stripped)
    if not normalized:
        return None

    direct_match = normalized_map.get(normalized)
    if direct_match:
        return direct_match

    if len(normalized) >= 2:
        for candidate_name, subject_id in normalized_map.items():
            if normalized in candidate_name or candidate_name in normalized:
                return subject_id

    return None


def _resolve_subject_ids(
    values: list[str] | None,
    *,
    exact_map: dict[str, str],
    normalized_map: dict[str, str],
) -> list[str]:
    resolved_ids: list[str] = []
    for value in values or []:
        subject_id = _resolve_subject_id(
            value,
            exact_map=exact_map,
            normalized_map=normalized_map,
        )
        if subject_id and subject_id not in resolved_ids:
            resolved_ids.append(subject_id)
    return resolved_ids


def _sanitize_zip_segment(value: str | None) -> str:
    cleaned = re.sub(r'[\\/:*?"<>|]+', "_", (value or "").strip())
    return cleaned or "project"


def _build_archive_filename(shot_number: int, url: str, fallback_ext: str) -> str:
    parsed = urlparse(url)
    ext = Path(unquote(parsed.path or url)).suffix.lower() or fallback_ext
    return f"shot_{shot_number}{ext}"


async def _read_media_bytes(url: str, timeout: float) -> bytes:
    if url.startswith("/uploads/"):
        local_path = resolve_upload_path(url)
        if not local_path.exists() or not local_path.is_file():
            raise FileNotFoundError(f"本地文件不存在: {url}")
        return local_path.read_bytes()

    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"}:
        raise ValueError(f"不支持的下载地址: {url}")

    async with httpx.AsyncClient(timeout=timeout) as client:
        resp = await client.get(url)
        resp.raise_for_status()
        return resp.content


async def _build_storyboard_zip_response(
    *,
    shots: list[Storyboard],
    project_name: str,
    url_getter,
    fallback_ext: str,
    timeout: float,
    empty_detail: str,
    download_name: str,
) -> StreamingResponse:
    zip_buffer = io.BytesIO()
    added_count = 0

    with zipfile.ZipFile(zip_buffer, "w", zipfile.ZIP_DEFLATED) as zip_file:
        for shot in sorted(shots, key=lambda item: (item.sort_order, item.shot_number)):
            url = url_getter(shot)
            if not url:
                continue

            filename = _build_archive_filename(shot.shot_number, url, fallback_ext)
            try:
                content = await _read_media_bytes(url, timeout)
            except Exception:
                continue

            zip_file.writestr(f"{_sanitize_zip_segment(project_name)}/{filename}", content)
            added_count += 1

    if added_count == 0:
        raise HTTPException(status_code=502, detail=empty_detail)

    zip_buffer.seek(0)
    return StreamingResponse(
        zip_buffer,
        media_type="application/zip",
        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{quote(download_name)}"},
    )


class StoryboardResponse(BaseModel):
    id: str
    project_id: str
    episode_id: str | None
    shot_number: int
    content: str | None
    shot_type: str | None
    camera: str | None
    camera_angle: str | None
    composition: str | None
    duration: float | None
    lighting: str | None
    ambient_sound: str | None
    voiceover: str | None
    image_prompt: str | None
    image_url: str | None
    video_url: str | None
    video_asset_id: str | None = None
    video_thumbnail_url: str | None = None
    video_duration: float | None = None
    video_model: str | None = None
    video_resolution: str | None = None
    video_ratio: str | None = None
    video_is_primary: bool = False
    character_ids: list[str] | None
    scene_id: str | None
    prop_ids: list[str] | None
    reference_image_urls: list[str] | None
    gen_params: dict | None
    sort_order: int
    created_at: str
    updated_at: str


def _coerce_float(value) -> float | None:
    try:
        if value is None:
            return None
        parsed = float(value)
        return parsed if parsed >= 0 else None
    except (TypeError, ValueError):
        return None


def _get_asset_metadata(asset: Asset | None) -> dict:
    if not asset or not isinstance(asset.metadata_json, dict):
        return {}
    return asset.metadata_json


def _get_storyboard_gen_params(storyboard: Storyboard) -> dict:
    return storyboard.gen_params if isinstance(storyboard.gen_params, dict) else {}


def _get_asset_storyboard_id(asset: Asset) -> str | None:
    metadata = _get_asset_metadata(asset)
    storyboard_id = metadata.get("storyboard_id")
    return str(storyboard_id) if storyboard_id else None


def _select_storyboard_video_asset(
    storyboard: Storyboard,
    assets_by_storyboard_id: dict[str, list[Asset]],
    assets_by_file_url: dict[str, list[Asset]],
) -> Asset | None:
    storyboard_id = str(storyboard.id)
    candidates = assets_by_storyboard_id.get(storyboard_id, [])
    if storyboard.video_url:
        matched = next((asset for asset in candidates if asset.file_url == storyboard.video_url), None)
        if matched:
            return matched
    if candidates:
        return candidates[0]
    if storyboard.video_url:
        file_candidates = assets_by_file_url.get(storyboard.video_url, [])
        if file_candidates:
            return file_candidates[0]
    return None


async def _get_storyboard_video_assets(
    db: AsyncSession,
    *,
    project_id: UUID,
    user_id: UUID,
) -> tuple[dict[str, list[Asset]], dict[str, list[Asset]]]:
    result = await db.execute(
        apply_asset_visibility(
            select(Asset).where(
                Asset.user_id == user_id,
                Asset.project_id == project_id,
                Asset.category == "storyboard",
                Asset.asset_type == "video",
            )
        )
        .order_by(Asset.created_at.desc())
    )
    assets = result.scalars().all()
    assets_by_storyboard_id: dict[str, list[Asset]] = {}
    assets_by_file_url: dict[str, list[Asset]] = {}
    for asset in assets:
        asset_storyboard_id = _get_asset_storyboard_id(asset)
        if asset_storyboard_id:
            assets_by_storyboard_id.setdefault(asset_storyboard_id, []).append(asset)
        if asset.file_url:
            assets_by_file_url.setdefault(asset.file_url, []).append(asset)
    return assets_by_storyboard_id, assets_by_file_url


def _to_response(
    s: Storyboard,
    *,
    video_asset: Asset | None = None,
) -> StoryboardResponse:
    asset_metadata = _get_asset_metadata(video_asset)
    gen_params = _get_storyboard_gen_params(s)
    asset_size = video_asset.size if video_asset else None
    video_duration = (
        _coerce_float(asset_metadata.get("duration"))
        or _coerce_float(gen_params.get("video_duration"))
        or _coerce_float(s.duration)
    )
    video_resolution = (
        asset_metadata.get("resolution")
        or gen_params.get("video_resolution")
        or asset_size
    )
    video_ratio = asset_metadata.get("ratio") or gen_params.get("video_ratio") or gen_params.get("ratio")
    video_thumbnail_url = (
        (video_asset.thumbnail_url if video_asset else None)
        or asset_metadata.get("thumbnail_url")
        or gen_params.get("video_thumbnail_url")
        or s.image_url
    )
    return StoryboardResponse(
        id=str(s.id),
        project_id=str(s.project_id),
        episode_id=str(s.episode_id) if s.episode_id else None,
        shot_number=s.shot_number,
        content=s.content,
        shot_type=s.shot_type,
        camera=s.camera,
        camera_angle=s.camera_angle,
        composition=s.composition,
        duration=s.duration,
        lighting=s.lighting,
        ambient_sound=s.ambient_sound,
        voiceover=s.voiceover,
        image_prompt=s.image_prompt,
        image_url=s.image_url,
        video_url=s.video_url,
        video_asset_id=str(video_asset.id) if video_asset else None,
        video_thumbnail_url=video_thumbnail_url,
        video_duration=video_duration,
        video_model=(video_asset.model if video_asset else None) or gen_params.get("video_model"),
        video_resolution=video_resolution,
        video_ratio=video_ratio,
        video_is_primary=video_asset.is_primary if video_asset else False,
        character_ids=s.character_ids,
        scene_id=str(s.scene_id) if s.scene_id else None,
        prop_ids=s.prop_ids,
        reference_image_urls=s.reference_image_urls,
        gen_params=s.gen_params,
        sort_order=s.sort_order,
        created_at=s.created_at.isoformat(),
        updated_at=s.updated_at.isoformat(),
    )


async def _load_storyboard_subject_context(
    db: AsyncSession,
    *,
    project_id: str,
) -> tuple[list[Subject], list[dict], list[dict], list[dict], dict[str, str], dict[str, str], dict[str, str]]:
    subject_result = await db.execute(
        select(Subject).where(Subject.project_id == UUID(project_id))
    )
    subjects = subject_result.scalars().all()
    characters = [
        {
            "name": s.name,
            "role": s.role,
            "description": s.description,
            "appearance": s.appearance,
            "personality": s.personality,
        }
        for s in subjects
        if s.type == "character"
    ]
    scenes = [
        {
            "name": s.name,
            "description": s.description,
            "time_setting": s.time_setting,
            "atmosphere": s.atmosphere,
        }
        for s in subjects
        if s.type == "scene"
    ]
    props = [
        {
            "name": s.name,
            "description": s.description,
            "importance": s.importance,
        }
        for s in subjects
        if s.type == "prop"
    ]
    char_map, _ = _build_subject_id_maps(subjects, "character")
    scene_map, _ = _build_subject_id_maps(subjects, "scene")
    prop_map, _ = _build_subject_id_maps(subjects, "prop")
    return subjects, characters, scenes, props, char_map, scene_map, prop_map


async def _generate_storyboards_for_episode(
    *,
    project_id: str,
    episode: Episode,
    model: str | None,
    subjects: list[Subject],
    user: User,
    db: AsyncSession,
    visual_style: str,
    replace_existing: bool = False,
) -> list[Storyboard]:
    if not episode.content:
        raise HTTPException(status_code=400, detail=f"第 {episode.episode_number} 集剧本为空，请先完善正式分集")

    characters = [
        {
            "name": s.name,
            "role": s.role,
            "description": s.description,
            "appearance": s.appearance,
            "personality": s.personality,
        }
        for s in subjects
        if s.type == "character"
    ]
    scenes = [
        {
            "name": s.name,
            "description": s.description,
            "time_setting": s.time_setting,
            "atmosphere": s.atmosphere,
        }
        for s in subjects
        if s.type == "scene"
    ]
    props = [
        {
            "name": s.name,
            "description": s.description,
            "importance": s.importance,
        }
        for s in subjects
        if s.type == "prop"
    ]
    char_map, normalized_char_map = _build_subject_id_maps(subjects, "character")
    scene_map, normalized_scene_map = _build_subject_id_maps(subjects, "scene")
    prop_map, normalized_prop_map = _build_subject_id_maps(subjects, "prop")

    key_data = await get_user_api_key(user.id, db)
    if not key_data:
        raise HTTPException(status_code=400, detail="未配置 API Key，请先在设置中配置")
    api_key, base_url = key_data

    try:
        shots = await generate_storyboard(
            episode.content,
            characters,
            scenes,
            props,
            api_key=api_key,
            base_url=base_url,
            model=model,
            visual_style=visual_style,
            episode_title=episode.title,
            episode_number=episode.episode_number,
        )
    except Exception as e:
        raise HTTPException(
            status_code=502,
            detail=f"第 {episode.episode_number} 集 AI 分镜生成失败: {str(e)}",
        ) from e

    if replace_existing:
        await db.execute(
            delete(Storyboard).where(
                Storyboard.project_id == UUID(project_id),
                Storyboard.episode_id == episode.id,
            )
        )
        await db.flush()

    created: list[Storyboard] = []
    for idx, shot in enumerate(shots):
        raw_characters = shot.get("characters", [])
        if isinstance(raw_characters, str):
            raw_characters = [raw_characters]
        elif not isinstance(raw_characters, list):
            raw_characters = []
        shot_char_ids = _resolve_subject_ids(
            raw_characters,
            exact_map=char_map,
            normalized_map=normalized_char_map,
        )

        shot_scene_id = None
        scene_name = shot.get("scene")
        resolved_scene_id = _resolve_subject_id(
            scene_name,
            exact_map=scene_map,
            normalized_map=normalized_scene_map,
        )
        if resolved_scene_id:
            shot_scene_id = UUID(resolved_scene_id)

        raw_props = shot.get("props", [])
        if isinstance(raw_props, str):
            raw_props = [raw_props]
        elif not isinstance(raw_props, list):
            raw_props = []
        shot_prop_ids = _resolve_subject_ids(
            raw_props,
            exact_map=prop_map,
            normalized_map=normalized_prop_map,
        )

        storyboard = Storyboard(
            project_id=UUID(project_id),
            episode_id=episode.id,
            shot_number=idx + 1,
            content=shot.get("content"),
            shot_type=shot.get("shot_type"),
            camera=shot.get("camera"),
            duration=shot.get("duration"),
            image_prompt=shot.get("image_prompt"),
            character_ids=shot_char_ids or None,
            scene_id=shot_scene_id,
            prop_ids=shot_prop_ids or None,
            gen_params={
                "ai_subject_candidates": {
                    "characters": raw_characters,
                    "scene": scene_name,
                    "props": raw_props,
                },
                "beat_refs": shot.get("beat_refs") or [],
            },
            sort_order=idx,
        )
        db.add(storyboard)
        created.append(storyboard)

    await db.flush()
    return created


@router.get("", response_model=list[StoryboardResponse])
async def list_storyboards(
    project_id: str,
    episode_id: str | None = Query(None),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    project_uuid = UUID(project_id)
    await _get_project(project_id, user, db)
    query = select(Storyboard).where(Storyboard.project_id == project_uuid)
    if episode_id:
        query = query.where(Storyboard.episode_id == UUID(episode_id))
    query = query.order_by(Storyboard.sort_order, Storyboard.shot_number)
    result = await db.execute(query)
    storyboards = result.scalars().all()
    assets_by_storyboard_id, assets_by_file_url = await _get_storyboard_video_assets(
        db,
        project_id=project_uuid,
        user_id=user.id,
    )
    return [
        _to_response(
            storyboard,
            video_asset=_select_storyboard_video_asset(
                storyboard,
                assets_by_storyboard_id,
                assets_by_file_url,
            ),
        )
        for storyboard in storyboards
    ]


class StoryboardCreate(BaseModel):
    episode_id: str | None = None
    shot_number: int = 1
    content: str | None = None
    shot_type: str | None = None
    camera: str | None = None
    camera_angle: str | None = None
    composition: str | None = None
    duration: float | None = None
    lighting: str | None = None
    ambient_sound: str | None = None
    voiceover: str | None = None
    image_prompt: str | None = None
    character_ids: list[str] | None = None
    scene_id: str | None = None
    prop_ids: list[str] | None = None
    anchor_storyboard_id: str | None = None
    position: str | None = None
    clone_from_storyboard_id: str | None = None


@router.post("", response_model=StoryboardResponse, status_code=201)
async def create_storyboard(
    project_id: str,
    req: StoryboardCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _get_project(project_id, user, db)
    project_uuid = UUID(project_id)
    episode_uuid = UUID(req.episode_id) if req.episode_id else None

    existing_storyboards = await _list_storyboards_in_scope(db, project_uuid, episode_uuid)

    position = req.position or "end"
    if position not in {"above", "below", "end"}:
        raise HTTPException(status_code=422, detail="position 仅支持 above、below、end")

    insert_index = len(existing_storyboards)
    if req.anchor_storyboard_id:
        anchor_index = next(
            (idx for idx, item in enumerate(existing_storyboards) if str(item.id) == req.anchor_storyboard_id),
            None,
        )
        if anchor_index is None:
            raise HTTPException(status_code=404, detail="锚点分镜不存在或不在当前集")
        insert_index = anchor_index if position == "above" else anchor_index + 1

    clone_source = None
    if req.clone_from_storyboard_id:
        clone_source = next(
            (item for item in existing_storyboards if str(item.id) == req.clone_from_storyboard_id),
            None,
        )
        if clone_source is None:
            clone_result = await db.execute(
                select(Storyboard).where(
                    Storyboard.id == UUID(req.clone_from_storyboard_id),
                    Storyboard.project_id == project_uuid,
                )
            )
            clone_source = clone_result.scalar_one_or_none()
        if not clone_source:
            raise HTTPException(status_code=404, detail="复制来源分镜不存在")

    sb = Storyboard(
        project_id=project_uuid,
        episode_id=episode_uuid,
        shot_number=insert_index + 1,
        content=req.content if req.content is not None else (clone_source.content if clone_source else None),
        shot_type=req.shot_type if req.shot_type is not None else (clone_source.shot_type if clone_source else None),
        camera=req.camera if req.camera is not None else (clone_source.camera if clone_source else None),
        camera_angle=req.camera_angle if req.camera_angle is not None else (clone_source.camera_angle if clone_source else None),
        composition=req.composition if req.composition is not None else (clone_source.composition if clone_source else None),
        duration=req.duration if req.duration is not None else (clone_source.duration if clone_source else None),
        lighting=req.lighting if req.lighting is not None else (clone_source.lighting if clone_source else None),
        ambient_sound=req.ambient_sound if req.ambient_sound is not None else (clone_source.ambient_sound if clone_source else None),
        voiceover=req.voiceover if req.voiceover is not None else (clone_source.voiceover if clone_source else None),
        image_prompt=req.image_prompt if req.image_prompt is not None else (clone_source.image_prompt if clone_source else None),
        character_ids=req.character_ids if req.character_ids is not None else (clone_source.character_ids if clone_source else None),
        scene_id=UUID(req.scene_id) if req.scene_id else (clone_source.scene_id if clone_source else None),
        prop_ids=req.prop_ids if req.prop_ids is not None else (clone_source.prop_ids if clone_source else None),
        sort_order=insert_index,
    )
    db.add(sb)

    ordered_storyboards = existing_storyboards.copy()
    ordered_storyboards.insert(insert_index, sb)
    for idx, storyboard in enumerate(ordered_storyboards):
        storyboard.sort_order = idx
        storyboard.shot_number = idx + 1

    await db.commit()
    await db.refresh(sb)
    return _to_response(sb)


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


async def _get_default_video_model(user_id: UUID, db: AsyncSession) -> str:
    default_result = await db.execute(
        select(ModelConfig).where(
            ModelConfig.user_id == user_id,
            ModelConfig.category == "video",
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
            ModelConfig.category == "video",
            ModelConfig.is_enabled == True,
        )
    )
    fallback_model = fallback_result.scalar_one_or_none()
    if fallback_model:
        return fallback_model.model_id
    return "doubao-seedance-2.0"


class GenerateVideoRequest(BaseModel):
    mode: str = "multi_param"
    prompt: str | None = None
    model: str = "video-gen-1"
    reference_mode: str | None = None
    reference_images: list[str] | None = None
    first_frame_url: str | None = None
    last_frame_url: str | None = None
    duration: float | str = 5.0
    resolution: str | None = None
    sound_effect: bool = False
    reference_video_url: str | None = None
    reference_audio_url: str | None = None
    ratio: str | None = None
    generate_mode: str | None = None
    generate_audio: bool | None = None
    watermark: bool | None = None
    mentioned_subjects: list[str] | None = None
    mentions: list["StoryboardPromptMention"] | None = None
    attachments: list["StoryboardAssetBinding"] | None = None
    first_frame_asset_id: str | None = None
    last_frame_asset_id: str | None = None
    reference_video_asset_id: str | None = None
    reference_audio_asset_id: str | None = None
    reference_image_asset_ids: list[str] | None = None


class StoryboardPromptMention(BaseModel):
    mention_id: str | None = None
    asset_id: str | None = None
    asset_type: Literal["image", "video", "audio"] | None = None
    asset_name: str | None = None
    display_text: str
    start: int | None = None
    end: int | None = None
    intended_role: str | None = None


class StoryboardAssetBinding(BaseModel):
    asset_id: str | None = None
    asset_type: Literal["image", "video", "audio"] | None = None
    asset_name: str | None = None
    url: str | None = None
    role: str | None = None
    source: str | None = None


@router.post("/{storyboard_id}/generate-video", response_model=StoryboardResponse)
async def generate_storyboard_video(
    project_id: str,
    storyboard_id: str,
    req: GenerateVideoRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _get_project(project_id, user, db)
    result = await db.execute(
        select(Storyboard).where(Storyboard.id == UUID(storyboard_id), Storyboard.project_id == UUID(project_id))
    )
    sb = result.scalar_one_or_none()
    if not sb:
        raise HTTPException(status_code=404, detail="分镜不存在")

    prompt = req.prompt or sb.image_prompt or sb.content
    if not prompt:
        raise HTTPException(status_code=400, detail="无可用提示词")

    stored_gen_params = sb.gen_params or {}
    requested_model = req.model or await _get_default_video_model(user.id, db)
    model = await resolve_user_model(
        db=db,
        user_id=user.id,
        category="video",
        requested_model=requested_model,
        fallback_model=requested_model,
    )
    provider_runtime = await get_user_model_provider_runtime(
        user.id,
        db,
        category="video",
        requested_model=model,
    )
    if not provider_runtime:
        raise HTTPException(status_code=400, detail="未配置视频模型对应服务商，请先在设置中配置")
    api_key, base_url, _, model, _, default_video_watermark = provider_runtime
    explicit_first_frame = req.first_frame_url
    first_frame = explicit_first_frame or sb.image_url
    last_frame = req.last_frame_url
    request_reference_images = _resolve_reference_images(req.model_dump())
    reference_images = request_reference_images or list(sb.reference_image_urls or [])
    reference_video_url = req.reference_video_url or stored_gen_params.get("reference_video_url")
    reference_audio_url = req.reference_audio_url or stored_gen_params.get("reference_audio_url")
    ratio = req.ratio or stored_gen_params.get("ratio") or "16:9"
    generate_mode = req.generate_mode or stored_gen_params.get("generate_mode")
    generate_audio = (
        resolve_optional_model_toggle(
            model_id=model,
            category="video",
            capability_key="supports_generate_audio_toggle",
            requested_value=req.generate_audio,
            stored_value=stored_gen_params.get("generate_audio"),
        )
    )
    watermark = (
        resolve_optional_model_toggle(
            model_id=model,
            category="video",
            capability_key="supports_watermark_toggle",
            requested_value=req.watermark,
            default_value=default_video_watermark,
            stored_value=stored_gen_params.get("watermark"),
        )
    )
    reference_mode = (
        (req.reference_mode or "").strip()
        or infer_video_reference_mode(
            model,
            first_frame_url=first_frame,
            last_frame_url=last_frame,
            reference_video_url=reference_video_url,
            fallback_to_full_on_unsupported_first_frame=True,
        )
    )
    validated = validate_video_request(
        model=model,
        prompt=prompt,
        ratio=ratio,
        resolution=req.resolution,
        duration=req.duration,
        reference_mode=reference_mode,
        first_frame_url=first_frame,
        last_frame_url=last_frame,
        reference_video_url=reference_video_url,
        reference_audio_url=reference_audio_url,
        attachments=[
            item.model_dump(exclude_none=True)
            for item in (req.attachments or [])
        ],
        first_frame_asset_id=req.first_frame_asset_id,
        last_frame_asset_id=req.last_frame_asset_id,
        reference_video_asset_id=req.reference_video_asset_id,
        reference_audio_asset_id=req.reference_audio_asset_id,
        reference_image_asset_ids=req.reference_image_asset_ids or [],
        generate_audio=generate_audio,
        watermark=watermark,
    )
    primary_reference_image = reference_images[0] if len(reference_images) > 0 else None
    secondary_reference_image = reference_images[1] if len(reference_images) > 1 else None
    effective_image_url = primary_reference_image if validated["reference_mode"] == "full" else None
    effective_first_frame = None
    if validated["reference_mode"] in {"first_frame", "video_ref"}:
        effective_first_frame = first_frame
    elif validated["reference_mode"] == "full":
        effective_first_frame = explicit_first_frame
    effective_last_frame = (
        last_frame
        if validated["reference_mode"] in {"full", "last_frame", "video_ref"}
        else None
    )
    if validated["reference_mode"] == "full":
        if not effective_image_url and effective_first_frame:
            effective_image_url = effective_first_frame
        if not effective_image_url and primary_reference_image:
            effective_image_url = primary_reference_image
        if not effective_image_url and not effective_first_frame and sb.image_url:
            effective_first_frame = sb.image_url
        if not effective_last_frame and secondary_reference_image:
            effective_last_frame = secondary_reference_image
    ratio = validated["ratio"] or ratio

    try:
        result_data = await video_gen_service.generate(
            prompt=prompt,
            api_key=api_key,
            base_url=base_url,
            image_url=effective_image_url,
            model=model,
            duration=req.duration,
            reference_mode=validated["reference_mode"],
            first_frame_url=effective_first_frame,
            last_frame_url=effective_last_frame,
            resolution=validated["resolution"],
            sound_effect=req.sound_effect,
            reference_video_url=reference_video_url,
            reference_audio_url=reference_audio_url,
            ratio=ratio,
            generate_mode=generate_mode,
            generate_audio=generate_audio,
            watermark=watermark,
            mentions=[
                item.model_dump(exclude_none=True)
                for item in (req.mentions or [])
            ],
            attachments=[
                item.model_dump(exclude_none=True)
                for item in (req.attachments or [])
            ],
            first_frame_asset_id=req.first_frame_asset_id,
            last_frame_asset_id=req.last_frame_asset_id,
            reference_video_asset_id=req.reference_video_asset_id,
            reference_audio_asset_id=req.reference_audio_asset_id,
            reference_image_asset_ids=req.reference_image_asset_ids or [],
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"视频生成失败: {str(e)}")

    if not result_data.get("url"):
        raise HTTPException(status_code=502, detail="视频生成失败: 未返回视频地址")

    video_url = await persist_if_external(
        result_data.get("url"),
        f"storyboards/{project_id}/videos",
        fallback_extension=get_media_fallback_extension("video"),
        url_label="分镜视频地址",
    )
    if not video_url:
        raise HTTPException(status_code=502, detail="视频生成失败: 视频地址托管失败")

    video_thumbnail_url = await persist_if_external(
        result_data.get("thumbnail_url") or sb.image_url,
        f"storyboards/{project_id}/video-thumbnails",
        fallback_extension=get_media_fallback_extension("image"),
        url_label="分镜视频缩略图地址",
    )
    reference_images_to_persist = list(
        dict.fromkeys(
            request_reference_images
            or [url for url in [effective_image_url, effective_first_frame, effective_last_frame] if url]
        )
    )
    reference_image_urls = await persist_many_if_external(
        reference_images_to_persist,
        f"storyboards/{project_id}/video-reference-images",
        fallback_extension=get_media_fallback_extension("image"),
        url_label="分镜视频参考图地址",
    )

    sb.video_url = video_url
    sb.reference_image_urls = reference_image_urls or None
    video_duration = _coerce_float(result_data.get("duration")) or _coerce_float(req.duration)
    video_resolution = validated["resolution"] or stored_gen_params.get("video_resolution")
    sb.gen_params = {
        **stored_gen_params,
        "reference_video_url": reference_video_url,
        "reference_audio_url": reference_audio_url,
        "reference_mode": validated["reference_mode"],
        "ratio": ratio,
        "generate_mode": generate_mode,
        "generate_audio": generate_audio,
        "watermark": watermark,
        "video_model": model,
        "video_resolution": video_resolution,
        "video_ratio": ratio,
        "video_duration": video_duration,
        "video_thumbnail_url": video_thumbnail_url,
        "prompt_raw": prompt,
        "prompt_resolved": result_data.get("prompt_resolved") or prompt,
        "asset_bindings": result_data.get("asset_bindings") or [],
    }

    asset = Asset(
        user_id=user.id,
        project_id=UUID(project_id),
        name=f"分镜视频 #{sb.shot_number}",
        asset_type="video",
        category="storyboard",
        file_url=video_url,
        thumbnail_url=video_thumbnail_url,
        prompt=prompt,
        model=model,
        size=video_resolution,
        metadata_json={
            "storyboard_id": str(sb.id),
            "shot_number": sb.shot_number,
            "duration": video_duration,
            "resolution": video_resolution,
            "ratio": ratio,
            "watermark": watermark,
            "thumbnail_url": video_thumbnail_url,
            "source": "storyboard_video_preview",
            "prompt_raw": prompt,
            "prompt_resolved": result_data.get("prompt_resolved") or prompt,
            "asset_bindings": result_data.get("asset_bindings") or [],
        },
    )
    db.add(asset)

    await db.commit()
    await db.refresh(sb)
    return _to_response(sb, video_asset=asset)


class BatchDownloadRequest(BaseModel):
    storyboard_ids: list[str] | None = None


@router.get("/{storyboard_id}/download-video")
async def download_storyboard_video(
    project_id: str,
    storyboard_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    project = await _get_project(project_id, user, db)
    result = await db.execute(
        select(Storyboard).where(
            Storyboard.id == UUID(storyboard_id),
            Storyboard.project_id == UUID(project_id),
        )
    )
    storyboard = result.scalar_one_or_none()
    if not storyboard or not storyboard.video_url:
        raise HTTPException(status_code=404, detail="当前分镜没有可下载的视频")

    try:
        content = await _read_media_bytes(storyboard.video_url, 120.0)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="视频文件不存在")
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"视频下载失败: {exc}")

    filename = _build_archive_filename(storyboard.shot_number, storyboard.video_url, ".mp4")
    project_prefix = _sanitize_zip_segment(project.name)
    return StreamingResponse(
        io.BytesIO(content),
        media_type="video/mp4",
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{quote(project_prefix + '_' + filename)}"
        },
    )


@router.post("/download/images")
async def batch_download_images(
    project_id: str,
    req: BatchDownloadRequest = None,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _get_project(project_id, user, db)

    query = select(Storyboard).where(Storyboard.project_id == UUID(project_id))
    if req and req.storyboard_ids:
        query = query.where(Storyboard.id.in_([UUID(sid) for sid in req.storyboard_ids]))
    query = query.where(Storyboard.image_url.isnot(None))

    result = await db.execute(query)
    shots = result.scalars().all()

    if not shots:
        raise HTTPException(status_code=404, detail="没有可下载的分镜图")

    project_result = await db.execute(select(Project).where(Project.id == UUID(project_id)))
    project = project_result.scalar_one_or_none()
    project_name = project.name if project else "project"
    return await _build_storyboard_zip_response(
        shots=shots,
        project_name=project_name,
        url_getter=lambda shot: shot.image_url,
        fallback_ext=".png",
        timeout=30.0,
        empty_detail="没有可成功下载的分镜图",
        download_name=f"{_sanitize_zip_segment(project_name)}_分镜图.zip",
    )


@router.post("/download/videos")
async def batch_download_videos(
    project_id: str,
    req: BatchDownloadRequest = None,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _get_project(project_id, user, db)

    query = select(Storyboard).where(Storyboard.project_id == UUID(project_id))
    if req and req.storyboard_ids:
        query = query.where(Storyboard.id.in_([UUID(sid) for sid in req.storyboard_ids]))
    query = query.where(Storyboard.video_url.isnot(None))

    result = await db.execute(query)
    shots = result.scalars().all()

    if not shots:
        raise HTTPException(status_code=404, detail="没有可下载的分镜视频")

    project_result = await db.execute(select(Project).where(Project.id == UUID(project_id)))
    project = project_result.scalar_one_or_none()
    project_name = project.name if project else "project"
    return await _build_storyboard_zip_response(
        shots=shots,
        project_name=project_name,
        url_getter=lambda shot: shot.video_url,
        fallback_ext=".mp4",
        timeout=120.0,
        empty_detail="没有可成功下载的分镜视频",
        download_name=f"{_sanitize_zip_segment(project_name)}_分镜视频.zip",
    )


class StoryboardUpdate(BaseModel):
    content: str | None = None
    shot_type: str | None = None
    camera: str | None = None
    camera_angle: str | None = None
    composition: str | None = None
    duration: float | None = None
    lighting: str | None = None
    ambient_sound: str | None = None
    voiceover: str | None = None
    image_prompt: str | None = None
    image_url: str | None = None
    video_url: str | None = None
    character_ids: list[str] | None = None
    scene_id: str | None = None
    prop_ids: list[str] | None = None
    reference_image_urls: list[str] | None = None
    gen_params: dict | None = None


@router.patch("/{storyboard_id}", response_model=StoryboardResponse)
async def update_storyboard(
    project_id: str,
    storyboard_id: str,
    req: StoryboardUpdate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _get_project(project_id, user, db)
    result = await db.execute(
        select(Storyboard).where(Storyboard.id == UUID(storyboard_id), Storyboard.project_id == UUID(project_id))
    )
    sb = result.scalar_one_or_none()
    if not sb:
        raise HTTPException(status_code=404, detail="分镜不存在")

    for field in ["content", "shot_type", "camera", "camera_angle", "composition", "duration",
                  "lighting", "ambient_sound", "voiceover", "image_prompt", "image_url", "video_url",
                  "character_ids", "prop_ids", "reference_image_urls", "gen_params"]:
        value = getattr(req, field)
        if value is not None:
            setattr(sb, field, value)

    if req.scene_id is not None:
        sb.scene_id = UUID(req.scene_id) if req.scene_id else None

    await db.commit()
    await db.refresh(sb)
    return _to_response(sb)


@router.delete("/{storyboard_id}")
async def delete_storyboard(
    project_id: str,
    storyboard_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _get_project(project_id, user, db)
    result = await db.execute(
        select(Storyboard).where(Storyboard.id == UUID(storyboard_id), Storyboard.project_id == UUID(project_id))
    )
    sb = result.scalar_one_or_none()
    if not sb:
        raise HTTPException(status_code=404, detail="分镜不存在")
    scope_episode_id = sb.episode_id
    await db.delete(sb)
    await db.flush()
    remaining_storyboards = await _list_storyboards_in_scope(db, UUID(project_id), scope_episode_id)
    for idx, storyboard in enumerate(remaining_storyboards):
        storyboard.sort_order = idx
        storyboard.shot_number = idx + 1
    await db.commit()
    return {"message": "已删除"}


class ReorderRequest(BaseModel):
    ordered_ids: list[str]


@router.post("/reorder")
async def reorder_storyboards(
    project_id: str,
    req: ReorderRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _get_project(project_id, user, db)
    for idx, sid in enumerate(req.ordered_ids):
        result = await db.execute(
            select(Storyboard).where(Storyboard.id == UUID(sid), Storyboard.project_id == UUID(project_id))
        )
        sb = result.scalar_one_or_none()
        if sb:
            sb.sort_order = idx
            sb.shot_number = idx + 1
    await db.commit()
    return {"message": "已排序"}


# --- AI 智能分镜 ---

class GenerateStoryboardRequest(BaseModel):
    episode_id: str
    model: str | None = None


@router.post("/generate", response_model=list[StoryboardResponse])
async def generate_storyboard_from_episode(
    project_id: str,
    req: GenerateStoryboardRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    project = await _get_project(project_id, user, db)

    # 获取剧本
    ep_result = await db.execute(
        select(Episode).where(Episode.id == UUID(req.episode_id), Episode.project_id == UUID(project_id))
    )
    episode = ep_result.scalar_one_or_none()
    if not episode or not episode.content:
        raise HTTPException(status_code=400, detail="剧本为空，请先生成或编辑剧本")

    visual_style = await resolve_visual_style_text(project.visual_style, user.id, db)
    subjects, _, _, _, _, _, _ = await _load_storyboard_subject_context(db, project_id=project_id)
    created = await _generate_storyboards_for_episode(
        project_id=project_id,
        episode=episode,
        model=req.model,
        subjects=subjects,
        user=user,
        db=db,
        visual_style=visual_style,
        replace_existing=False,
    )

    await db.commit()
    for sb in created:
        await db.refresh(sb)

    return [_to_response(sb) for sb in created]


class EpisodeStoryboardGenerationResult(BaseModel):
    episode_id: str
    episode_number: int
    title: str
    storyboard_count: int


class GenerateStoryboardsFromFinalScriptRequest(BaseModel):
    model: str | None = None


class GenerateStoryboardsFromFinalScriptResponse(BaseModel):
    script_status: str
    episode_count: int
    total_storyboard_count: int
    first_episode_id: str | None = None
    items: list[EpisodeStoryboardGenerationResult]


@router.post("/generate-from-final-script", response_model=GenerateStoryboardsFromFinalScriptResponse)
async def generate_storyboards_from_final_script(
    project_id: str,
    req: GenerateStoryboardsFromFinalScriptRequest | None = Body(default=None),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    req = req or GenerateStoryboardsFromFinalScriptRequest()
    project = await _get_project(project_id, user, db)
    project_script = await get_or_create_project_script(project_id, db)

    episodes_result = await db.execute(
        select(Episode)
        .where(Episode.project_id == UUID(project_id))
        .order_by(Episode.episode_number, Episode.created_at)
    )
    episodes = episodes_result.scalars().all()

    if not episodes:
        script_content = (project_script.content or project_script.parsed_content or "").strip()
        if not script_content:
            raise HTTPException(status_code=400, detail="主剧本为空，请先完成剧本定稿")

        await finalize_project_script(
            project=project,
            project_script=project_script,
            episode_count=None,
            model=req.model,
            db=db,
        )
        episodes_result = await db.execute(
            select(Episode)
            .where(Episode.project_id == UUID(project_id))
            .order_by(Episode.episode_number, Episode.created_at)
        )
        episodes = episodes_result.scalars().all()

    if not episodes:
        raise HTTPException(status_code=400, detail="未找到可用于生成分镜的正式分集")

    visual_style = await resolve_visual_style_text(project.visual_style, user.id, db)
    subjects, _, _, _, _, _, _ = await _load_storyboard_subject_context(db, project_id=project_id)

    generated_items: list[EpisodeStoryboardGenerationResult] = []
    total_storyboard_count = 0

    for episode in episodes:
        created = await _generate_storyboards_for_episode(
            project_id=project_id,
            episode=episode,
            model=req.model,
            subjects=subjects,
            user=user,
            db=db,
            visual_style=visual_style,
            replace_existing=True,
        )
        generated_items.append(
            EpisodeStoryboardGenerationResult(
                episode_id=str(episode.id),
                episode_number=episode.episode_number,
                title=episode.title,
                storyboard_count=len(created),
            )
        )
        total_storyboard_count += len(created)

    await db.commit()

    if total_storyboard_count == 0:
        raise HTTPException(status_code=502, detail="AI 未生成有效分镜，请检查正式分集内容或稍后重试")

    return GenerateStoryboardsFromFinalScriptResponse(
        script_status=project_script.status,
        episode_count=len(generated_items),
        total_storyboard_count=total_storyboard_count,
        first_episode_id=generated_items[0].episode_id if generated_items else None,
        items=generated_items,
    )


# --- 单镜头图片生成 ---

class GenerateImageRequest(BaseModel):
    prompt: str | None = None
    model: str = "dall-e-3"
    size: str = "1024x1024"
    aspect_ratio: str | None = None
    aspectRatio: str | None = None
    resolution: str | None = None
    reference_images: list[str] | None = None
    referenceImages: list[str] | None = None
    count: int | None = None
    image_count: int | None = None
    imageCount: int | None = None

    def resolved_count(self) -> int:
        return self.image_count or self.imageCount or self.count or 1


@router.post("/{storyboard_id}/generate-image", response_model=StoryboardResponse)
async def generate_storyboard_image(
    project_id: str,
    storyboard_id: str,
    req: GenerateImageRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    project = await _get_project(project_id, user, db)
    result = await db.execute(
        select(Storyboard).where(Storyboard.id == UUID(storyboard_id), Storyboard.project_id == UUID(project_id))
    )
    sb = result.scalar_one_or_none()
    if not sb:
        raise HTTPException(status_code=404, detail="分镜不存在")

    prompt = req.prompt or sb.image_prompt
    if not prompt:
        raise HTTPException(status_code=400, detail="请提供生成提示词或先填写画面描述")

    enhanced_prompt = await append_visual_styles(prompt, [project.visual_style], user.id, db)
    requested_model = req.model or await _get_default_image_model(user.id, db)
    model = await resolve_user_model(
        db=db,
        user_id=user.id,
        category="image",
        requested_model=requested_model,
        fallback_model=requested_model,
    )
    provider_runtime = await get_user_model_provider_runtime(
        user.id,
        db,
        category="image",
        requested_model=model,
    )
    if not provider_runtime:
        raise HTTPException(status_code=400, detail="未配置图片模型对应服务商，请先在设置中配置")
    api_key, base_url, _, model, _, _ = provider_runtime
    request_reference_images = _resolve_reference_images(req.model_dump())
    reference_images = request_reference_images or list(sb.reference_image_urls or [])
    validated = validate_image_request(
        model=model,
        size=req.size,
        aspect_ratio=req.aspect_ratio or req.aspectRatio,
        resolution=req.resolution,
        count=req.resolved_count(),
        reference_images=reference_images,
    )
    reference_images = validated["reference_images"]

    try:
        urls = await image_gen_service.generate(
            prompt=enhanced_prompt,
            api_key=api_key,
            base_url=base_url,
            model=model,
            size=validated["size"],
            aspect_ratio=validated["aspect_ratio"],
            resolution=validated["resolution"],
            reference_images=reference_images,
            n=validated["count"],
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"图片生成失败: {str(e)}")

    if not urls:
        raise HTTPException(status_code=502, detail="图片生成未返回结果")

    persisted_urls = await persist_many_if_external(
        urls,
        f"storyboards/{project_id}",
        fallback_extension=".png",
    )
    if not persisted_urls:
        raise HTTPException(status_code=502, detail="图片生成未返回可保存结果")

    sb.image_url = persisted_urls[0]
    if request_reference_images:
        sb.reference_image_urls = reference_images or None
    stored_gen_params = _get_storyboard_gen_params(sb)
    generated_images: list[dict] = []
    for index, persisted_url in enumerate(persisted_urls, start=1):
        asset = Asset(
            user_id=user.id,
            project_id=UUID(project_id),
            name=f"分镜 #{sb.shot_number}" if len(persisted_urls) == 1 else f"分镜 #{sb.shot_number} {index}",
            asset_type="image",
            category="storyboard",
            file_url=persisted_url,
            prompt=enhanced_prompt,
            model=model,
            size=validated["size"],
            reference_image_urls=reference_images or None,
            metadata_json={
                "source": "storyboard_generate_image",
                "storyboard_id": str(sb.id),
                "index": index,
                "count": len(persisted_urls),
                "ratio": validated["aspect_ratio"],
                "resolution": validated["resolution"],
            },
        )
        db.add(asset)
        await db.flush()
        generated_images.append(
            {
                "index": index,
                "url": persisted_url,
                "asset_id": str(asset.id),
            }
        )
    sb.gen_params = {
        **stored_gen_params,
        "generated_images": generated_images,
        "last_image_asset_id": generated_images[0]["asset_id"],
        "last_image_count": len(generated_images),
        "last_image_model": model,
        "last_image_ratio": validated["aspect_ratio"],
        "last_image_resolution": validated["resolution"],
    }

    await db.commit()
    await db.refresh(sb)
    return _to_response(sb)


@router.post("/{storyboard_id}/upload-image")
async def upload_storyboard_image(
    project_id: str,
    storyboard_id: str,
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _get_project(project_id, user, db)
    result = await db.execute(
        select(Storyboard).where(Storyboard.id == UUID(storyboard_id), Storyboard.project_id == UUID(project_id))
    )
    sb = result.scalar_one_or_none()
    if not sb:
        raise HTTPException(status_code=404, detail="分镜不存在")

    if file.size and file.size > MAX_STORYBOARD_IMAGE_SIZE:
        raise HTTPException(status_code=413, detail="图片大小不能超过 20MB")

    if file.content_type not in STORYBOARD_IMAGE_ALLOWED_CONTENT_TYPES:
        raise HTTPException(status_code=422, detail="仅支持 JPG、PNG、WEBP 格式")

    import uuid as uuid_lib

    upload_dir = resolve_upload_dir(f"storyboards/{project_id}")

    ext = file.filename.split(".")[-1] if file.filename else "png"
    filename = f"{uuid_lib.uuid4()}.{ext}"
    file_path = upload_dir / filename

    with open(file_path, "wb") as f:
        content = await file.read()
        f.write(content)

    file_url = build_upload_url(f"storyboards/{project_id}", filename)

    sb.image_url = file_url

    asset = Asset(
        user_id=user.id,
        project_id=UUID(project_id),
        name=f"分镜图 #{sb.shot_number}",
        asset_type="image",
        category="storyboard",
        file_url=file_url,
    )
    db.add(asset)

    await db.commit()
    await db.refresh(sb)
    return _to_response(sb)


@router.post("/{storyboard_id}/upload-video", response_model=StoryboardResponse)
async def upload_storyboard_video(
    project_id: str,
    storyboard_id: str,
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _get_project(project_id, user, db)
    result = await db.execute(
        select(Storyboard).where(Storyboard.id == UUID(storyboard_id), Storyboard.project_id == UUID(project_id))
    )
    sb = result.scalar_one_or_none()
    if not sb:
        raise HTTPException(status_code=404, detail="分镜不存在")

    try:
        file_url = await persist_uploaded_file(
            file,
            f"storyboards/{project_id}/videos",
            allowed_extensions=STORYBOARD_VIDEO_ALLOWED_EXTENSIONS,
            allowed_content_types=STORYBOARD_VIDEO_ALLOWED_CONTENT_TYPES,
            max_size=MAX_STORYBOARD_VIDEO_SIZE,
            fallback_extension=".mp4",
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    video_thumbnail_url = (
        (sb.gen_params or {}).get("video_thumbnail_url")
        or sb.image_url
    )
    sb.video_url = file_url
    sb.gen_params = {
        **(sb.gen_params or {}),
        "video_thumbnail_url": video_thumbnail_url,
    }

    original_filename = file.filename or f"分镜视频-{sb.shot_number}.mp4"
    asset = Asset(
        user_id=user.id,
        project_id=UUID(project_id),
        name=Path(original_filename).stem or f"分镜视频 #{sb.shot_number}",
        asset_type="video",
        category="storyboard",
        file_url=file_url,
        thumbnail_url=video_thumbnail_url,
        metadata_json={
            "storyboard_id": str(sb.id),
            "shot_number": sb.shot_number,
            "thumbnail_url": video_thumbnail_url,
            "source": "storyboard_video_upload",
            "original_filename": original_filename,
        },
    )
    db.add(asset)

    await db.commit()
    await db.refresh(sb)
    return _to_response(sb, video_asset=asset)
