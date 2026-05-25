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
                SELECT column_name
                FROM information_schema.columns
                WHERE table_schema = 'public'
                  AND table_name = 'project_script_histories'
                """
            )
        )
        columns = {row[0] for row in result}
        if not columns:
            return

        if "snapshot_type" not in columns:
            await conn.execute(
                text(
                    """
                    ALTER TABLE project_script_histories
                    ADD COLUMN snapshot_type VARCHAR(30) NOT NULL DEFAULT 'script_content'
                    """
                )
            )

        if "snapshot_payload" not in columns:
            await conn.execute(
                text(
                    """
                    ALTER TABLE project_script_histories
                    ADD COLUMN snapshot_payload JSON NULL
                    """
                )
            )
