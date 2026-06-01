from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, and_
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_user
from app.models.provider import ApiProvider
from app.models.user import User
from app.models.model_config import ModelConfig
from app.services.aiping_presets import AIPING_PROVIDER_NAME, sync_aiping_preset_models
from app.services.model_capabilities import get_model_capabilities
from app.services.onelink_presets import ONECLICK_PROVIDER_NAME, sync_onelink_preset_models
from app.services.vidu_presets import VIDU_PROVIDER_NAME, sync_vidu_preset_models
from app.services.volcengine_presets import VOLCENGINE_PROVIDER_NAME, sync_volcengine_preset_models
from app.schemas.model_config import CreateModelRequest, UpdateModelRequest, ModelConfigResponse

router = APIRouter()
LEGACY_HIDDEN_MODEL_IDS = {"tts-1"}


def _to_response(m: ModelConfig) -> ModelConfigResponse:
    return ModelConfigResponse(
        id=str(m.id),
        provider_id=str(m.provider_id),
        name=m.name,
        model_id=m.model_id,
        category=m.category,
        description=m.description,
        is_enabled=m.is_enabled,
        is_default=m.is_default,
        capabilities=get_model_capabilities(m.model_id, m.category),
        created_at=m.created_at.isoformat(),
    )


@router.get("", response_model=list[ModelConfigResponse])
async def list_models(
    category: str | None = Query(None),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    provider_result = await db.execute(
        select(ApiProvider).where(
            ApiProvider.user_id == user.id,
            ApiProvider.name == ONECLICK_PROVIDER_NAME,
        )
    )
    onelink_provider = provider_result.scalar_one_or_none()
    if onelink_provider:
        await sync_onelink_preset_models(db, user.id, onelink_provider)
        await db.commit()

    aiping_provider_result = await db.execute(
        select(ApiProvider).where(
            ApiProvider.user_id == user.id,
            ApiProvider.name == AIPING_PROVIDER_NAME,
        )
    )
    aiping_provider = aiping_provider_result.scalar_one_or_none()
    if aiping_provider:
        await sync_aiping_preset_models(db, user.id, aiping_provider)
        await db.commit()

    vidu_provider_result = await db.execute(
        select(ApiProvider).where(
            ApiProvider.user_id == user.id,
            ApiProvider.name == VIDU_PROVIDER_NAME,
        )
    )
    vidu_provider = vidu_provider_result.scalar_one_or_none()
    if vidu_provider:
        await sync_vidu_preset_models(db, user.id, vidu_provider)
        await db.commit()

    volcengine_provider_result = await db.execute(
        select(ApiProvider).where(
            ApiProvider.user_id == user.id,
            ApiProvider.name == VOLCENGINE_PROVIDER_NAME,
        )
    )
    volcengine_provider = volcengine_provider_result.scalar_one_or_none()
    if volcengine_provider:
        await sync_volcengine_preset_models(db, user.id, volcengine_provider)
        await db.commit()

    query = select(ModelConfig).where(ModelConfig.user_id == user.id)
    if category:
        query = query.where(ModelConfig.category == category)
    query = query.where(~ModelConfig.model_id.in_(LEGACY_HIDDEN_MODEL_IDS))
    result = await db.execute(query)
    return [_to_response(m) for m in result.scalars().all()]


@router.post("", response_model=ModelConfigResponse)
async def create_model(req: CreateModelRequest, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    provider_result = await db.execute(
        select(ApiProvider).where(ApiProvider.id == UUID(req.provider_id), ApiProvider.user_id == user.id)
    )
    provider = provider_result.scalar_one_or_none()
    if not provider:
        raise HTTPException(status_code=404, detail="服务商不存在")

    model = ModelConfig(
        provider_id=provider.id,
        user_id=user.id,
        name=req.name,
        model_id=req.model_id,
        category=req.category,
        description=req.description,
        is_enabled=bool(req.is_enabled if req.is_enabled is not None else True),
        is_default=False,
    )

    if req.is_default:
        others = await db.execute(
            select(ModelConfig).where(
                and_(ModelConfig.user_id == user.id, ModelConfig.category == req.category, ModelConfig.is_default == True)
            )
        )
        for other in others.scalars().all():
            other.is_default = False
        model.is_default = True
        model.is_enabled = True

    db.add(model)
    await db.commit()
    await db.refresh(model)
    return _to_response(model)


@router.patch("/{model_id}", response_model=ModelConfigResponse)
async def update_model(model_id: str, req: UpdateModelRequest, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(ModelConfig).where(ModelConfig.id == UUID(model_id), ModelConfig.user_id == user.id))
    model = result.scalar_one_or_none()
    if not model:
        raise HTTPException(status_code=404, detail="模型不存在")

    if req.is_enabled is not None:
        model.is_enabled = req.is_enabled
        if req.is_enabled is False and req.is_default is None:
            model.is_default = False
    if req.name is not None:
        model.name = req.name
    if req.description is not None:
        model.description = req.description

    if req.is_default is True:
        others = await db.execute(
            select(ModelConfig).where(
                and_(ModelConfig.user_id == user.id, ModelConfig.category == model.category, ModelConfig.is_default == True)
            )
        )
        for other in others.scalars().all():
            other.is_default = False
        model.is_default = True
        model.is_enabled = True
    elif req.is_default is False:
        model.is_default = False

    await db.commit()
    await db.refresh(model)
    return _to_response(model)


@router.delete("/{model_id}")
async def delete_model(model_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(ModelConfig).where(ModelConfig.id == UUID(model_id), ModelConfig.user_id == user.id))
    model = result.scalar_one_or_none()
    if not model:
        raise HTTPException(status_code=404, detail="模型不存在")

    await db.delete(model)
    await db.commit()
    return {"message": "已删除"}


@router.get("/defaults")
async def get_defaults(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(ModelConfig).where(ModelConfig.user_id == user.id, ModelConfig.is_default == True)
    )
    models = result.scalars().all()
    return {m.category: _to_response(m) for m in models}
