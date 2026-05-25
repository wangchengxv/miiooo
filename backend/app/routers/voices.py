from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.models.voice import Voice
from app.models.voice_favorite import VoiceFavorite
from app.utils.security import decode_token

router = APIRouter()

optional_security = HTTPBearer(auto_error=False)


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

    return [
        VoiceResponse(
            id=str(v.id),
            voice_id=v.voice_id,
            name=v.name,
            gender=v.gender,
            age_group=v.age_group,
            language=v.language,
            style=v.style,
            emotions=v.emotions,
            preview_url=v.preview_url,
            provider=v.provider,
            is_custom=v.is_custom,
            is_favorite=v.id in favorite_voice_ids,
        )
        for v in voices
    ]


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
