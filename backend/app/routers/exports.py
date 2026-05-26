from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.models.asset import Asset
from app.services.asset_recycle import apply_asset_visibility

router = APIRouter()


class ExportRequest(BaseModel):
    asset_ids: list[str] = []
    project_id: str | None = None
    category: str | None = None
    only_primary: bool = False


class ExportResponse(BaseModel):
    files: list[dict]
    total_count: int


@router.post("/prepare", response_model=ExportResponse)
async def prepare_export(
    req: ExportRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """准备导出：返回文件列表供前端逐个下载"""
    query = apply_asset_visibility(select(Asset).where(Asset.user_id == user.id))

    if req.asset_ids:
        query = query.where(Asset.id.in_([UUID(aid) for aid in req.asset_ids]))
    else:
        if req.project_id:
            query = query.where(Asset.project_id == UUID(req.project_id))
        if req.category:
            query = query.where(Asset.category == req.category)
        if req.only_primary:
            query = query.where(Asset.is_primary == True)

    result = await db.execute(query.order_by(Asset.created_at.desc()))
    assets = result.scalars().all()

    files = [
        {
            "id": str(a.id),
            "name": a.name,
            "url": a.file_url,
            "type": a.asset_type,
            "category": a.category,
        }
        for a in assets
    ]

    return ExportResponse(files=files, total_count=len(files))
