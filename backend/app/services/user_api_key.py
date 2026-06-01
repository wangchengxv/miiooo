from uuid import UUID

from sqlalchemy import select, and_
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.model_config import ModelConfig
from app.models.provider import ApiProvider
from app.services.aiping_presets import AIPING_BASE_URL
from app.services.vidu_presets import VIDU_BASE_URL
from app.services.volcengine_presets import VOLCENGINE_ARK_BASE_URL, VOLCENGINE_VOICE_BASE_URL
from app.utils.encryption import decrypt_api_key
from app.utils.onelink_base_url import ONELINK_CANONICAL_BASE_URL, normalize_onelink_base_url

LEGACY_REQUESTED_MODEL_FALLBACKS: dict[str, set[str]] = {
    "voice": {"tts-1"},
}


async def get_user_onelink_provider(user_id: UUID, db: AsyncSession) -> ApiProvider | None:
    result = await db.execute(
        select(ApiProvider).where(
            and_(
                ApiProvider.user_id == user_id,
                ApiProvider.provider_type == "onelink",
                ApiProvider.is_enabled == True,
            )
        )
    )
    return result.scalar_one_or_none()


def _normalize_provider_base_url(provider: ApiProvider) -> str:
    raw_base_url = (provider.base_url or "").strip()
    if provider.provider_type == "onelink":
        return normalize_onelink_base_url(raw_base_url) or ONELINK_CANONICAL_BASE_URL
    if provider.provider_type == "aiping":
        return raw_base_url or AIPING_BASE_URL
    if provider.provider_type == "vidu":
        return raw_base_url or VIDU_BASE_URL
    if provider.provider_type == "volcengine":
        return raw_base_url or VOLCENGINE_ARK_BASE_URL
    return raw_base_url


def _normalize_provider_secondary_base_url(provider: ApiProvider) -> str | None:
    raw_secondary_base_url = (provider.secondary_base_url or "").strip()
    if provider.provider_type == "volcengine":
        return raw_secondary_base_url or VOLCENGINE_VOICE_BASE_URL
    return raw_secondary_base_url or None


def _resolve_provider_runtime_credentials(
    provider: ApiProvider,
    *,
    category: str,
) -> tuple[str, str] | None:
    normalized_category = (category or "").strip().lower()
    normalized_provider_type = (provider.provider_type or "").strip().lower()
    if normalized_provider_type == "volcengine" and normalized_category == "voice":
        encrypted_api_key = provider.secondary_api_key_encrypted
        if not encrypted_api_key:
            return None
        return (
            decrypt_api_key(encrypted_api_key),
            _normalize_provider_secondary_base_url(provider) or VOLCENGINE_VOICE_BASE_URL,
        )
    return (
        decrypt_api_key(provider.api_key_encrypted),
        _normalize_provider_base_url(provider),
    )


async def get_user_api_key(user_id: UUID, db: AsyncSession) -> tuple[str, str] | None:
    provider = await get_user_onelink_provider(user_id, db)
    if not provider:
        return None

    api_key = decrypt_api_key(provider.api_key_encrypted)
    base_url = _normalize_provider_base_url(provider)
    return api_key, base_url


async def get_user_onelink_watermark_defaults(user_id: UUID, db: AsyncSession) -> tuple[bool, bool]:
    provider = await get_user_onelink_provider(user_id, db)
    if not provider:
        return False, False

    return bool(provider.default_image_watermark), bool(provider.default_video_watermark)


async def _get_user_model_provider_row(
    user_id: UUID,
    db: AsyncSession,
    *,
    category: str,
    requested_model: str | None = None,
):
    normalized_model = (requested_model or "").strip() or None
    base_query = (
        select(ModelConfig, ApiProvider)
        .join(ApiProvider, ApiProvider.id == ModelConfig.provider_id)
        .where(
            and_(
                ModelConfig.user_id == user_id,
                ModelConfig.category == category,
                ModelConfig.is_enabled == True,
                ApiProvider.user_id == user_id,
                ApiProvider.is_enabled == True,
            )
        )
        .order_by(ModelConfig.is_default.desc(), ModelConfig.created_at.asc())
    )
    deprecated_models = LEGACY_REQUESTED_MODEL_FALLBACKS.get(category, set())
    if deprecated_models:
        base_query = base_query.where(~ModelConfig.model_id.in_(deprecated_models))

    query = base_query
    if normalized_model:
        query = query.where(ModelConfig.model_id == normalized_model)

    result = await db.execute(query)
    row = result.first()
    if not row and normalized_model in LEGACY_REQUESTED_MODEL_FALLBACKS.get(category, set()):
        fallback_result = await db.execute(base_query)
        row = fallback_result.first()
    return row


async def get_user_model_provider_runtime(
    user_id: UUID,
    db: AsyncSession,
    *,
    category: str,
    requested_model: str | None = None,
) -> tuple[str, str, str, str, bool, bool] | None:
    row = await _get_user_model_provider_row(
        user_id,
        db,
        category=category,
        requested_model=requested_model,
    )
    if not row:
        return None

    model_config, provider = row
    resolved_credentials = _resolve_provider_runtime_credentials(
        provider,
        category=category,
    )
    if not resolved_credentials:
        return None
    api_key, base_url = resolved_credentials
    return (
        api_key,
        base_url,
        provider.provider_type,
        model_config.model_id,
        bool(provider.default_image_watermark),
        bool(provider.default_video_watermark),
    )


async def get_user_model_provider_credentials(
    user_id: UUID,
    db: AsyncSession,
    *,
    category: str,
    requested_model: str | None = None,
) -> tuple[str, str, str, str] | None:
    runtime = await get_user_model_provider_runtime(
        user_id,
        db,
        category=category,
        requested_model=requested_model,
    )
    if not runtime:
        return None
    api_key, base_url, provider_type, model_id, _, _ = runtime
    return api_key, base_url, provider_type, model_id
