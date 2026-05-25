from __future__ import annotations

from typing import Any
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.model_config import ModelConfig

COMMON_IMAGE_RATIOS = ["1:1", "4:3", "3:4", "16:9", "9:16", "3:2", "2:3", "21:9"]
COMMON_VIDEO_RATIOS = ["16:9", "9:16", "4:3", "3:4", "1:1", "21:9"]


def _build_image_capability(
    *,
    supported_sizes: list[str],
    supported_aspect_ratios: list[str],
    resolution_size_map: dict[str, dict[str, str]] | None = None,
    max_reference_images: int = 1,
    max_output_images: int = 4,
    supports_reference_images: bool = True,
    supports_multi_image: bool = True,
    supports_watermark_toggle: bool = True,
    supports_editing: bool = False,
    supports_outpainting: bool = False,
    max_total_images: int | None = None,
    notes: str | None = None,
) -> dict[str, Any]:
    resolutions = list((resolution_size_map or {}).keys())
    return {
        "category": "image",
        "supported_sizes": supported_sizes,
        "supported_aspect_ratios": supported_aspect_ratios,
        "supported_resolutions": resolutions,
        "resolution_size_map": resolution_size_map or {},
        "max_reference_images": max_reference_images,
        "max_output_images": max_output_images,
        "max_total_images": max_total_images,
        "supports_reference_images": supports_reference_images,
        "supports_multi_image": supports_multi_image,
        "supports_watermark_toggle": supports_watermark_toggle,
        "supports_editing": supports_editing,
        "supports_outpainting": supports_outpainting,
        "notes": notes,
    }


def _build_video_capability(
    *,
    supported_aspect_ratios: list[str] | None = None,
    supported_resolutions: list[str] | None = None,
    supported_durations: list[str] | None = None,
    reference_modes: list[str] | None = None,
    max_reference_images: int = 0,
    supports_reference_video: bool = False,
    supports_reference_audio: bool = False,
    supports_generate_audio_toggle: bool = False,
    supports_watermark_toggle: bool = False,
    requires_first_frame: bool = False,
    requires_reference_video: bool = False,
    notes: str | None = None,
) -> dict[str, Any]:
    return {
        "category": "video",
        "supported_aspect_ratios": supported_aspect_ratios or [],
        "supported_resolutions": supported_resolutions or [],
        "supported_durations": supported_durations or [],
        "reference_modes": reference_modes or ["full"],
        "max_reference_images": max_reference_images,
        "supports_reference_video": supports_reference_video,
        "supports_reference_audio": supports_reference_audio,
        "supports_generate_audio_toggle": supports_generate_audio_toggle,
        "supports_watermark_toggle": supports_watermark_toggle,
        "requires_first_frame": requires_first_frame,
        "requires_reference_video": requires_reference_video,
        "notes": notes,
    }


IMAGE_MODEL_CAPABILITIES: dict[str, dict[str, Any]] = {
    "doubao-seedream-5.0-lite": _build_image_capability(
        supported_sizes=["2K", "3K", "4K"],
        supported_aspect_ratios=COMMON_IMAGE_RATIOS,
        resolution_size_map={
            "2K": {
                "1:1": "2048x2048",
                "4:3": "2304x1728",
                "3:4": "1728x2304",
                "16:9": "2848x1600",
                "9:16": "1600x2848",
                "3:2": "2496x1664",
                "2:3": "1664x2496",
                "21:9": "3136x1344",
            },
            "3K": {
                "1:1": "3072x3072",
                "4:3": "3456x2592",
                "3:4": "2592x3456",
                "16:9": "4096x2304",
                "9:16": "2304x4096",
                "3:2": "3744x2496",
                "2:3": "2496x3744",
                "21:9": "4704x2016",
            },
            "4K": {
                "1:1": "4096x4096",
                "4:3": "4704x3520",
                "3:4": "3520x4704",
                "16:9": "5504x3040",
                "9:16": "3040x5504",
                "3:2": "4992x3328",
                "2:3": "3328x4992",
                "21:9": "6240x2656",
            },
        },
        max_reference_images=14,
        max_output_images=4,
        max_total_images=15,
        supports_reference_images=True,
        supports_multi_image=True,
        supports_watermark_toggle=True,
        supports_outpainting=True,
        notes="依据模型要球求.md",
    ),
    "doubao-seedream-4.5": _build_image_capability(
        supported_sizes=["2K", "4K"],
        supported_aspect_ratios=COMMON_IMAGE_RATIOS,
        resolution_size_map={
            "2K": {
                "1:1": "2048x2048",
                "4:3": "2304x1728",
                "3:4": "1728x2304",
                "16:9": "2848x1600",
                "9:16": "1600x2848",
                "3:2": "2496x1664",
                "2:3": "1664x2496",
                "21:9": "3136x1344",
            },
            "4K": {
                "1:1": "4096x4096",
                "4:3": "4704x3520",
                "3:4": "3520x4704",
                "16:9": "5504x3040",
                "9:16": "3040x5504",
                "3:2": "4992x3328",
                "2:3": "3328x4992",
                "21:9": "6240x2656",
            },
        },
        max_reference_images=14,
        max_output_images=4,
        max_total_images=15,
        supports_reference_images=True,
        supports_multi_image=True,
        supports_watermark_toggle=True,
        notes="依据模型要球求.md；不支持原生 1K/3K",
    ),
    "doubao-seedream-4.0": _build_image_capability(
        supported_sizes=["1K", "2K", "4K"],
        supported_aspect_ratios=COMMON_IMAGE_RATIOS,
        resolution_size_map={
            "1K": {
                "1:1": "1024x1024",
                "4:3": "1152x864",
                "3:4": "864x1152",
                "16:9": "1280x720",
                "9:16": "720x1280",
                "3:2": "1248x832",
                "2:3": "832x1248",
                "21:9": "1512x648",
            },
            "2K": {
                "1:1": "2048x2048",
                "4:3": "2304x1728",
                "3:4": "1728x2304",
                "16:9": "2848x1600",
                "9:16": "1600x2848",
                "3:2": "2496x1664",
                "2:3": "1664x2496",
                "21:9": "3136x1344",
            },
            "4K": {
                "1:1": "4096x4096",
                "4:3": "4704x3520",
                "3:4": "3520x4704",
                "16:9": "5504x3040",
                "9:16": "3040x5504",
                "3:2": "4992x3328",
                "2:3": "3328x4992",
                "21:9": "6240x2656",
            },
        },
        max_reference_images=14,
        max_output_images=4,
        max_total_images=15,
        supports_reference_images=True,
        supports_multi_image=True,
        supports_watermark_toggle=True,
        notes="依据模型要球求.md；不支持原生 3K",
    ),
    "gpt-image-2": _build_image_capability(
        supported_sizes=["1024x1024", "1536x1024", "1024x1536", "1792x1024", "1024x1792"],
        supported_aspect_ratios=["1:1", "3:2", "2:3", "16:9", "9:16"],
        resolution_size_map={
            "1K": {"1:1": "1024x1024"},
            "2K": {
                "3:2": "1536x1024",
                "2:3": "1024x1536",
                "16:9": "1792x1024",
                "9:16": "1024x1792",
                "1:1": "1024x1024",
            },
        },
        max_reference_images=16,
        max_output_images=1,
        max_total_images=17,
        supports_reference_images=True,
        supports_multi_image=False,
        supports_watermark_toggle=False,
        supports_editing=True,
        supports_outpainting=True,
        notes="依据模型要球求.md，并参考 OpenAI 官方 Image Generation 文档与现有服务适配",
    ),
    "gemini-3.1-flash-image-preview": _build_image_capability(
        supported_sizes=["1K", "2K", "4K"],
        supported_aspect_ratios=COMMON_IMAGE_RATIOS + ["9:21", "1:8", "8:1"],
        max_reference_images=14,
        max_output_images=4,
        max_total_images=18,
        supports_reference_images=True,
        supports_multi_image=True,
        supports_watermark_toggle=False,
        supports_editing=True,
        notes="依据模型要球求.md，并参考 Google Gemini 官方 image generation 文档收口",
    ),
    "nano-banana-2-pro": _build_image_capability(
        supported_sizes=["0.5K", "1K", "2K", "4K"],
        supported_aspect_ratios=COMMON_IMAGE_RATIOS + ["9:21", "1:8", "8:1"],
        max_reference_images=14,
        max_output_images=4,
        max_total_images=18,
        supports_reference_images=True,
        supports_multi_image=True,
        supports_watermark_toggle=False,
        supports_editing=True,
        notes="依据模型要球求.md，并参考 Google Gemini 官方 image generation 文档",
    ),
    "nano-banana-2": _build_image_capability(
        supported_sizes=["0.5K", "1K", "2K", "4K"],
        supported_aspect_ratios=COMMON_IMAGE_RATIOS + ["9:21", "1:8", "8:1"],
        max_reference_images=14,
        max_output_images=4,
        max_total_images=18,
        supports_reference_images=True,
        supports_multi_image=True,
        supports_watermark_toggle=False,
        supports_editing=True,
        notes="依据模型要球求.md，并参考 Google Gemini 官方 image generation 文档",
    ),
    "image-viduq2": _build_image_capability(
        supported_sizes=["1080p", "2K", "4K"],
        supported_aspect_ratios=COMMON_IMAGE_RATIOS,
        max_reference_images=7,
        max_output_images=4,
        max_total_images=11,
        supports_reference_images=True,
        supports_multi_image=True,
        supports_watermark_toggle=False,
        supports_editing=True,
        notes="依据模型要球求.md",
    ),
    "kling-v3-image": _build_image_capability(
        supported_sizes=["1K", "2K"],
        supported_aspect_ratios=["1:1", "4:3", "3:4", "16:9", "9:16", "3:2", "2:3"],
        max_reference_images=4,
        max_output_images=4,
        max_total_images=8,
        supports_reference_images=True,
        supports_multi_image=True,
        supports_watermark_toggle=False,
        supports_editing=True,
        notes="依据模型要球求.md",
    ),
    "kling-v3-omni-image": _build_image_capability(
        supported_sizes=["1K", "2K", "4K"],
        supported_aspect_ratios=["1:1", "4:3", "3:4", "16:9", "9:16", "3:2", "2:3"],
        max_reference_images=10,
        max_output_images=4,
        max_total_images=14,
        supports_reference_images=True,
        supports_multi_image=True,
        supports_watermark_toggle=False,
        supports_editing=True,
        notes="依据模型要球求.md",
    ),
}

VIDEO_MODEL_CAPABILITIES: dict[str, dict[str, Any]] = {
    "video-viduq3-pro": _build_video_capability(
        supported_aspect_ratios=[],
        supported_resolutions=["540P", "720P", "1080P"],
        supported_durations=[str(value) for value in range(1, 17)],
        reference_modes=["first_frame", "video_ref"],
        max_reference_images=2,
        supports_watermark_toggle=True,
        requires_first_frame=True,
        notes="依据阿里云百炼 Vidu 图生/首尾帧 API 文档；Q3 支持 1-16 秒",
    ),
    "doubao-seedance-2.0": _build_video_capability(
        supported_aspect_ratios=COMMON_VIDEO_RATIOS,
        supported_resolutions=[],
        supported_durations=[str(value) for value in range(2, 13)],
        reference_modes=["full", "video_ref", "first_frame", "last_frame"],
        max_reference_images=2,
        supports_reference_video=True,
        supports_reference_audio=True,
        supports_generate_audio_toggle=True,
        supports_watermark_toggle=True,
        notes="依据火山方舟创建视频生成任务 API 文档",
    ),
    "happyhorse-1.0-t2v": _build_video_capability(
        supported_aspect_ratios=["16:9", "9:16", "1:1", "4:3", "3:4"],
        supported_resolutions=["720P", "1080P"],
        supported_durations=[str(value) for value in range(3, 16)],
        reference_modes=["full"],
        max_reference_images=0,
        notes="依据阿里云百炼 HappyHorse 文生视频 API 文档",
    ),
    "video-kling-v3": _build_video_capability(
        supported_aspect_ratios=COMMON_VIDEO_RATIOS,
        supported_resolutions=[],
        supported_durations=[str(value) for value in range(3, 16)],
        reference_modes=["full"],
        max_reference_images=0,
        supports_generate_audio_toggle=True,
        notes="依据阿里云百炼可灵视频生成 API 文档",
    ),
    "video-kling-v3-omni": _build_video_capability(
        supported_aspect_ratios=COMMON_VIDEO_RATIOS,
        supported_resolutions=[],
        supported_durations=[str(value) for value in range(3, 16)],
        reference_modes=["video_ref"],
        max_reference_images=0,
        supports_reference_video=True,
        requires_reference_video=True,
        notes="依据阿里云百炼可灵视频生成 API 文档；参考视频场景官方时长上限为 10 秒",
    ),
}

DEFAULT_IMAGE_CAPABILITIES = _build_image_capability(
    supported_sizes=["1024x1024", "1792x1024", "1024x1792"],
    supported_aspect_ratios=["1:1", "16:9", "9:16"],
    resolution_size_map={
        "1K": {"1:1": "1024x1024"},
        "2K": {"16:9": "1792x1024", "9:16": "1024x1792"},
    },
    max_reference_images=4,
    max_output_images=4,
    max_total_images=8,
    supports_reference_images=True,
    supports_multi_image=True,
    supports_watermark_toggle=False,
    notes="默认图片能力兜底",
)

DEFAULT_VIDEO_CAPABILITIES = _build_video_capability(
    supported_aspect_ratios=["16:9"],
    supported_resolutions=["720P"],
    supported_durations=["5"],
    reference_modes=["full"],
    max_reference_images=0,
    notes="默认视频能力兜底",
)


def normalize_model_id(model_id: str | None) -> str:
    return (model_id or "").strip().lower()


def get_model_capabilities(model_id: str | None, category: str) -> dict[str, Any]:
    normalized = normalize_model_id(model_id)
    if category == "image":
        return IMAGE_MODEL_CAPABILITIES.get(normalized, DEFAULT_IMAGE_CAPABILITIES)
    if category == "video":
        return VIDEO_MODEL_CAPABILITIES.get(normalized, DEFAULT_VIDEO_CAPABILITIES)
    return {"category": category}


def infer_video_reference_mode(
    model_id: str,
    *,
    first_frame_url: str | None = None,
    last_frame_url: str | None = None,
    reference_video_url: str | None = None,
    fallback_to_full_on_unsupported_first_frame: bool = False,
) -> str:
    capabilities = get_model_capabilities(model_id, "video")
    reference_modes = set(capabilities.get("reference_modes") or ["full"])

    if reference_video_url:
        return "video_ref"

    if first_frame_url and last_frame_url:
        return "video_ref"

    if first_frame_url:
        if "first_frame" in reference_modes:
            return "first_frame"
        if fallback_to_full_on_unsupported_first_frame:
            return "full"
        return "first_frame"

    if last_frame_url:
        return "last_frame"

    return "full"


def resolve_optional_model_toggle(
    *,
    model_id: str,
    category: str,
    capability_key: str,
    requested_value: bool | None,
    stored_value: Any = None,
) -> bool | None:
    if requested_value is not None:
        return requested_value

    capabilities = get_model_capabilities(model_id, category)
    if not capabilities.get(capability_key, False):
        return None

    return stored_value if isinstance(stored_value, bool) else None


async def resolve_user_model(
    *,
    db: AsyncSession,
    user_id: UUID,
    category: str,
    requested_model: str | None,
    fallback_model: str,
) -> str:
    model_id = (requested_model or fallback_model).strip()
    result = await db.execute(
        select(ModelConfig).where(
            ModelConfig.user_id == user_id,
            ModelConfig.category == category,
            ModelConfig.is_enabled == True,
        )
    )
    enabled_models = result.scalars().all()
    if not enabled_models:
        raise HTTPException(status_code=400, detail=f"当前没有可用的{category}模型")

    enabled_model_ids = {item.model_id for item in enabled_models}
    if model_id not in enabled_model_ids:
        raise HTTPException(status_code=400, detail=f"模型 {model_id} 未启用或不属于{category}分类")
    return model_id


def _normalize_ratio(value: str | None) -> str | None:
    if value is None:
        return None
    normalized = str(value).strip().replace(" ", "")
    return normalized or None


def _normalize_resolution(value: str | None) -> str | None:
    if value is None:
        return None
    raw = str(value).strip()
    if not raw:
        return None
    normalized = raw.upper()
    if normalized == "1080P":
        return "1080p"
    return normalized


def _normalize_image_size(value: str | None) -> str | None:
    if value is None:
        return None
    normalized = str(value).strip()
    return normalized or None


def _infer_image_dimensions_from_size(
    *,
    size: str | None,
    resolution_size_map: dict[str, dict[str, str]] | None,
) -> tuple[str | None, str | None]:
    normalized_size = (size or "").strip().lower()
    if not normalized_size:
        return None, None

    resolution_map = resolution_size_map or {}
    for resolution, ratio_map in resolution_map.items():
        for ratio, mapped_size in (ratio_map or {}).items():
            if str(mapped_size).strip().lower() == normalized_size:
                return ratio, resolution

    symbolic_resolution = _normalize_resolution(size)
    if symbolic_resolution and symbolic_resolution in resolution_map:
        return None, symbolic_resolution

    return None, None


def _normalize_video_resolution(value: str | None) -> str | None:
    if value is None:
        return None
    raw = str(value).strip()
    if not raw:
        return None
    normalized = raw.upper()
    if normalized == "1080P":
        return "1080P"
    return normalized


def _coerce_count(value: int | None, default: int = 1) -> int:
    return int(value or default)


def validate_image_request(
    *,
    model: str,
    size: str | None,
    aspect_ratio: str | None,
    resolution: str | None,
    count: int | None,
    reference_images: list[str] | None = None,
    watermark: bool | None = None,
) -> dict[str, Any]:
    capabilities = get_model_capabilities(model, "image")
    resolution_size_map = capabilities.get("resolution_size_map") or {}
    ratio = _normalize_ratio(aspect_ratio)
    normalized_resolution = _normalize_resolution(resolution)
    normalized_size = _normalize_image_size(size)
    normalized_count = _coerce_count(count, default=1)
    normalized_references = [item for item in (reference_images or []) if item]

    if normalized_count > int(capabilities.get("max_output_images") or 1):
        raise HTTPException(status_code=400, detail=f"模型 {model} 最多生成 {capabilities['max_output_images']} 张图片")

    max_reference_images = int(capabilities.get("max_reference_images") or 0)
    if len(normalized_references) > max_reference_images:
        raise HTTPException(status_code=400, detail=f"模型 {model} 最多支持 {max_reference_images} 张参考图")

    max_total_images = capabilities.get("max_total_images")
    if max_total_images is not None and (len(normalized_references) + normalized_count) > int(max_total_images):
        raise HTTPException(
            status_code=400,
            detail=f"模型 {model} 的参考图数量与生成数量总和不能超过 {max_total_images}",
        )

    if watermark is False and not capabilities.get("supports_watermark_toggle", False):
        raise HTTPException(status_code=400, detail=f"模型 {model} 不支持自定义水印开关")

    inferred_ratio, inferred_resolution = _infer_image_dimensions_from_size(
        size=normalized_size,
        resolution_size_map=resolution_size_map,
    )
    ratio = ratio or inferred_ratio
    normalized_resolution = normalized_resolution or inferred_resolution

    resolved_size = normalized_size
    if ratio and normalized_resolution and resolution_size_map.get(normalized_resolution):
        mapped_size = resolution_size_map[normalized_resolution].get(ratio)
        if not mapped_size:
            raise HTTPException(
                status_code=400,
                detail=f"模型 {model} 不支持 {ratio} + {normalized_resolution} 的组合",
            )
        resolved_size = mapped_size
    elif normalized_size and "x" not in normalized_size.lower():
        size_upper = normalized_size.upper()
        if size_upper in resolution_size_map:
            normalized_resolution = normalized_resolution or size_upper
            ratio_options = resolution_size_map[size_upper]
            selected_ratio = ratio or next(iter(ratio_options.keys()), None)
            if not selected_ratio or selected_ratio not in ratio_options:
                raise HTTPException(status_code=400, detail=f"模型 {model} 不支持 {selected_ratio or '当前比例'}")
            ratio = selected_ratio
            resolved_size = ratio_options[selected_ratio]
        else:
            resolved_size = size_upper

    supported_ratios = capabilities.get("supported_aspect_ratios") or []
    if ratio and supported_ratios and ratio not in supported_ratios:
        raise HTTPException(status_code=400, detail=f"模型 {model} 不支持 {ratio}")

    supported_resolutions = capabilities.get("supported_resolutions") or []
    if normalized_resolution and supported_resolutions and normalized_resolution not in supported_resolutions:
        raise HTTPException(status_code=400, detail=f"模型 {model} 不支持 {normalized_resolution}")

    supported_sizes = capabilities.get("supported_sizes") or []
    if resolved_size and supported_sizes:
        size_candidates = {item.lower() for item in supported_sizes}
        if resolved_size.lower() not in size_candidates and resolved_size.upper() not in supported_sizes:
            if "x" in resolved_size.lower():
                # 对以 ratio+resolution 映射出的尺寸不再额外限制。
                pass
            else:
                raise HTTPException(status_code=400, detail=f"模型 {model} 不支持 {resolved_size}")

    return {
        "model": model,
        "capabilities": capabilities,
        "size": resolved_size,
        "aspect_ratio": ratio,
        "resolution": normalized_resolution,
        "count": normalized_count,
        "reference_images": normalized_references,
    }


def validate_video_request(
    *,
    model: str,
    ratio: str | None,
    resolution: str | None,
    duration: float | int | str | None,
    reference_mode: str | None = None,
    first_frame_url: str | None = None,
    last_frame_url: str | None = None,
    reference_video_url: str | None = None,
    reference_audio_url: str | None = None,
    generate_audio: bool | None = None,
    watermark: bool | None = None,
) -> dict[str, Any]:
    capabilities = get_model_capabilities(model, "video")
    normalized_ratio = _normalize_ratio(ratio)
    normalized_resolution = _normalize_video_resolution(resolution)
    duration_value = str(int(duration)) if isinstance(duration, (int, float)) else (str(duration).strip() if duration is not None else None)
    mode = (reference_mode or "full").strip() or "full"

    supported_ratios = capabilities.get("supported_aspect_ratios") or []
    if normalized_ratio and supported_ratios and normalized_ratio not in supported_ratios:
        raise HTTPException(status_code=400, detail=f"模型 {model} 不支持 {normalized_ratio}")

    supported_resolutions = capabilities.get("supported_resolutions") or []
    if normalized_resolution and supported_resolutions and normalized_resolution not in supported_resolutions:
        raise HTTPException(status_code=400, detail=f"模型 {model} 不支持 {normalized_resolution}")

    supported_durations = capabilities.get("supported_durations") or []
    if duration_value and duration_value != "auto" and supported_durations and duration_value not in supported_durations:
        raise HTTPException(status_code=400, detail=f"模型 {model} 不支持 {duration_value} 秒")

    reference_modes = capabilities.get("reference_modes") or ["full"]
    if mode not in reference_modes:
        raise HTTPException(status_code=400, detail=f"模型 {model} 不支持 {mode} 参考模式")

    if capabilities.get("requires_first_frame") and not (first_frame_url or (mode == "video_ref" and last_frame_url)):
        raise HTTPException(status_code=400, detail=f"模型 {model} 需要首帧参考图")

    if mode == "video_ref" and last_frame_url:
        max_reference_images = int(capabilities.get("max_reference_images") or 0)
        if max_reference_images and max_reference_images < 2:
            raise HTTPException(status_code=400, detail=f"模型 {model} 不支持尾帧参考")

    if reference_video_url and not capabilities.get("supports_reference_video", False):
        raise HTTPException(status_code=400, detail=f"模型 {model} 不支持参考视频")

    if capabilities.get("requires_reference_video") and not reference_video_url:
        raise HTTPException(status_code=400, detail=f"模型 {model} 需要提供参考视频")

    if reference_audio_url and not capabilities.get("supports_reference_audio", False):
        raise HTTPException(status_code=400, detail=f"模型 {model} 不支持参考音频")

    if generate_audio is not None and not capabilities.get("supports_generate_audio_toggle", False):
        default_generate_audio = generate_audio is True
        if default_generate_audio is False:
            raise HTTPException(status_code=400, detail=f"模型 {model} 不支持音频开关")

    if watermark is False and not capabilities.get("supports_watermark_toggle", False):
        raise HTTPException(status_code=400, detail=f"模型 {model} 不支持自定义水印开关")

    return {
        "model": model,
        "capabilities": capabilities,
        "ratio": normalized_ratio,
        "resolution": normalized_resolution,
        "duration": duration_value,
        "reference_mode": mode,
    }
