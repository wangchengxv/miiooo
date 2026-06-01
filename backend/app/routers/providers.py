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
from app.utils.encryption import encrypt_api_key, decrypt_api_key, mask_api_key
from app.utils.onelink_base_url import normalize_onelink_base_url
from app.utils.connection_tester import test_provider_connection
from app.utils.url_security import validate_outbound_url

router = APIRouter()


def _to_response(p: ApiProvider) -> ProviderResponse:
    masked = mask_api_key(decrypt_api_key(p.api_key_encrypted))
    base_url = (
        normalize_onelink_base_url(p.base_url)
        if p.provider_type == "onelink"
        else p.base_url
    )
    return ProviderResponse(
        id=str(p.id),
        name=p.name,
        provider_type=p.provider_type,
        base_url=base_url,
        api_key_masked=masked,
        is_enabled=p.is_enabled,
        default_image_watermark=bool(p.default_image_watermark),
        default_video_watermark=bool(p.default_video_watermark),
        is_connected=p.is_connected,
        last_tested_at=p.last_tested_at.isoformat() if p.last_tested_at else None,
        created_at=p.created_at.isoformat(),
    )


@router.get("", response_model=list[ProviderResponse])
async def list_providers(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(ApiProvider).where(ApiProvider.user_id == user.id))
    return [_to_response(p) for p in result.scalars().all()]


@router.post("", response_model=ProviderResponse)
async def create_provider(req: CreateProviderRequest, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    normalized_base_url = normalize_onelink_base_url(req.base_url)
    safe_base_url = validate_outbound_url(normalized_base_url, label="服务商 Base URL") if normalized_base_url else None
    provider = ApiProvider(
        user_id=user.id,
        name=req.name,
        provider_type=req.provider_type,
        base_url=safe_base_url,
        api_key_encrypted=encrypt_api_key(req.api_key),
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
        provider.base_url = validate_outbound_url(
            normalize_onelink_base_url(req.base_url),
            label="服务商 Base URL",
        )
    if req.api_key is not None:
        provider.api_key_encrypted = encrypt_api_key(req.api_key)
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

    base_url = (
        normalize_onelink_base_url(provider.base_url) or ONECLICK_BASE_URL
        if provider.provider_type == "onelink"
        else (provider.base_url or AIPING_BASE_URL)
    )
    if provider.base_url != base_url:
        provider.base_url = base_url
    success, message = await test_provider_connection(
        base_url,
        provider.api_key_encrypted,
        provider_type=provider.provider_type,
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
