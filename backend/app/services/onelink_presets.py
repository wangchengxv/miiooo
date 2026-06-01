from collections import defaultdict
from datetime import datetime
from uuid import UUID

from sqlalchemy import and_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.model_config import ModelConfig
from app.models.provider import ApiProvider

ONECLICK_PROVIDER_NAME = "OneLinkAI"
ONECLICK_BASE_URL = "https://api.onelinkai.cloud"
ONECLICK_LEGACY_COMPAT_MODEL_IDS = {
    "tts-1",
}
ONECLICK_PRESET_MODELS = [
    {"name": "GPT-4o", "model_id": "gpt-4o", "category": "chat", "description": "剧本生成 / 主体提取 / 分镜拆分", "is_default": True},
    {"name": "DeepSeek-V4-Pro", "model_id": "deepseek-v4-pro", "category": "chat", "description": "文本生成 / 长内容推理", "is_default": False},
    {"name": "豆包·Seedream 5.0", "model_id": "doubao-seedream-5.0-lite", "category": "image", "description": "文生图 / 强视觉冲击力 / 推荐默认", "is_default": True},
    {"name": "豆包·Seedream 4.5", "model_id": "doubao-seedream-4.5", "category": "image", "description": "文生图 / 高画质细节", "is_default": False},
    {"name": "豆包·Seedream 4.0", "model_id": "doubao-seedream-4.0", "category": "image", "description": "文生图 / 基础版", "is_default": False},
    {"name": "GPT-Image 2", "model_id": "gpt-image-2", "category": "image", "description": "文生图 / 返回 b64_json / 兼容 OpenAI 图像接口", "is_default": False},
    {"name": "Gemini 3.1 Flash Image", "model_id": "gemini-3.1-flash-image-preview", "category": "image", "description": "文生图 / Gemini generateContent / 支持混合文本与图片输出", "is_default": False},
    {"name": "Kling V3 图像生成", "model_id": "image-kling-v3", "category": "image", "description": "图像生成 / 文生图、多图参考生图共用同一真实模型名 / 当前页面按能力收敛输入", "is_default": False},
    {"name": "Kling V3 图像 Omni", "model_id": "image-kling-v3-omni", "category": "image", "description": "图像生成 / 对接 OneLinkAI Kling 图像 Omni 接口 / 单图参考改写", "is_default": False},
    {"name": "即梦图片 Vidu Q2", "model_id": "image-vidu-q2", "category": "image", "description": "图片生成 / 参考图生图 / 对接 OneLinkAI Vidu reference2image", "is_default": False},
    {"name": "豆包·Seedance 2.0", "model_id": "doubao-seedance-2.0", "category": "video", "description": "视频生成 / Seedance 2.0 系列 / 支持图片、视频、音频参考 / 4-15 秒", "is_default": False},
    {"name": "豆包·Seedance 2.0 Fast", "model_id": "doubao-seedance-2.0-fast-v1", "category": "video", "description": "视频生成 / Seedance 2.0 Fast / 更快更省 / 支持图片、视频、音频参考 / 4-15 秒", "is_default": False},
    {"name": "Kling V3 视频生成", "model_id": "video-kling-v3", "category": "video", "description": "视频生成 / 文生、图生、多图参考共用同一真实模型名 / 当前页面按能力收敛输入", "is_default": False},
    {"name": "Kling V3 视频 Omni", "model_id": "video-kling-v3-omni", "category": "video", "description": "视频生成 / 对接 OneLinkAI Kling 视频 Omni 接口 / 参考视频驱动", "is_default": False},
    {"name": "即梦视频 Vidu Q3 Pro", "model_id": "video-viduq3-pro", "category": "video", "description": "视频生成 / 文生、图生、首尾帧 / Q3 主力模型 / 1-16 秒", "is_default": True},
    {"name": "即梦视频 Vidu Q2 Turbo", "model_id": "vidu-q2-turbo", "category": "video", "description": "视频生成 / 智能多帧 / Q2 Turbo", "is_default": False},
    {"name": "即梦视频 Vidu Q2", "model_id": "video-vidu-q2", "category": "video", "description": "视频生成 / 智能多帧 / Q2 基础版", "is_default": False},
    {"name": "HappyHorse 文生视频", "model_id": "happyhorse-1.0-t2v", "category": "video", "description": "视频生成 / HappyHorse 文生视频 / 3-15 秒", "is_default": False},
    {"name": "HappyHorse 图生视频", "model_id": "happyhorse-1.0-i2v", "category": "video", "description": "视频生成 / HappyHorse 首帧图生视频 / 3-15 秒", "is_default": False},
    {"name": "HappyHorse 参考生视频", "model_id": "happyhorse-1.0-r2v", "category": "video", "description": "视频生成 / HappyHorse 多图参考生视频 / 3-15 秒", "is_default": False},
    {"name": "HappyHorse 视频编辑", "model_id": "happyhorse-1.0-video-edit", "category": "video", "description": "视频生成 / HappyHorse 视频编辑 / 输入视频 + 可选参考图", "is_default": False},
]


def _model_sort_key(model: ModelConfig, preset_keys: set[tuple[str, str]]) -> tuple[int, int, int, datetime]:
    return (
        1 if (model.category, model.model_id) in preset_keys else 0,
        1 if model.is_default else 0,
        1 if model.is_enabled else 0,
        model.created_at or datetime.min,
    )


async def sync_onelink_preset_models(
    db: AsyncSession,
    user_id: UUID,
    provider: ApiProvider,
) -> list[ModelConfig]:
    synced_models: list[ModelConfig] = []
    unsupported_model_ids: set[str] = set()

    for preset in ONECLICK_PRESET_MODELS:
        stmt = (
            select(ModelConfig)
            .where(
                and_(
                    ModelConfig.user_id == user_id,
                    ModelConfig.provider_id == provider.id,
                    ModelConfig.category == preset["category"],
                    ModelConfig.model_id == preset["model_id"],
                )
            )
            .limit(1)
        )
        existing = await db.execute(stmt)
        model = existing.scalar_one_or_none()

        if model:
            model.name = preset["name"]
            model.description = preset["description"]
            model.is_enabled = True
        else:
            model = ModelConfig(
                provider_id=provider.id,
                user_id=user_id,
                name=preset["name"],
                model_id=preset["model_id"],
                category=preset["category"],
                description=preset["description"],
                is_enabled=True,
                is_default=False,
            )
            db.add(model)

        synced_models.append(model)

    default_model_ids = {
        preset["category"]: preset["model_id"]
        for preset in ONECLICK_PRESET_MODELS
        if preset.get("is_default")
    }

    for category, model_id in default_model_ids.items():
        result = await db.execute(
            select(ModelConfig).where(
                and_(ModelConfig.user_id == user_id, ModelConfig.category == category)
            )
        )
        category_models = result.scalars().all()
        for category_model in category_models:
            category_model.is_default = (
                category_model.provider_id == provider.id
                and category_model.model_id == model_id
            )
            if category_model.is_default:
                category_model.is_enabled = True

    unsupported_result = await db.execute(
        select(ModelConfig).where(
            and_(
                ModelConfig.user_id == user_id,
                ModelConfig.provider_id == provider.id,
                ModelConfig.model_id.in_(unsupported_model_ids),
            )
        )
    )
    for unsupported_model in unsupported_result.scalars().all():
        unsupported_model.is_enabled = False
        unsupported_model.is_default = False

    await disable_onelink_legacy_compat_models(db, user_id, provider)
    return synced_models


async def disable_onelink_legacy_compat_models(
    db: AsyncSession,
    user_id: UUID,
    provider: ApiProvider,
) -> dict[str, int]:
    result = await db.execute(
        select(ModelConfig).where(
            and_(
                ModelConfig.user_id == user_id,
                ModelConfig.provider_id == provider.id,
                ModelConfig.model_id.in_(ONECLICK_LEGACY_COMPAT_MODEL_IDS),
            )
        )
    )
    legacy_models = result.scalars().all()

    disabled_count = 0
    for model in legacy_models:
        changed = False
        if model.is_enabled:
            model.is_enabled = False
            changed = True
        if model.is_default:
            model.is_default = False
            changed = True
        if changed:
            disabled_count += 1

    return {
        "disabled_count": disabled_count,
        "matched_count": len(legacy_models),
    }


async def cleanup_onelink_legacy_models(
    db: AsyncSession,
    user_id: UUID,
    provider: ApiProvider,
) -> dict[str, int]:
    preset_keys = {
        (preset["category"], preset["model_id"])
        for preset in ONECLICK_PRESET_MODELS
    }
    result = await db.execute(
        select(ModelConfig).where(
            and_(
                ModelConfig.user_id == user_id,
                ModelConfig.provider_id == provider.id,
            )
        )
    )
    provider_models = result.scalars().all()

    grouped_models: dict[tuple[str, str], list[ModelConfig]] = defaultdict(list)
    for model in provider_models:
        grouped_models[(model.category, model.model_id)].append(model)

    removed_legacy_count = 0
    removed_duplicate_count = 0

    for key, models in grouped_models.items():
        if key not in preset_keys:
            for model in models:
                await db.delete(model)
                removed_legacy_count += 1
            continue

        if len(models) <= 1:
            continue

        keeper = max(models, key=lambda model: _model_sort_key(model, preset_keys))
        keeper.is_enabled = any(model.is_enabled for model in models)
        keeper.is_default = any(model.is_default for model in models)
        keeper.description = keeper.description or next(
            (model.description for model in models if model.description),
            None,
        )

        for model in models:
            if model.id == keeper.id:
                continue
            await db.delete(model)
            removed_duplicate_count += 1

    return {
        "removed_count": removed_legacy_count + removed_duplicate_count,
        "removed_legacy_count": removed_legacy_count,
        "removed_duplicate_count": removed_duplicate_count,
    }
