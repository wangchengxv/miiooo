from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.models.user_style import UserStyle
from app.schemas.user_style import (
    CreateUserStyleRequest,
    UpdateUserStyleRequest,
    UserStyleResponse,
    VisualStyleOptionResponse,
)
from app.services.visual_styles import ACTIVE_BUILT_IN_VISUAL_STYLES, CUSTOM_VISUAL_STYLE_PREFIX

router = APIRouter()


def _to_response(s: UserStyle) -> UserStyleResponse:
    return UserStyleResponse(
        id=str(s.id),
        name=s.name,
        prompt=s.prompt,
        color=s.color,
        created_at=s.created_at.isoformat(),
        updated_at=s.updated_at.isoformat(),
    )


def _to_visual_style_option(s: UserStyle) -> VisualStyleOptionResponse:
    return VisualStyleOptionResponse(
        id=str(s.id),
        value=f"{CUSTOM_VISUAL_STYLE_PREFIX}{s.id}",
        label=s.name,
        prompt=s.prompt,
        color=s.color,
        description=s.prompt,
        badge=None,
        is_builtin=False,
        is_custom=True,
    )


@router.get("", response_model=list[UserStyleResponse])
async def list_user_styles(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(UserStyle).where(UserStyle.user_id == user.id).order_by(UserStyle.created_at.desc())
    )
    return [_to_response(s) for s in result.scalars().all()]


@router.get("/options", response_model=list[VisualStyleOptionResponse])
async def list_visual_style_options(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    built_in_options = [
        VisualStyleOptionResponse(
            id=style.id,
            value=style.id,
            label=style.name,
            prompt=style.prompt,
            color=None,
            description=style.description_cn,
            badge=style.badge,
            is_builtin=True,
            is_custom=False,
        )
        for style in ACTIVE_BUILT_IN_VISUAL_STYLES.values()
    ]

    result = await db.execute(
        select(UserStyle).where(UserStyle.user_id == user.id).order_by(UserStyle.created_at.desc())
    )
    custom_options = [_to_visual_style_option(style) for style in result.scalars().all()]

    return [*built_in_options, *custom_options]


@router.post("", response_model=UserStyleResponse)
async def create_user_style(req: CreateUserStyleRequest, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    style = UserStyle(
        user_id=user.id,
        name=req.name,
        prompt=req.prompt,
        color=req.color,
    )
    db.add(style)
    await db.commit()
    await db.refresh(style)
    return _to_response(style)


@router.patch("/{style_id}", response_model=UserStyleResponse)
async def update_user_style(style_id: str, req: UpdateUserStyleRequest, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(UserStyle).where(UserStyle.id == UUID(style_id), UserStyle.user_id == user.id)
    )
    style = result.scalar_one_or_none()
    if not style:
        raise HTTPException(status_code=404, detail="风格不存在")

    if req.name is not None:
        style.name = req.name
    if req.prompt is not None:
        style.prompt = req.prompt
    if req.color is not None:
        style.color = req.color

    await db.commit()
    await db.refresh(style)
    return _to_response(style)


@router.delete("/{style_id}")
async def delete_user_style(style_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(UserStyle).where(UserStyle.id == UUID(style_id), UserStyle.user_id == user.id)
    )
    style = result.scalar_one_or_none()
    if not style:
        raise HTTPException(status_code=404, detail="风格不存在")

    await db.delete(style)
    await db.commit()
    return {"message": "已删除"}
