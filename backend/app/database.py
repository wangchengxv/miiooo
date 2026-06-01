from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine, async_sessionmaker
from sqlalchemy.orm import DeclarativeBase

from app.config import settings

engine = create_async_engine(settings.DATABASE_URL, echo=False)
async_session = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


async def get_db():
    async with async_session() as session:
        yield session


async def ensure_runtime_schema_compatibility() -> None:
    """Patch known schema drift in local dev databases before requests hit the app."""
    async with engine.begin() as conn:
        result = await conn.execute(
            text(
                """
                SELECT table_name, column_name
                FROM information_schema.columns
                WHERE table_schema = 'public'
                  AND table_name IN ('project_script_histories', 'api_providers')
                """
            )
        )
        table_columns: dict[str, set[str]] = {}
        for table_name, column_name in result:
            table_columns.setdefault(table_name, set()).add(column_name)

        history_columns = table_columns.get("project_script_histories", set())
        if "snapshot_type" not in history_columns and history_columns:
            await conn.execute(
                text(
                    """
                    ALTER TABLE project_script_histories
                    ADD COLUMN snapshot_type VARCHAR(30) NOT NULL DEFAULT 'script_content'
                    """
                )
            )

        if "snapshot_payload" not in history_columns and history_columns:
            await conn.execute(
                text(
                    """
                    ALTER TABLE project_script_histories
                    ADD COLUMN snapshot_payload JSON NULL
                    """
                )
            )

        provider_columns = table_columns.get("api_providers", set())
        if "default_image_watermark" not in provider_columns and provider_columns:
            await conn.execute(
                text(
                    """
                    ALTER TABLE api_providers
                    ADD COLUMN default_image_watermark BOOLEAN NOT NULL DEFAULT FALSE
                    """
                )
            )
            await conn.execute(
                text(
                    """
                    ALTER TABLE api_providers
                    ALTER COLUMN default_image_watermark DROP DEFAULT
                    """
                )
            )

        if "default_video_watermark" not in provider_columns and provider_columns:
            await conn.execute(
                text(
                    """
                    ALTER TABLE api_providers
                    ADD COLUMN default_video_watermark BOOLEAN NOT NULL DEFAULT FALSE
                    """
                )
            )
            await conn.execute(
                text(
                    """
                    ALTER TABLE api_providers
                    ALTER COLUMN default_video_watermark DROP DEFAULT
                    """
                )
            )
