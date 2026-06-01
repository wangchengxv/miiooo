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
    supported_generation_modes: list[str] | None = None,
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
        "supported_generation_modes": supported_generation_modes or ["reference_image"],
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
    supported_generation_modes: list[str] | None = None,
    reference_modes: list[str] | None = None,
    max_reference_images: int = 0,
    max_reference_videos: int = 0,
    max_reference_audios: int = 0,
    max_total_attachments: int | None = None,
    prompt_max_chars: int | None = None,
    supports_reference_video: bool = False,
    supports_reference_audio: bool = False,
    supports_generate_audio_toggle: bool = False,
    supports_watermark_toggle: bool = False,
    supports_text_only: bool = False,
    supports_reference_subjects: bool = False,
    supports_multiframe: bool = False,
    supports_audio_type: bool = False,
    supports_audio_setting: bool = False,
    supports_off_peak: bool = False,
    supports_video_edit: bool = False,
    supports_ratio_selection: bool | None = None,
    supports_duration_selection: bool | None = None,
    requires_first_frame: bool = False,
    requires_reference_video: bool = False,
    max_subjects: int = 0,
    max_subject_images_per_subject: int = 0,
    max_multiframe_segments: int = 0,
    notes: str | None = None,
) -> dict[str, Any]:
    return {
        "category": "video",
        "supported_aspect_ratios": supported_aspect_ratios or [],
        "supported_resolutions": supported_resolutions or [],
        "supported_durations": supported_durations or [],
        "supported_generation_modes": supported_generation_modes or ["full"],
        "reference_modes": reference_modes or ["full"],
        "max_reference_images": max_reference_images,
        "max_reference_videos": max_reference_videos,
        "max_reference_audios": max_reference_audios,
        "max_total_attachments": max_total_attachments,
        "max_subjects": max_subjects,
        "max_subject_images_per_subject": max_subject_images_per_subject,
        "max_multiframe_segments": max_multiframe_segments,
        "prompt_max_chars": prompt_max_chars,
        "supports_reference_video": supports_reference_video,
        "supports_reference_audio": supports_reference_audio,
        "supports_generate_audio_toggle": supports_generate_audio_toggle,
        "supports_watermark_toggle": supports_watermark_toggle,
        "supports_text_only": supports_text_only,
        "supports_reference_subjects": supports_reference_subjects,
        "supports_multiframe": supports_multiframe,
        "supports_audio_type": supports_audio_type,
        "supports_audio_setting": supports_audio_setting,
        "supports_off_peak": supports_off_peak,
        "supports_video_edit": supports_video_edit,
        "supports_ratio_selection": bool(supported_aspect_ratios)
        if supports_ratio_selection is None
        else supports_ratio_selection,
        "supports_duration_selection": bool(supported_durations)
        if supports_duration_selection is None
        else supports_duration_selection,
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
        notes="依据《模型要求.md》整理。",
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
        notes="依据《模型要求.md》整理；不支持原生 1K 和 3K 档位。",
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
        notes="依据《模型要求.md》整理；不支持原生 3K 档位。",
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
        notes="依据《模型要求.md》整理，并结合 OpenAI 官方 Image Generation 文档与现有服务适配收口。",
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
        notes="依据《模型要求.md》整理，并结合 Google Gemini 官方 image generation 文档收口。",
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
        notes="依据《模型要求.md》整理，并结合 Google Gemini 官方 image generation 文档。",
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
        notes="依据《模型要求.md》整理，并结合 Google Gemini 官方 image generation 文档。",
    ),
    "image-vidu-q2": _build_image_capability(
        supported_sizes=["1080p", "2K", "4K"],
        supported_aspect_ratios=COMMON_IMAGE_RATIOS,
        supported_generation_modes=["reference_image"],
        max_reference_images=7,
        max_output_images=4,
        max_total_images=11,
        supports_reference_images=True,
        supports_multi_image=True,
        supports_watermark_toggle=False,
        supports_editing=True,
        notes="依据《模型要求.md》整理。",
    ),
    "image-kling-v3": _build_image_capability(
        supported_sizes=["1K"],
        supported_aspect_ratios=COMMON_IMAGE_RATIOS,
        resolution_size_map={
            "1K": {
                "1:1": "1K",
                "4:3": "1K",
                "3:4": "1K",
                "16:9": "1K",
                "9:16": "1K",
                "3:2": "1K",
                "2:3": "1K",
                "21:9": "1K",
            }
        },
        max_reference_images=4,
        max_output_images=4,
        max_total_images=5,
        supports_reference_images=True,
        supports_multi_image=True,
        supports_watermark_toggle=False,
        notes="依据 OneLinkAI Kling 图像兼容文档；当前统一使用真实模型名 image-kling-v3；无参考图时走 /kling/v1/images/generations，2 至 4 张参考图时走 /kling/v1/images/multi-image2image；页面按模型能力自动收敛输入。",
    ),
    "image-kling-v3-omni": _build_image_capability(
        supported_sizes=["1K"],
        supported_aspect_ratios=COMMON_IMAGE_RATIOS + ["auto"],
        resolution_size_map={
            "1K": {
                "1:1": "1K",
                "4:3": "1K",
                "3:4": "1K",
                "16:9": "1K",
                "9:16": "1K",
                "3:2": "1K",
                "2:3": "1K",
                "21:9": "1K",
                "auto": "1K",
            }
        },
        max_reference_images=1,
        max_output_images=1,
        max_total_images=2,
        supports_reference_images=True,
        supports_multi_image=False,
        supports_watermark_toggle=False,
        supports_editing=True,
        notes="依据 OneLinkAI Kling 图像 Omni 兼容文档；当前统一使用真实模型名 image-kling-v3-omni；走 /kling/v1/images/omni-image；页面仅取首张参考图作为主输入。",
    ),
}

SEEDANCE_2_SUPPORTED_RATIOS = COMMON_VIDEO_RATIOS + ["adaptive"]
SEEDANCE_2_SUPPORTED_DURATIONS = [str(value) for value in range(4, 16)]
SEEDANCE_2_REFERENCE_MODES = ["full", "video_ref", "first_frame", "last_frame"]
SEEDANCE_2_NOTES = (
    "依据《Doubao Seedance 2.0 系列教程》；"
    "full 对应官网式多模态可选参考，首帧、尾帧、参考视频、参考音频都可按需提供；"
    "当前产品侧已接入图片、视频、音频参考与有声视频开关。"
)
SEEDANCE_2_CAPABILITIES = _build_video_capability(
    supported_aspect_ratios=SEEDANCE_2_SUPPORTED_RATIOS,
    supported_resolutions=["480P", "720P", "1080P"],
    supported_durations=SEEDANCE_2_SUPPORTED_DURATIONS,
    reference_modes=SEEDANCE_2_REFERENCE_MODES,
    max_reference_images=9,
    max_reference_videos=3,
    max_reference_audios=3,
    max_total_attachments=12,
    prompt_max_chars=2000,
    supports_reference_video=True,
    supports_reference_audio=True,
    supports_generate_audio_toggle=True,
    supports_watermark_toggle=True,
    notes=SEEDANCE_2_NOTES,
)
SEEDANCE_2_FAST_CAPABILITIES = _build_video_capability(
    supported_aspect_ratios=SEEDANCE_2_SUPPORTED_RATIOS,
    supported_resolutions=["480P", "720P"],
    supported_durations=SEEDANCE_2_SUPPORTED_DURATIONS,
    reference_modes=SEEDANCE_2_REFERENCE_MODES,
    max_reference_images=9,
    max_reference_videos=3,
    max_reference_audios=3,
    max_total_attachments=12,
    prompt_max_chars=2000,
    supports_reference_video=True,
    supports_reference_audio=True,
    supports_generate_audio_toggle=True,
    supports_watermark_toggle=True,
    notes=SEEDANCE_2_NOTES,
)
KLING_V3_VIDEO_CAPABILITIES = _build_video_capability(
    supported_aspect_ratios=COMMON_VIDEO_RATIOS,
    supported_resolutions=[],
    supported_durations=["5"],
    supported_generation_modes=["text_to_video", "first_frame", "reference_subjects"],
    reference_modes=["full", "first_frame"],
    max_reference_images=4,
    max_total_attachments=4,
    prompt_max_chars=2500,
    supports_generate_audio_toggle=True,
    notes="依据 OneLinkAI Kling 视频兼容文档；当前统一使用真实模型名 video-kling-v3；纯提示词走 /kling/v1/videos/text2video，单图参考走 /kling/v1/videos/image2video，多图参考走 /kling/v1/videos/multi-image2video。",
)
KLING_OMNI_CAPABILITIES = _build_video_capability(
    supported_aspect_ratios=[],
    supported_resolutions=[],
    supported_durations=["5"],
    supported_generation_modes=["video_ref"],
    reference_modes=["video_ref"],
    max_reference_images=0,
    max_reference_videos=1,
    max_total_attachments=1,
    prompt_max_chars=2500,
    supports_reference_video=True,
    requires_reference_video=True,
    notes="依据 OneLinkAI Kling 视频 Omni 兼容文档；当前统一使用真实模型名 video-kling-v3-omni；走 /kling/v1/videos/omni-video；需要 1 段参考视频。",
)

VIDU_Q3_PRO_CAPABILITIES = _build_video_capability(
    supported_aspect_ratios=["16:9", "9:16", "4:3", "3:4", "1:1"],
    supported_resolutions=["540P", "720P", "1080P"],
    supported_durations=[str(value) for value in range(1, 17)],
    supported_generation_modes=["text_to_video", "first_frame", "start_end"],
    reference_modes=["first_frame", "video_ref"],
    max_reference_images=2,
    max_total_attachments=2,
    prompt_max_chars=5000,
    supports_generate_audio_toggle=True,
    supports_watermark_toggle=True,
    supports_text_only=True,
    supports_audio_type=False,
    supports_off_peak=True,
    notes="依据 Vidu Q3 文生视频、图生视频、首尾帧文档；当前支持文生、首帧图生与首尾帧模式。",
)
VIDU_Q3_TURBO_CAPABILITIES = _build_video_capability(
    supported_aspect_ratios=["16:9", "9:16", "4:3", "3:4", "1:1"],
    supported_resolutions=["540P", "720P", "1080P"],
    supported_durations=[str(value) for value in range(1, 17)],
    supported_generation_modes=["text_to_video", "first_frame", "start_end"],
    reference_modes=["first_frame", "video_ref"],
    max_reference_images=2,
    max_total_attachments=2,
    prompt_max_chars=5000,
    supports_generate_audio_toggle=True,
    supports_watermark_toggle=True,
    supports_text_only=True,
    supports_audio_type=False,
    supports_off_peak=True,
    notes="依据 Vidu Q3 Turbo 文生视频、图生视频、首尾帧文档；当前能力与 Q3 Pro 口径接近，但更强调生成速度。",
)
VIDU_Q3_PRO_FAST_CAPABILITIES = _build_video_capability(
    supported_aspect_ratios=["16:9", "9:16", "4:3", "3:4", "1:1"],
    supported_resolutions=["720P", "1080P"],
    supported_durations=[str(value) for value in range(1, 17)],
    supported_generation_modes=["first_frame", "start_end"],
    reference_modes=["first_frame", "video_ref"],
    max_reference_images=2,
    max_total_attachments=2,
    prompt_max_chars=5000,
    supports_generate_audio_toggle=True,
    supports_watermark_toggle=True,
    supports_text_only=False,
    supports_audio_type=False,
    supports_off_peak=True,
    notes="依据 Vidu 图生视频文档；当前按 OneLinkAI 新代际图生/首尾帧模型口径接入。",
)
VIDU_Q3_MIX_CAPABILITIES = _build_video_capability(
    supported_aspect_ratios=["16:9", "9:16", "1:1"],
    supported_resolutions=["720P", "1080P"],
    supported_durations=[str(value) for value in range(3, 17)],
    supported_generation_modes=["reference_subjects"],
    reference_modes=["full"],
    max_reference_images=7,
    max_total_attachments=7,
    prompt_max_chars=2000,
    supports_generate_audio_toggle=True,
    supports_watermark_toggle=True,
    supports_text_only=False,
    supports_reference_subjects=True,
    max_subjects=7,
    max_subject_images_per_subject=3,
    notes="依据 Vidu 参考生视频文档（非主体调用）；当前通过多张图片参考生成主体一致视频。",
)
VIDU_Q2_MULTIFRAME_CAPABILITIES = _build_video_capability(
    supported_aspect_ratios=["16:9"],
    supported_resolutions=["540P", "720P", "1080P"],
    supported_durations=["2", "3", "4", "5", "6", "7"],
    supported_generation_modes=["multiframe"],
    reference_modes=["full"],
    max_reference_images=10,
    max_total_attachments=10,
    prompt_max_chars=5000,
    supports_text_only=False,
    supports_multiframe=True,
    supports_watermark_toggle=True,
    requires_first_frame=True,
    max_multiframe_segments=9,
    notes="依据 Vidu 智能多帧文档；使用首帧图加多段关键帧配置生成视频。",
)

VIDEO_MODEL_CAPABILITIES: dict[str, dict[str, Any]] = {
    "video-viduq3-pro": VIDU_Q3_PRO_CAPABILITIES,
    "video-vidu-q2": VIDU_Q2_MULTIFRAME_CAPABILITIES,
    "vidu-q2-turbo": VIDU_Q2_MULTIFRAME_CAPABILITIES,
    "doubao-seedance-2.0": SEEDANCE_2_CAPABILITIES,
    "doubao-seedance-2.0-fast-v1": SEEDANCE_2_FAST_CAPABILITIES,
    "doubao-seedance-2.0": SEEDANCE_2_CAPABILITIES,
    "doubao-seedance-2.0-fast": SEEDANCE_2_FAST_CAPABILITIES,
    "doubao-seedance-2.0-260128": SEEDANCE_2_CAPABILITIES,
    "doubao-seedance-2.0-fast-260128": SEEDANCE_2_FAST_CAPABILITIES,
    "happyhorse-1.0-t2v": _build_video_capability(
        supported_aspect_ratios=["16:9", "9:16", "1:1", "4:3", "3:4", "4:5", "5:4"],
        supported_resolutions=["720P", "1080P"],
        supported_durations=[str(value) for value in range(3, 16)],
        supported_generation_modes=["text_to_video"],
        reference_modes=["full"],
        max_reference_images=0,
        supports_text_only=True,
        notes="依据 HappyHorse 文生视频文档；走 OneLinkAI /happyhorse/v1/services/aigc/video-generation/video-synthesis。",
    ),
    "happyhorse-1.0-i2v": _build_video_capability(
        supported_aspect_ratios=[],
        supported_resolutions=["720P", "1080P"],
        supported_durations=[str(value) for value in range(3, 16)],
        supported_generation_modes=["first_frame"],
        reference_modes=["first_frame"],
        max_reference_images=1,
        max_total_attachments=1,
        requires_first_frame=True,
        supports_ratio_selection=False,
        notes="依据 HappyHorse 图生视频文档；输入 1 张首帧图，输出比例跟随输入图片近似一致。",
    ),
    "happyhorse-1.0-r2v": _build_video_capability(
        supported_aspect_ratios=["16:9", "9:16", "1:1", "4:3", "3:4", "4:5", "5:4"],
        supported_resolutions=["720P", "1080P"],
        supported_durations=[str(value) for value in range(3, 16)],
        supported_generation_modes=["reference_subjects"],
        reference_modes=["full"],
        max_reference_images=9,
        max_total_attachments=9,
        supports_reference_subjects=True,
        notes="依据 HappyHorse 参考生视频文档；支持 1-9 张参考图，提示词可通过 [Image n] 指代参考图。",
    ),
    "happyhorse-1.0-video-edit": _build_video_capability(
        supported_aspect_ratios=[],
        supported_resolutions=["720P", "1080P"],
        supported_durations=[],
        supported_generation_modes=["video_edit"],
        reference_modes=["video_ref"],
        max_reference_images=5,
        max_reference_videos=1,
        max_total_attachments=6,
        supports_reference_video=True,
        supports_audio_setting=True,
        supports_video_edit=True,
        supports_ratio_selection=False,
        supports_duration_selection=False,
        requires_reference_video=True,
        notes="依据 HappyHorse 视频编辑文档；需要 1 段待编辑视频，可选 0-5 张参考图，并支持 audio_setting=auto/origin。",
    ),
    "video-kling-v3": KLING_V3_VIDEO_CAPABILITIES,
    "video-kling-v3-omni": KLING_OMNI_CAPABILITIES,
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
    notes="默认图片能力兜底。",
)

DEFAULT_VIDEO_CAPABILITIES = _build_video_capability(
    supported_aspect_ratios=["16:9"],
    supported_resolutions=["720P"],
    supported_durations=["5"],
    reference_modes=["full"],
    max_reference_images=0,
    notes="默认视频能力兜底。",
)


def _normalize_video_attachment_type(value: Any) -> str | None:
    normalized = str(value or "").strip().lower()
    if normalized in {"image", "video", "audio"}:
        return normalized
    return None


def _collect_video_reference_counts(
    *,
    attachments: list[dict[str, Any]] | None = None,
    first_frame_url: str | None = None,
    last_frame_url: str | None = None,
    reference_video_url: str | None = None,
    reference_audio_url: str | None = None,
    first_frame_asset_id: str | None = None,
    last_frame_asset_id: str | None = None,
    reference_video_asset_id: str | None = None,
    reference_audio_asset_id: str | None = None,
    reference_image_asset_ids: list[str] | None = None,
) -> dict[str, int]:
    counts = {"image": 0, "video": 0, "audio": 0, "total": 0}
    seen: set[tuple[str, str]] = set()

    def _push(media_type: str | None, *, asset_id: Any = None, url: Any = None) -> None:
        if media_type not in counts:
            return
        asset_key = str(asset_id or "").strip()
        url_key = str(url or "").strip()
        unique_value = asset_key or url_key
        if not unique_value:
            return
        dedupe_key = (media_type, unique_value)
        if dedupe_key in seen:
            return
        seen.add(dedupe_key)
        counts[media_type] += 1
        counts["total"] += 1

    for item in attachments or []:
        media_type = _normalize_video_attachment_type(item.get("asset_type") or item.get("assetType"))
        _push(
            media_type,
            asset_id=item.get("asset_id") or item.get("assetId"),
            url=item.get("url"),
        )

    _push("image", asset_id=first_frame_asset_id, url=first_frame_url)
    _push("image", asset_id=last_frame_asset_id, url=last_frame_url)
    _push("video", asset_id=reference_video_asset_id, url=reference_video_url)
    _push("audio", asset_id=reference_audio_asset_id, url=reference_audio_url)

    for asset_id in reference_image_asset_ids or []:
        _push("image", asset_id=asset_id)

    return counts


def normalize_model_id(model_id: str | None) -> str:
    normalized = (model_id or "").strip().lower()
    if normalized in {"video-kling-v3", "video-kling-v3-omni", "image-kling-v3", "image-kling-v3-omni"}:
        return normalized
    if normalized in {"kling-v2-6", "kling-v1", "kling-v1-6", "kling-v3"}:
        return "video-kling-v3"
    if normalized in {"kling-video-o1", "kling-v3-omni"}:
        return "video-kling-v3-omni"
    if normalized in {"kling-v2-1", "kling-v2", "kling-v3-image"}:
        return "image-kling-v3"
    if normalized in {"kling-image-o1", "kling-v3-omni-image"}:
        return "image-kling-v3-omni"
    if normalized in {
        "video-viduq3-pro",
        "video-vidu-q2",
        "vidu-q2-turbo",
        "image-vidu-q2",
    }:
        return normalized
    if normalized.startswith("viduq3"):
        return "video-viduq3-pro"
    if (
        normalized.startswith("image-vidu") and normalized.endswith("q2")
    ) or normalized.endswith("-turbo-image"):
        return "image-vidu-q2"
    if normalized.startswith("vidu" "q2"):
        if "turbo" in normalized and "image" not in normalized:
            return "vidu-q2-turbo"
        return "video-vidu-q2"
    return normalized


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
    # `full` 是默认兜底的多模态可选参考模式；仅当调用方明显提供了
    # 首尾帧或参考视频时，才推断到更具体的约束型模式。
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
    default_value: Any = None,
    stored_value: Any = None,
) -> bool | None:
    if requested_value is not None:
        return requested_value

    capabilities = get_model_capabilities(model_id, category)
    if not capabilities.get(capability_key, False):
        return None

    if isinstance(default_value, bool):
        return default_value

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
    prompt: str | None = None,
    ratio: str | None,
    resolution: str | None,
    duration: float | int | str | None,
    generation_mode: str | None = None,
    reference_mode: str | None = None,
    first_frame_url: str | None = None,
    last_frame_url: str | None = None,
    reference_video_url: str | None = None,
    reference_audio_url: str | None = None,
    attachments: list[dict[str, Any]] | None = None,
    subjects: list[dict[str, Any]] | None = None,
    multiframe_segments: list[dict[str, Any]] | None = None,
    first_frame_asset_id: str | None = None,
    last_frame_asset_id: str | None = None,
    reference_video_asset_id: str | None = None,
    reference_audio_asset_id: str | None = None,
    reference_image_asset_ids: list[str] | None = None,
    generate_audio: bool | None = None,
    audio_type: str | None = None,
    audio_setting: str | None = None,
    off_peak: bool | None = None,
    watermark: bool | None = None,
) -> dict[str, Any]:
    capabilities = get_model_capabilities(model, "video")
    normalized_ratio = _normalize_ratio(ratio)
    normalized_resolution = _normalize_video_resolution(resolution)
    duration_value = str(int(duration)) if isinstance(duration, (int, float)) else (str(duration).strip() if duration is not None else None)
    mode = (reference_mode or "full").strip() or "full"
    normalized_generation_mode = (generation_mode or "").strip() or None

    supported_ratios = capabilities.get("supported_aspect_ratios") or []
    if normalized_ratio and supported_ratios and normalized_ratio not in supported_ratios:
        raise HTTPException(status_code=400, detail=f"模型 {model} 不支持 {normalized_ratio}")

    supported_resolutions = capabilities.get("supported_resolutions") or []
    if normalized_resolution and supported_resolutions and normalized_resolution not in supported_resolutions:
        raise HTTPException(status_code=400, detail=f"模型 {model} 不支持 {normalized_resolution}")

    supported_durations = capabilities.get("supported_durations") or []
    if duration_value and duration_value != "auto" and supported_durations and duration_value not in supported_durations:
        raise HTTPException(status_code=400, detail=f"模型 {model} 不支持 {duration_value} 秒")

    prompt_max_chars = capabilities.get("prompt_max_chars")
    normalized_prompt = str(prompt or "")
    if prompt_max_chars is not None and len(normalized_prompt) > int(prompt_max_chars):
        raise HTTPException(status_code=400, detail=f"模型 {model} 的提示词最多支持 {prompt_max_chars} 个字符")

    reference_modes = capabilities.get("reference_modes") or ["full"]
    if mode not in reference_modes:
        raise HTTPException(status_code=400, detail=f"模型 {model} 不支持 {mode} 参考模式")

    reference_counts = _collect_video_reference_counts(
        attachments=attachments,
        first_frame_url=first_frame_url,
        last_frame_url=last_frame_url,
        reference_video_url=reference_video_url,
        reference_audio_url=reference_audio_url,
        first_frame_asset_id=first_frame_asset_id,
        last_frame_asset_id=last_frame_asset_id,
        reference_video_asset_id=reference_video_asset_id,
        reference_audio_asset_id=reference_audio_asset_id,
        reference_image_asset_ids=reference_image_asset_ids,
    )

    supported_generation_modes = capabilities.get("supported_generation_modes") or []
    if supported_generation_modes:
        if not normalized_generation_mode:
            if "video_edit" in supported_generation_modes and reference_video_url:
                normalized_generation_mode = "video_edit"
            elif normalize_model_id(model) in {"video-vidu-q2", "vidu-q2-turbo"}:
                normalized_generation_mode = "multiframe"
            elif "reference_subjects" in supported_generation_modes and (reference_image_asset_ids or reference_counts.get("image", 0) > 0):
                normalized_generation_mode = "reference_subjects"
            elif first_frame_url and last_frame_url:
                normalized_generation_mode = "start_end"
            elif first_frame_url:
                normalized_generation_mode = "first_frame"
            else:
                normalized_generation_mode = "text_to_video"
        if normalized_generation_mode not in supported_generation_modes:
            raise HTTPException(status_code=400, detail=f"模型 {model} 不支持 {normalized_generation_mode} 模式")

    # 只有模型能力显式要求首帧时，才做首帧必填校验；`full` 本身不强制依赖首帧/尾帧。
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

    if audio_type and not capabilities.get("supports_audio_type", False):
        raise HTTPException(status_code=400, detail=f"模型 {model} 不支持音频类型拆分")

    normalized_audio_setting = str(audio_setting or "").strip().lower() or None
    if normalized_audio_setting and not capabilities.get("supports_audio_setting", False):
        raise HTTPException(status_code=400, detail=f"模型 {model} 不支持音频设置")
    if normalized_audio_setting and normalized_audio_setting not in {"auto", "origin"}:
        raise HTTPException(status_code=400, detail="audio_setting 仅支持 auto 或 origin")

    if generate_audio is not None and not capabilities.get("supports_generate_audio_toggle", False):
        default_generate_audio = generate_audio is True
        if default_generate_audio is False:
            raise HTTPException(status_code=400, detail=f"模型 {model} 不支持音频开关")

    if off_peak is True and not capabilities.get("supports_off_peak", False):
        raise HTTPException(status_code=400, detail=f"模型 {model} 不支持错峰生成")

    if watermark is False and not capabilities.get("supports_watermark_toggle", False):
        raise HTTPException(status_code=400, detail=f"模型 {model} 不支持自定义水印开关")

    max_reference_images = int(capabilities.get("max_reference_images") or 0)
    max_reference_videos = int(capabilities.get("max_reference_videos") or 0)
    max_reference_audios = int(capabilities.get("max_reference_audios") or 0)
    max_total_attachments = capabilities.get("max_total_attachments")

    if reference_counts["image"] > max_reference_images:
        raise HTTPException(status_code=400, detail=f"模型 {model} 最多支持 {max_reference_images} 个图片参考素材")

    if reference_counts["video"] > max_reference_videos:
        raise HTTPException(status_code=400, detail=f"模型 {model} 最多支持 {max_reference_videos} 个视频参考素材")

    if reference_counts["audio"] > max_reference_audios:
        raise HTTPException(status_code=400, detail=f"模型 {model} 最多支持 {max_reference_audios} 个音频参考素材")

    if max_total_attachments is not None and reference_counts["total"] > int(max_total_attachments):
        raise HTTPException(
            status_code=400,
            detail=f"模型 {model} 的参考素材总数不能超过 {max_total_attachments}",
        )

    normalized_subjects = [item for item in (subjects or []) if isinstance(item, dict)]
    normalized_multiframe_segments = [
        item for item in (multiframe_segments or []) if isinstance(item, dict)
    ]

    if normalized_generation_mode == "text_to_video" and reference_counts["total"] > 0:
        raise HTTPException(status_code=400, detail=f"模型 {model} 的文生视频模式不支持额外参考素材")
    if normalized_generation_mode == "first_frame" and not first_frame_url:
        raise HTTPException(status_code=400, detail=f"模型 {model} 的首帧参考模式需要首帧图片")
    if normalized_generation_mode == "first_frame" and reference_counts["video"] > 0:
        raise HTTPException(status_code=400, detail=f"模型 {model} 的首帧参考模式不支持视频参考")
    if normalized_generation_mode == "first_frame" and reference_counts["audio"] > 0:
        raise HTTPException(status_code=400, detail=f"模型 {model} 的首帧参考模式不支持音频参考")
    if normalized_generation_mode == "start_end" and not (first_frame_url and last_frame_url):
        raise HTTPException(status_code=400, detail=f"模型 {model} 的首尾帧模式需要同时提供首帧和尾帧")
    if normalized_generation_mode == "reference_subjects":
        if not capabilities.get("supports_reference_subjects", False):
            raise HTTPException(status_code=400, detail=f"模型 {model} 不支持主体参考模式")
        if not normalized_subjects and reference_counts["image"] <= 0:
            raise HTTPException(status_code=400, detail=f"模型 {model} 的主体参考模式至少需要 1 张参考图")
        max_subjects = int(capabilities.get("max_subjects") or 0)
        if max_subjects and len(normalized_subjects) > max_subjects:
            raise HTTPException(status_code=400, detail=f"模型 {model} 最多支持 {max_subjects} 个主体")
    if normalized_generation_mode == "multiframe":
        if not capabilities.get("supports_multiframe", False):
            raise HTTPException(status_code=400, detail=f"模型 {model} 不支持智能多帧")
        if not first_frame_url:
            raise HTTPException(status_code=400, detail=f"模型 {model} 的智能多帧模式需要起始图")
        if len(normalized_multiframe_segments) < 2:
            raise HTTPException(status_code=400, detail=f"模型 {model} 的智能多帧模式至少需要 2 个关键帧")
        max_multiframe_segments = int(capabilities.get("max_multiframe_segments") or 0)
        if max_multiframe_segments and len(normalized_multiframe_segments) > max_multiframe_segments:
            raise HTTPException(status_code=400, detail=f"模型 {model} 的关键帧数量不能超过 {max_multiframe_segments}")
    if normalized_generation_mode == "video_edit":
        if not capabilities.get("supports_video_edit", False):
            raise HTTPException(status_code=400, detail=f"模型 {model} 不支持视频编辑")
        if not reference_video_url:
            raise HTTPException(status_code=400, detail=f"模型 {model} 的视频编辑模式需要待编辑视频")
        if first_frame_url or last_frame_url:
            raise HTTPException(status_code=400, detail=f"模型 {model} 的视频编辑模式不支持首尾帧字段")
        if reference_counts["audio"] > 0:
            raise HTTPException(status_code=400, detail=f"模型 {model} 的视频编辑模式不支持音频参考")

    return {
        "model": model,
        "capabilities": capabilities,
        "ratio": normalized_ratio,
        "resolution": normalized_resolution,
        "duration": duration_value,
        "generation_mode": normalized_generation_mode,
        "reference_mode": mode,
        "reference_counts": reference_counts,
        "audio_setting": normalized_audio_setting,
    }
