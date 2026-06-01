from uuid import UUID
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, and_
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.models.provider import ApiProvider
from app.schemas.provider import (
    CreateProviderRequest, UpdateProviderRequest, ProviderResponse,
    OneClickSetupRequest, OneClickSetupResponse, OneClickCleanupResponse, PresetModelInfo,
    VolcengineSetupRequest,
)
from app.services.aiping_presets import (
    AIPING_BASE_URL,
    AIPING_PRESET_MODELS,
    AIPING_PROVIDER_NAME,
    sync_aiping_preset_models,
)
from app.services.onelink_presets import (
    ONECLICK_BASE_URL,
    ONECLICK_PRESET_MODELS,
    ONECLICK_PROVIDER_NAME,
    cleanup_onelink_legacy_models,
    sync_onelink_preset_models,
)
from app.services.vidu_presets import (
    VIDU_BASE_URL,
    VIDU_PRESET_MODELS,
    VIDU_PROVIDER_NAME,
    sync_vidu_preset_models,
)
from app.services.volcengine_presets import (
    VOLCENGINE_ARK_BASE_URL,
    VOLCENGINE_CREDENTIAL_MODE,
    VOLCENGINE_PRESET_MODELS,
    VOLCENGINE_PROVIDER_NAME,
    VOLCENGINE_VOICE_BASE_URL,
    sync_volcengine_preset_models,
)
from app.utils.encryption import encrypt_api_key, decrypt_api_key, mask_api_key
from app.utils.onelink_base_url import normalize_onelink_base_url
from app.utils.connection_tester import test_provider_connection
from app.utils.url_security import validate_outbound_url

router = APIRouter()


def _normalize_provider_base_url_value(
    provider_type: str,
    base_url: str | None,
    *,
    secondary: bool = False,
) -> str | None:
    normalized_provider_type = (provider_type or "").strip().lower()
    raw_base_url = (base_url or "").strip()
    if normalized_provider_type == "onelink":
        normalized = normalize_onelink_base_url(raw_base_url)
        return validate_outbound_url(normalized, label="服务商 Base URL") if normalized else None
    if normalized_provider_type == "aiping":
        return validate_outbound_url(raw_base_url or AIPING_BASE_URL, label="服务商 Base URL")
    if normalized_provider_type == "vidu":
        return validate_outbound_url(raw_base_url or VIDU_BASE_URL, label="服务商 Base URL")
    if normalized_provider_type == "volcengine":
        default_base_url = VOLCENGINE_VOICE_BASE_URL if secondary else VOLCENGINE_ARK_BASE_URL
        label = "Volcengine Voice Base URL" if secondary else "Volcengine Ark Base URL"
        return validate_outbound_url(raw_base_url or default_base_url, label=label)
    return validate_outbound_url(raw_base_url, label="服务商 Base URL") if raw_base_url else None


def _to_response(p: ApiProvider) -> ProviderResponse:
    masked = mask_api_key(decrypt_api_key(p.api_key_encrypted))
    secondary_masked = None
    if p.secondary_api_key_encrypted:
        secondary_masked = mask_api_key(decrypt_api_key(p.secondary_api_key_encrypted))
    base_url = _normalize_provider_base_url_value(p.provider_type, p.base_url)
    secondary_base_url = _normalize_provider_base_url_value(
        p.provider_type,
        p.secondary_base_url,
        secondary=True,
    ) if p.secondary_base_url or p.provider_type == "volcengine" else p.secondary_base_url
    return ProviderResponse(
        id=str(p.id),
        name=p.name,
        provider_type=p.provider_type,
        base_url=base_url,
        api_key_masked=masked,
        secondary_base_url=secondary_base_url,
        secondary_api_key_masked=secondary_masked,
        credential_mode=p.credential_mode,
        is_enabled=p.is_enabled,
        default_image_watermark=bool(p.default_image_watermark),
        default_video_watermark=bool(p.default_video_watermark),
        is_connected=p.is_connected,
        last_tested_at=p.last_tested_at.isoformat() if p.last_tested_at else None,
        created_at=p.created_at.isoformat(),
    )


def _resolve_provider_base_url(provider: ApiProvider) -> str:
    return _normalize_provider_base_url_value(provider.provider_type, provider.base_url) or ""


def _resolve_provider_secondary_base_url(provider: ApiProvider) -> str | None:
    normalized_provider_type = (provider.provider_type or "").strip().lower()
    if normalized_provider_type != "volcengine" and not provider.secondary_base_url:
        return None
    return _normalize_provider_base_url_value(
        provider.provider_type,
        provider.secondary_base_url,
        secondary=True,
    )


@router.get("", response_model=list[ProviderResponse])
async def list_providers(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(ApiProvider).where(ApiProvider.user_id == user.id))
    return [_to_response(p) for p in result.scalars().all()]


@router.post("", response_model=ProviderResponse)
async def create_provider(req: CreateProviderRequest, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    safe_base_url = _normalize_provider_base_url_value(req.provider_type, req.base_url)
    secondary_base_url = _normalize_provider_base_url_value(
        req.provider_type,
        req.secondary_base_url,
        secondary=True,
    ) if req.secondary_base_url else None
    provider = ApiProvider(
        user_id=user.id,
        name=req.name,
        provider_type=req.provider_type,
        base_url=safe_base_url,
        api_key_encrypted=encrypt_api_key(req.api_key),
        secondary_base_url=secondary_base_url,
        secondary_api_key_encrypted=encrypt_api_key(req.secondary_api_key) if req.secondary_api_key else None,
        credential_mode=req.credential_mode,
        default_image_watermark=False,
        default_video_watermark=False,
    )
    db.add(provider)
    await db.commit()
    await db.refresh(provider)
    return _to_response(provider)


@router.patch("/{provider_id}", response_model=ProviderResponse)
async def update_provider(provider_id: str, req: UpdateProviderRequest, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(ApiProvider).where(ApiProvider.id == UUID(provider_id), ApiProvider.user_id == user.id))
    provider = result.scalar_one_or_none()
    if not provider:
        raise HTTPException(status_code=404, detail="服务商不存在")

    if req.name is not None:
        provider.name = req.name
    if req.base_url is not None:
        provider.base_url = _normalize_provider_base_url_value(
            provider.provider_type,
            req.base_url,
        )
    if req.api_key is not None:
        provider.api_key_encrypted = encrypt_api_key(req.api_key)
    if req.secondary_base_url is not None:
        provider.secondary_base_url = _normalize_provider_base_url_value(
            provider.provider_type,
            req.secondary_base_url,
            secondary=True,
        )
    if req.secondary_api_key is not None:
        provider.secondary_api_key_encrypted = encrypt_api_key(req.secondary_api_key)
    if req.credential_mode is not None:
        provider.credential_mode = req.credential_mode
    if req.is_enabled is not None:
        provider.is_enabled = req.is_enabled
    if req.default_image_watermark is not None:
        provider.default_image_watermark = req.default_image_watermark
    if req.default_video_watermark is not None:
        provider.default_video_watermark = req.default_video_watermark

    await db.commit()
    await db.refresh(provider)
    return _to_response(provider)


@router.delete("/{provider_id}")
async def delete_provider(provider_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(ApiProvider).where(ApiProvider.id == UUID(provider_id), ApiProvider.user_id == user.id))
    provider = result.scalar_one_or_none()
    if not provider:
        raise HTTPException(status_code=404, detail="服务商不存在")

    await db.delete(provider)
    await db.commit()
    return {"message": "已删除"}


@router.post("/{provider_id}/test")
async def test_connection(provider_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(ApiProvider).where(ApiProvider.id == UUID(provider_id), ApiProvider.user_id == user.id))
    provider = result.scalar_one_or_none()
    if not provider:
        raise HTTPException(status_code=404, detail="服务商不存在")

    base_url = _resolve_provider_base_url(provider)
    if provider.base_url != base_url:
        provider.base_url = base_url
    secondary_base_url = _resolve_provider_secondary_base_url(provider)
    if secondary_base_url and provider.secondary_base_url != secondary_base_url:
        provider.secondary_base_url = secondary_base_url
    success, message = await test_provider_connection(
        base_url,
        provider.api_key_encrypted,
        provider_type=provider.provider_type,
        secondary_base_url=secondary_base_url,
        secondary_api_key_encrypted=provider.secondary_api_key_encrypted,
    )

    provider.is_connected = success
    provider.last_tested_at = datetime.utcnow()
    await db.commit()

    return {"success": success, "message": message}


@router.post("/aiping-setup", response_model=OneClickSetupResponse)
async def aiping_setup(req: OneClickSetupRequest, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    encrypted_key = encrypt_api_key(req.api_key)

    result = await db.execute(
        select(ApiProvider).where(
            and_(ApiProvider.user_id == user.id, ApiProvider.name == AIPING_PROVIDER_NAME)
        )
    )
    provider = result.scalar_one_or_none()

    if provider:
        provider.api_key_encrypted = encrypted_key
        provider.base_url = AIPING_BASE_URL
        provider.is_enabled = True
    else:
        provider = ApiProvider(
            user_id=user.id,
            name=AIPING_PROVIDER_NAME,
            provider_type="aiping",
            base_url=AIPING_BASE_URL,
            api_key_encrypted=encrypted_key,
            default_image_watermark=False,
            default_video_watermark=False,
        )
        db.add(provider)

    await db.flush()
    await sync_aiping_preset_models(db, user.id, provider)

    created_models: list[PresetModelInfo] = [
        PresetModelInfo(
            name=preset["name"],
            model_id=preset["model_id"],
            category=preset["category"],
            description=preset["description"],
        )
        for preset in AIPING_PRESET_MODELS
    ]

    success, message = await test_provider_connection(
        AIPING_BASE_URL,
        encrypted_key,
        provider_type="aiping",
    )
    provider.is_connected = success
    provider.last_tested_at = datetime.utcnow()

    await db.commit()
    await db.refresh(provider)

    return OneClickSetupResponse(
        provider=_to_response(provider),
        models=created_models,
        test_success=success,
        test_message=message,
    )


@router.post("/oneclick-setup", response_model=OneClickSetupResponse)
async def oneclick_setup(req: OneClickSetupRequest, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    encrypted_key = encrypt_api_key(req.api_key)

    result = await db.execute(
        select(ApiProvider).where(
            and_(ApiProvider.user_id == user.id, ApiProvider.name == ONECLICK_PROVIDER_NAME)
        )
    )
    provider = result.scalar_one_or_none()

    if provider:
        provider.api_key_encrypted = encrypted_key
        provider.base_url = ONECLICK_BASE_URL
        provider.is_enabled = True
    else:
        provider = ApiProvider(
            user_id=user.id,
            name=ONECLICK_PROVIDER_NAME,
            provider_type="onelink",
            base_url=ONECLICK_BASE_URL,
            api_key_encrypted=encrypted_key,
            default_image_watermark=False,
            default_video_watermark=False,
        )
        db.add(provider)

    await db.flush()

    await sync_onelink_preset_models(db, user.id, provider)
    await cleanup_onelink_legacy_models(db, user.id, provider)
    await sync_onelink_preset_models(db, user.id, provider)

    created_models: list[PresetModelInfo] = [
        PresetModelInfo(
            name=preset["name"],
            model_id=preset["model_id"],
            category=preset["category"],
            description=preset["description"],
        )
        for preset in ONECLICK_PRESET_MODELS
    ]

    success, message = await test_provider_connection(
        ONECLICK_BASE_URL,
        encrypted_key,
        provider_type="onelink",
    )
    provider.is_connected = success
    provider.last_tested_at = datetime.utcnow()

    await db.commit()
    await db.refresh(provider)

    return OneClickSetupResponse(
        provider=_to_response(provider),
        models=created_models,
        test_success=success,
        test_message=message,
    )


@router.post("/volcengine-setup", response_model=OneClickSetupResponse)
async def volcengine_setup(
    req: VolcengineSetupRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    encrypted_ark_key = encrypt_api_key(req.ark_api_key)
    encrypted_voice_key = encrypt_api_key(req.voice_api_key)
    ark_base_url = _normalize_provider_base_url_value("volcengine", req.ark_base_url)
    voice_base_url = _normalize_provider_base_url_value(
        "volcengine",
        req.voice_base_url,
        secondary=True,
    )

    result = await db.execute(
        select(ApiProvider).where(
            and_(ApiProvider.user_id == user.id, ApiProvider.name == VOLCENGINE_PROVIDER_NAME)
        )
    )
    provider = result.scalar_one_or_none()

    if provider:
        provider.api_key_encrypted = encrypted_ark_key
        provider.base_url = ark_base_url
        provider.secondary_api_key_encrypted = encrypted_voice_key
        provider.secondary_base_url = voice_base_url
        provider.credential_mode = VOLCENGINE_CREDENTIAL_MODE
        provider.is_enabled = True
    else:
        provider = ApiProvider(
            user_id=user.id,
            name=VOLCENGINE_PROVIDER_NAME,
            provider_type="volcengine",
            base_url=ark_base_url,
            api_key_encrypted=encrypted_ark_key,
            secondary_base_url=voice_base_url,
            secondary_api_key_encrypted=encrypted_voice_key,
            credential_mode=VOLCENGINE_CREDENTIAL_MODE,
            default_image_watermark=False,
            default_video_watermark=False,
        )
        db.add(provider)

    await db.flush()
    await sync_volcengine_preset_models(db, user.id, provider)

    created_models: list[PresetModelInfo] = [
        PresetModelInfo(
            name=preset["name"],
            model_id=preset["model_id"],
            category=preset["category"],
            description=preset["description"],
        )
        for preset in VOLCENGINE_PRESET_MODELS
    ]

    success, message = await test_provider_connection(
        ark_base_url,
        encrypted_ark_key,
        provider_type="volcengine",
        secondary_base_url=voice_base_url,
        secondary_api_key_encrypted=encrypted_voice_key,
    )
    provider.is_connected = success
    provider.last_tested_at = datetime.utcnow()

    await db.commit()
    await db.refresh(provider)

    return OneClickSetupResponse(
        provider=_to_response(provider),
        models=created_models,
        test_success=success,
        test_message=message,
    )


@router.post("/vidu-setup", response_model=OneClickSetupResponse)
async def vidu_setup(req: OneClickSetupRequest, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    encrypted_key = encrypt_api_key(req.api_key)

    result = await db.execute(
        select(ApiProvider).where(
            and_(ApiProvider.user_id == user.id, ApiProvider.name == VIDU_PROVIDER_NAME)
        )
    )
    provider = result.scalar_one_or_none()

    if provider:
        provider.api_key_encrypted = encrypted_key
        provider.base_url = VIDU_BASE_URL
        provider.is_enabled = True
    else:
        provider = ApiProvider(
            user_id=user.id,
            name=VIDU_PROVIDER_NAME,
            provider_type="vidu",
            base_url=VIDU_BASE_URL,
            api_key_encrypted=encrypted_key,
            default_image_watermark=False,
            default_video_watermark=False,
        )
        db.add(provider)

    await db.flush()
    await sync_vidu_preset_models(db, user.id, provider)

    created_models: list[PresetModelInfo] = [
        PresetModelInfo(
            name=preset["name"],
            model_id=preset["model_id"],
            category=preset["category"],
            description=preset["description"],
        )
        for preset in VIDU_PRESET_MODELS
    ]

    success, message = await test_provider_connection(
        VIDU_BASE_URL,
        encrypted_key,
        provider_type="vidu",
    )
    provider.is_connected = success
    provider.last_tested_at = datetime.utcnow()

    await db.commit()
    await db.refresh(provider)

    return OneClickSetupResponse(
        provider=_to_response(provider),
        models=created_models,
        test_success=success,
        test_message=message,
    )


@router.post("/oneclick-cleanup", response_model=OneClickCleanupResponse)
async def oneclick_cleanup(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(ApiProvider).where(
            and_(ApiProvider.user_id == user.id, ApiProvider.name == ONECLICK_PROVIDER_NAME)
        )
    )
    provider = result.scalar_one_or_none()
    if not provider:
        raise HTTPException(status_code=404, detail="请先完成 OneLinkAI 一键配置")

    await sync_onelink_preset_models(db, user.id, provider)
    cleanup_result = await cleanup_onelink_legacy_models(db, user.id, provider)
    await sync_onelink_preset_models(db, user.id, provider)
    await db.commit()

    removed_count = cleanup_result["removed_count"]
    return OneClickCleanupResponse(
        removed_count=removed_count,
        removed_legacy_count=cleanup_result["removed_legacy_count"],
        removed_duplicate_count=cleanup_result["removed_duplicate_count"],
        remaining_preset_count=len(ONECLICK_PRESET_MODELS),
        message=(
            "未发现需要清理的旧模型"
            if removed_count == 0
            else f"已清理 {removed_count} 个 OneLinkAI 历史旧模型"
        ),
    )
