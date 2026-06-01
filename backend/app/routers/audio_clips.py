from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.models.project import Project
from app.models.audio_clip import AudioClip
from app.models.asset import Asset
from app.schemas.tts import TTSAdvancedOptionsMixin, build_tts_provider_options
from app.services.media_storage import get_media_fallback_extension, persist_if_external
from app.services.tts import tts_service
from app.services.user_api_key import get_user_model_provider_credentials

router = APIRouter()


class AudioClipResponse(BaseModel):
    id: str
    project_id: str | None
    storyboard_id: str | None
    text: str
    voice_id: str
    audio_url: str
    duration: float
    speed: float
    emotion: str | None
    created_at: str


class GenerateAudioRequest(TTSAdvancedOptionsMixin):
    text: str
    voice_id: str = "zh-CN-XiaoxiaoNeural"
    storyboard_id: str | None = None
    speed: float = 1.0
    emotion: str | None = None
    model: str | None = None


@router.get("", response_model=list[AudioClipResponse])
async def list_audio_clips(
    project_id: str,
    storyboard_id: str | None = Query(None),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    query = select(AudioClip).where(AudioClip.project_id == UUID(project_id), AudioClip.user_id == user.id)
    if storyboard_id:
        query = query.where(AudioClip.storyboard_id == UUID(storyboard_id))
    query = query.order_by(AudioClip.created_at.desc())
    result = await db.execute(query)
    return [
        AudioClipResponse(
            id=str(a.id), project_id=str(a.project_id) if a.project_id else None,
            storyboard_id=str(a.storyboard_id) if a.storyboard_id else None,
            text=a.text, voice_id=a.voice_id, audio_url=a.audio_url,
            duration=a.duration, speed=a.speed, emotion=a.emotion,
            created_at=a.created_at.isoformat(),
        )
        for a in result.scalars().all()
    ]


@router.post("", response_model=AudioClipResponse, status_code=201)
async def generate_audio(
    project_id: str,
    req: GenerateAudioRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    # 验证项目
    result = await db.execute(select(Project).where(Project.id == UUID(project_id), Project.user_id == user.id))
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="项目不存在")

    key_data = await get_user_model_provider_credentials(
        user.id,
        db,
        category="voice",
        requested_model=req.model,
    )
    if not key_data:
        detail = "当前没有可用的配音模型，请先在 API 配置中启用一个 voice 模型"
        if req.model:
            detail = f"未找到可用的配音模型 {req.model}，请先在 API 配置中启用"
        raise HTTPException(status_code=400, detail=detail)

    api_key, base_url, provider_type, model_id = key_data

    try:
        tts_result = await tts_service.generate(
            text=req.text,
            api_key=api_key,
            base_url=base_url,
            voice=req.voice_id,
            speed=req.speed,
            model=model_id,
            provider_type=provider_type,
            provider_options=build_tts_provider_options(
                req,
                default_voice_id=req.voice_id,
                default_speed=req.speed,
                default_emotion=req.emotion,
            ),
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"配音生成失败: {str(e)}")

    try:
        audio_url = await persist_if_external(
            tts_result["url"],
            f"audio-clips/{project_id}",
            fallback_extension=get_media_fallback_extension("audio"),
            url_label="配音文件地址",
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"配音文件落盘失败: {str(exc)}") from exc

    if not audio_url:
        raise HTTPException(status_code=502, detail="配音生成失败: 未返回可保存的音频地址")

    clip = AudioClip(
        user_id=user.id,
        project_id=UUID(project_id),
        storyboard_id=UUID(req.storyboard_id) if req.storyboard_id else None,
        text=req.text,
        voice_id=req.voice_id,
        audio_url=audio_url,
        duration=tts_result["duration"],
        speed=req.speed,
        emotion=req.emotion,
    )
    db.add(clip)
    await db.flush()

    # 写入资产库
    asset = Asset(
        user_id=user.id,
        project_id=UUID(project_id),
        name=f"配音 - {req.text[:20]}",
        asset_type="audio",
        category="audio",
        file_url=audio_url,
        prompt=req.text,
        metadata_json={
            "source": "audio_clip",
            "clip_id": str(clip.id),
            "storyboard_id": req.storyboard_id,
            "duration": tts_result["duration"],
            "model": model_id,
            "provider_type": provider_type,
            "voice_id": req.voice_id,
            "speed": req.speed,
            "emotion": req.emotion,
            "tts_metadata": tts_result.get("metadata"),
            "tts_request_options": build_tts_provider_options(
                req,
                default_voice_id=req.voice_id,
                default_speed=req.speed,
                default_emotion=req.emotion,
            ),
        },
    )
    db.add(asset)

    await db.commit()
    await db.refresh(clip)

    return AudioClipResponse(
        id=str(clip.id), project_id=str(clip.project_id) if clip.project_id else None,
        storyboard_id=str(clip.storyboard_id) if clip.storyboard_id else None,
        text=clip.text, voice_id=clip.voice_id, audio_url=clip.audio_url,
        duration=clip.duration, speed=clip.speed, emotion=clip.emotion,
        created_at=clip.created_at.isoformat(),
    )


@router.delete("/{clip_id}")
async def delete_audio_clip(
    project_id: str,
    clip_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(AudioClip).where(AudioClip.id == UUID(clip_id), AudioClip.user_id == user.id)
    )
    clip = result.scalar_one_or_none()
    if not clip:
        raise HTTPException(status_code=404, detail="配音不存在")
    await db.delete(clip)
    await db.commit()
    return {"message": "已删除"}
