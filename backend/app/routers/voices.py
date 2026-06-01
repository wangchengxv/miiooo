import uuid
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel
from sqlalchemy import delete, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.models.voice import Voice
from app.models.voice_favorite import VoiceFavorite
from app.services.media_storage import delete_managed_upload, persist_uploaded_file
from app.services.minimax_voice_catalog import get_minimax_system_voice_catalog
from app.services.volcengine_voice_catalog import get_volcengine_system_voice_catalog
from app.utils.security import decode_token

router = APIRouter()

optional_security = HTTPBearer(auto_error=False)
AUDIO_ALLOWED_EXTENSIONS = {".mp3", ".wav"}
AUDIO_ALLOWED_CONTENT_TYPES = {"audio/mpeg", "audio/mp3", "audio/wav", "audio/x-wav", "audio/wave"}
MAX_CUSTOM_VOICE_SIZE = 25 * 1024 * 1024
OFFICIAL_LANGUAGE_ALIASES = {
    "zh": {"chinese (mandarin)"},
    "en": {"english"},
    "ja": {"japanese"},
    "jp": {"japanese"},
    "yue": {"cantonese"},
    "ko": {"korean"},
    "multi": {"multilingual", "multi"},
}


async def get_current_user_optional(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(optional_security),
    db: AsyncSession = Depends(get_db),
) -> Optional[User]:
    """Return current user if authenticated, None otherwise."""
    if not credentials:
        return None
    try:
        payload = decode_token(credentials.credentials)
        if not payload or payload.get("type") != "access":
            return None
        user_id = UUID(payload["sub"])
        result = await db.execute(select(User).where(User.id == user_id, User.is_active == True))
        return result.scalar_one_or_none()
    except Exception:
        return None


class VoiceResponse(BaseModel):
    id: str
    voice_id: str
    name: str
    gender: str | None
    age_group: str | None
    language: str | None
    style: str | None
    emotions: str | None
    preview_url: str | None
    provider: str
    is_custom: bool
    is_favorite: bool
    source_label: str | None = None
    supports_favorite: bool = True
    language_boost: str | None = None


class UpdateCustomVoiceRequest(BaseModel):
    name: str | None = None
    gender: str | None = None
    age_group: str | None = None
    language: str | None = None
    style: str | None = None
    emotions: str | None = None


def serialize_voice(voice: Voice, favorite_voice_ids: set[UUID] | None = None) -> VoiceResponse:
    favorite_ids = favorite_voice_ids or set()
    return VoiceResponse(
        id=str(voice.id),
        voice_id=voice.voice_id,
        name=voice.name,
        gender=voice.gender,
        age_group=voice.age_group,
        language=voice.language,
        style=voice.style,
        emotions=voice.emotions,
        preview_url=voice.preview_url,
        provider=voice.provider,
        is_custom=voice.is_custom,
        is_favorite=voice.id in favorite_ids,
        source_label=None,
        supports_favorite=True,
        language_boost=None,
    )


def ensure_custom_voice_owner(voice: Voice, current_user: User) -> None:
    if not voice.is_custom:
        raise HTTPException(status_code=400, detail="该音色不是自定义音色")
    if voice.owner_user_id != current_user.id:
        raise HTTPException(status_code=404, detail="自定义音色不存在")


@router.get("")
async def list_voices(
    tab: str = "all",
    gender: str | None = None,
    age_group: str | None = None,
    language: str | None = None,
    emotion_type: str | None = None,
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional),
):
    query = select(Voice)

    # Tab filtering
    if tab == "favorite":
        if not current_user:
            return []
        fav_subq = select(VoiceFavorite.voice_id).where(VoiceFavorite.user_id == current_user.id)
        query = query.where(Voice.id.in_(fav_subq))
    elif tab == "custom":
        if not current_user:
            return []
        query = query.where(Voice.is_custom == True, Voice.owner_user_id == current_user.id)

    if tab == "favorite":
        query = query.where(or_(Voice.is_custom == False, Voice.owner_user_id == current_user.id))
    elif tab != "custom":
        query = query.where(Voice.is_custom == False)

    # Filters
    if gender:
        query = query.where(Voice.gender == gender)
    if age_group:
        query = query.where(Voice.age_group == age_group)
    if language:
        query = query.where(Voice.language == language)
    if emotion_type == "multi":
        # Voices with multiple emotions (contains comma)
        query = query.where(Voice.emotions.ilike("%,%"))
    elif emotion_type == "single":
        # Voices with single or no emotion (no comma)
        query = query.where(
            (Voice.emotions == None) | (~Voice.emotions.ilike("%,%"))
        )

    query = query.order_by(Voice.name)
    result = await db.execute(query)
    voices = result.scalars().all()

    # Get favorites for current user
    favorite_voice_ids: set[UUID] = set()
    if current_user:
        fav_result = await db.execute(
            select(VoiceFavorite.voice_id).where(VoiceFavorite.user_id == current_user.id)
        )
        favorite_voice_ids = {row[0] for row in fav_result.all()}

    return [serialize_voice(v, favorite_voice_ids) for v in voices]


@router.get("/official", response_model=list[VoiceResponse])
async def list_official_voices(
    language: str | None = None,
    provider: str | None = None,
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional),
):
    del db, current_user
    normalized_provider = (provider or "").strip().lower()
    if normalized_provider == "volcengine":
        voices = await get_volcengine_system_voice_catalog()
    else:
        voices = await get_minimax_system_voice_catalog()
    if language:
        normalized_language = language.strip().lower()
        target_languages = OFFICIAL_LANGUAGE_ALIASES.get(normalized_language, {normalized_language})
        voices = [
            voice for voice in voices
            if str(voice.get("language") or "").strip().lower() in target_languages
        ]
    return voices


@router.post("/custom", response_model=VoiceResponse, status_code=201)
async def create_custom_voice(
    name: str = Form(...),
    file: UploadFile = File(...),
    gender: str | None = Form(None),
    age_group: str | None = Form(None),
    language: str | None = Form(None),
    style: str | None = Form(None),
    emotions: str | None = Form(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    cleaned_name = (name or "").strip()
    if not cleaned_name:
        raise HTTPException(status_code=400, detail="音色名称不能为空")

    try:
        preview_url = await persist_uploaded_file(
            file,
            f"voices/{current_user.id}",
            allowed_extensions=AUDIO_ALLOWED_EXTENSIONS,
            allowed_content_types=AUDIO_ALLOWED_CONTENT_TYPES,
            max_size=MAX_CUSTOM_VOICE_SIZE,
            fallback_extension=".mp3",
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    voice = Voice(
        voice_id=f"custom-{uuid.uuid4().hex}",
        name=cleaned_name[:100],
        gender=(gender or "").strip() or None,
        age_group=(age_group or "").strip() or None,
        language=(language or "").strip() or None,
        style=(style or "").strip() or None,
        emotions=(emotions or "").strip() or None,
        preview_url=preview_url,
        provider="custom-upload",
        is_custom=True,
        owner_user_id=current_user.id,
    )
    db.add(voice)
    await db.commit()
    await db.refresh(voice)
    return serialize_voice(voice)


@router.patch("/{voice_id}", response_model=VoiceResponse)
async def update_custom_voice(
    voice_id: str,
    req: UpdateCustomVoiceRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    voice_result = await db.execute(select(Voice).where(Voice.id == UUID(voice_id)))
    voice = voice_result.scalar_one_or_none()
    if not voice:
        raise HTTPException(status_code=404, detail="音色不存在")
    ensure_custom_voice_owner(voice, current_user)

    updates = {
        "name": req.name,
        "gender": req.gender,
        "age_group": req.age_group,
        "language": req.language,
        "style": req.style,
        "emotions": req.emotions,
    }
    for field, value in updates.items():
        if value is None:
            continue
        cleaned = value.strip()
        setattr(voice, field, cleaned or None)

    if not (voice.name or "").strip():
        raise HTTPException(status_code=400, detail="音色名称不能为空")

    await db.commit()
    await db.refresh(voice)

    fav_result = await db.execute(
        select(VoiceFavorite.voice_id).where(
            VoiceFavorite.user_id == current_user.id,
            VoiceFavorite.voice_id == voice.id,
        )
    )
    favorite_ids = {row[0] for row in fav_result.all()}
    return serialize_voice(voice, favorite_ids)


@router.delete("/{voice_id}")
async def delete_custom_voice(
    voice_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    voice_result = await db.execute(select(Voice).where(Voice.id == UUID(voice_id)))
    voice = voice_result.scalar_one_or_none()
    if not voice:
        raise HTTPException(status_code=404, detail="音色不存在")
    ensure_custom_voice_owner(voice, current_user)

    preview_url = voice.preview_url
    await db.execute(delete(VoiceFavorite).where(VoiceFavorite.voice_id == voice.id))
    await db.delete(voice)
    await db.commit()

    delete_managed_upload(preview_url)
    return {"success": True, "message": "删除成功"}


@router.post("/{voice_id}/favorite")
async def add_voice_favorite(
    voice_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Verify voice exists
    result = await db.execute(select(Voice).where(Voice.id == UUID(voice_id)))
    voice = result.scalar_one_or_none()
    if not voice:
        raise HTTPException(status_code=404, detail="音色不存在")
    if voice.is_custom and voice.owner_user_id != current_user.id:
        raise HTTPException(status_code=404, detail="音色不存在")

    # Check if already favorited
    existing = await db.execute(
        select(VoiceFavorite).where(
            VoiceFavorite.user_id == current_user.id,
            VoiceFavorite.voice_id == UUID(voice_id),
        )
    )
    if existing.scalar_one_or_none():
        return {"success": True, "message": "已收藏"}

    fav = VoiceFavorite(user_id=current_user.id, voice_id=UUID(voice_id))
    db.add(fav)
    await db.commit()
    return {"success": True, "message": "收藏成功"}


@router.delete("/{voice_id}/favorite")
async def remove_voice_favorite(
    voice_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    voice_result = await db.execute(select(Voice).where(Voice.id == UUID(voice_id)))
    voice = voice_result.scalar_one_or_none()
    if voice and voice.is_custom and voice.owner_user_id != current_user.id:
        raise HTTPException(status_code=404, detail="音色不存在")

    result = await db.execute(
        select(VoiceFavorite).where(
            VoiceFavorite.user_id == current_user.id,
            VoiceFavorite.voice_id == UUID(voice_id),
        )
    )
    fav = result.scalar_one_or_none()
    if not fav:
        raise HTTPException(status_code=404, detail="未收藏该音色")

    await db.delete(fav)
    await db.commit()
    return {"success": True, "message": "已取消收藏"}
