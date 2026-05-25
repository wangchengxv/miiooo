from uuid import UUID

from sqlalchemy import select, and_
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.provider import ApiProvider
from app.utils.encryption import decrypt_api_key
from app.utils.onelink_base_url import ONELINK_CANONICAL_BASE_URL, normalize_onelink_base_url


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


async def get_user_api_key(user_id: UUID, db: AsyncSession) -> tuple[str, str] | None:
    provider = await get_user_onelink_provider(user_id, db)
    if not provider:
        return None

    api_key = decrypt_api_key(provider.api_key_encrypted)
    base_url = normalize_onelink_base_url(provider.base_url) or ONELINK_CANONICAL_BASE_URL
    return api_key, base_url
