import asyncio
import base64
import ipaddress
import mimetypes
import time
from pathlib import Path
from urllib.parse import urlsplit

import httpx

from app.config import settings
from app.services.media_storage import resolve_upload_path


def _log(msg: str):
    print(f"[VIDEO_GEN] {msg}")


class VideoGenService:
    def __init__(self):
        self.video_task_max_wait_seconds = max(int(settings.VIDEO_TASK_MAX_WAIT_SECONDS), 1)
        self.video_task_poll_interval_seconds = max(int(settings.VIDEO_TASK_POLL_INTERVAL_SECONDS), 1)

    def _resolve_polling_seconds(
        self,
        max_wait: int | None = None,
        poll_interval: int | None = None,
    ) -> tuple[int, int]:
        resolved_max_wait = (
            self.video_task_max_wait_seconds if max_wait is None else max(int(max_wait), 1)
        )
        resolved_poll_interval = (
            self.video_task_poll_interval_seconds
            if poll_interval is None
            else max(int(poll_interval), 1)
        )
        return resolved_max_wait, resolved_poll_interval

    def _headers(self, api_key: str) -> dict[str, str]:
        return {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }

    def _is_official_vidu_base_url(self, base_url: str) -> bool:
        hostname = (urlsplit(base_url).hostname or "").strip().lower()
        return hostname in {"api.vidu.cn", "www.api.vidu.cn"}

    def _vidu_headers(self, api_key: str, base_url: str) -> dict[str, str]:
        auth_scheme = "Token" if self._is_official_vidu_base_url(base_url) else "Bearer"
        return {
            "Authorization": f"{auth_scheme} {api_key}",
            "Content-Type": "application/json",
        }

    def _vidu_api_url(self, base_url: str, path: str) -> str:
        prefix = "" if self._is_official_vidu_base_url(base_url) else "/vidu"
        return f"{base_url.rstrip('/')}{prefix}{path}"

    def _normalize_kling_model(self, model: str) -> str:
        normalized = (model or "").strip().lower()
        if normalized in {"video-kling-v3", "video-kling-v3-omni"}:
            return normalized
        if normalized in {"kling-v2-6", "kling-v1", "kling-v1-6", "kling-v3"}:
            return "video-kling-v3"
        if normalized in {"kling-video-o1", "kling-v3-omni"}:
            return "video-kling-v3-omni"
        return normalized

    def _is_vidu_model(self, model: str) -> bool:
        normalized = str(model or "").strip().lower()
        return normalized.startswith("video-vidu") or normalized.startswith("vidu")

    def _is_seedance_model(self, model: str) -> bool:
        return model.startswith("doubao-seedance")

    def _is_happyhorse_model(self, model: str) -> bool:
        return model in {
            "happyhorse-1.0-t2v",
            "happyhorse-1.0-i2v",
            "happyhorse-1.0-r2v",
        }

    def _get_kling_route_config(
        self,
        model: str,
        *,
        image_count: int = 0,
        has_reference_video: bool = False,
        reference_mode: str | None = None,
    ) -> dict[str, str] | None:
        normalized_model = self._normalize_kling_model(model)
        if normalized_model == "video-kling-v3-omni":
            return {
                "route": "omni-video",
                "model_name": "video-kling-v3-omni",
                "submit_path": "/kling/v1/videos/omni-video",
                "query_path": "/kling/v1/videos/omni-video/{task_id}",
                "default_mode": "pro",
                "task_label": "Kling omni-video",
            }
        if normalized_model == "video-kling-v3":
            normalized_reference_mode = str(reference_mode or "").strip()
            if has_reference_video or normalized_reference_mode == "video_ref":
                raise ValueError("video-kling-v3 不支持参考视频驱动；请改用 video-kling-v3-omni")
            if image_count >= 2:
                return {
                    "route": "multi-image2video",
                    "model_name": "video-kling-v3",
                    "submit_path": "/kling/v1/videos/multi-image2video",
                    "query_path": "/kling/v1/videos/multi-image2video/{task_id}",
                    "default_mode": "std",
                    "task_label": "Kling multi-image2video",
                }
            if image_count >= 1 or normalized_reference_mode == "first_frame":
                return {
                    "route": "image2video",
                    "model_name": "video-kling-v3",
                    "submit_path": "/kling/v1/videos/image2video",
                    "query_path": "/kling/v1/videos/image2video/{task_id}",
                    "default_mode": "std",
                    "task_label": "Kling image2video",
                }
            return {
                "route": "text2video",
                "model_name": "video-kling-v3",
                "submit_path": "/kling/v1/videos/text2video",
                "query_path": "/kling/v1/videos/text2video/{task_id}",
                "default_mode": "pro",
                "task_label": "Kling text2video",
            }
        return None

    def _is_kling_model(self, model: str) -> bool:
        return self._get_kling_route_config(model) is not None

    def _normalize_kling_mode(self, value: str | None, *, default: str) -> str:
        normalized = str(value or "").strip().lower()
        if normalized in {"std", "pro"}:
            return normalized
        return default

    def _normalize_kling_duration(self, value: float | str | None, *, default: str = "5") -> str:
        if value is None:
            return default
        if isinstance(value, (int, float)):
            return str(int(value))
        normalized = str(value).strip()
        if not normalized or normalized == "auto":
            return default
        try:
            return str(int(float(normalized)))
        except ValueError:
            return default

    def _collect_kling_image_urls(
        self,
        *,
        image_url: str | None = None,
        first_frame_url: str | None = None,
        last_frame_url: str | None = None,
        attachments: list[dict] | None = None,
    ) -> list[str]:
        urls: list[str] = []
        seen: set[str] = set()

        def _push(url: str | None) -> None:
            normalized = str(url or "").strip()
            if not normalized or normalized in seen:
                return
            seen.add(normalized)
            urls.append(normalized)

        _push(image_url)
        _push(first_frame_url)
        _push(last_frame_url)
        for attachment in attachments or []:
            asset_type = str(
                attachment.get("asset_type") or attachment.get("assetType") or ""
            ).strip().lower()
            if asset_type != "image":
                continue
            _push(attachment.get("url"))

        return urls

    def _is_cos_signed_url(self, url: str) -> bool:
        if not url:
            return False
        return "X-Tos-Algorithm" in url or "X-Tos-Credential" in url

    def _is_absolute_url(self, url: str) -> bool:
        return url.startswith("http://") or url.startswith("https://")

    def _is_data_uri(self, url: str) -> bool:
        return url.startswith("data:")

    def _split_url(self, url: str):
        try:
            return urlsplit(url)
        except ValueError:
            return None

    def _is_private_hostname(self, hostname: str | None) -> bool:
        if not hostname:
            return False

        normalized = hostname.strip().strip("[]").lower()
        if normalized in {"localhost", "127.0.0.1", "0.0.0.0", "::1"}:
            return True
        if normalized.endswith(".local"):
            return True

        try:
            ip = ipaddress.ip_address(normalized)
        except ValueError:
            return False

        return ip.is_private or ip.is_loopback or ip.is_link_local

    def _get_public_upload_base_url(self) -> str | None:
        public_base_url = settings.PUBLIC_BASE_URL.strip()
        if not public_base_url:
            return None

        parsed = self._split_url(public_base_url)
        if parsed and self._is_private_hostname(parsed.hostname):
            return None
        return public_base_url.rstrip("/")

    def _extract_local_upload_path(self, url: str) -> str | None:
        if not url:
            return None

        if url.startswith("/uploads/"):
            return url

        if not self._is_absolute_url(url):
            return None

        parsed = self._split_url(url)
        if not parsed or not parsed.path.startswith("/uploads/"):
            return None
        if not self._is_private_hostname(parsed.hostname):
            return None
        return parsed.path

    def _build_public_upload_url(self, url: str) -> str:
        public_base_url = self._get_public_upload_base_url()
        if not public_base_url:
            raise ValueError(
                "当前资源是本地 / 私网托管文件，但未配置外网可访问的 PUBLIC_BASE_URL，外部视频模型无法访问该资源"
            )
        return f"{public_base_url}{url}"

    def _build_data_uri(self, data: bytes, content_type: str) -> str:
        encoded = base64.b64encode(data).decode("ascii")
        return f"data:{content_type};base64,{encoded}"

    def _resolve_local_upload_path(self, url: str) -> str:
        return str(resolve_upload_path(url))

    def _guess_image_content_type(self, path_or_url: str) -> str:
        guessed_type, _ = mimetypes.guess_type(path_or_url)
        return guessed_type or "image/jpeg"

    def _describe_external_image(self, value: str) -> str:
        if self._is_data_uri(value):
            return "data-uri"
        return value

    def _normalize_happyhorse_duration(self, duration: float | str) -> int | float:
        if isinstance(duration, str):
            raw = duration.strip().lower()
            if not raw or raw == "auto":
                return 5
            return int(float(raw))
        return int(duration)

    def _normalize_vidu_duration(self, duration: float | int | str) -> int:
        if isinstance(duration, str):
            raw = duration.strip().lower()
            if not raw or raw == "auto":
                return 5
            return int(float(raw))
        return int(duration)

    def _normalize_seedance_duration(self, duration: float | int | str) -> int:
        if isinstance(duration, str):
            raw = duration.strip().lower()
            if not raw or raw == "auto":
                return 5
            return int(float(raw))
        return int(duration)

    def _get_nested_value(self, data, path: str):
        current = data
        for part in path.split("."):
            if isinstance(current, list):
                if not part.isdigit():
                    return None
                index = int(part)
                if index >= len(current):
                    return None
                current = current[index]
                continue
            if not isinstance(current, dict):
                return None
            if part not in current:
                return None
            current = current[part]
        return current

    def _pick_nested_value(self, data, paths: list[str]):
        for path in paths:
            value = self._get_nested_value(data, path)
            if value not in (None, "", [], {}):
                return value
        return None

    def _normalize_task_status(self, status) -> str:
        return str(status or "").strip().lower()

    def _extract_url_like_value(self, value, candidate_keys: tuple[str, ...]) -> str | None:
        if isinstance(value, str):
            normalized = value.strip()
            if normalized.startswith(("http://", "https://")):
                return normalized
            return None

        if isinstance(value, list):
            for item in value:
                extracted = self._extract_url_like_value(item, candidate_keys)
                if extracted:
                    return extracted
            return None

        if isinstance(value, dict):
            for key in candidate_keys:
                if key in value:
                    extracted = self._extract_url_like_value(value.get(key), candidate_keys)
                    if extracted:
                        return extracted
            for nested_value in value.values():
                extracted = self._extract_url_like_value(nested_value, candidate_keys)
                if extracted:
                    return extracted
        return None

    def _coerce_media_url(self, primary_value, fallback_values: list) -> str | None:
        candidate_keys = (
            "video_url",
            "url",
            "download_url",
            "file_url",
            "media_url",
            "resource_url",
            "src",
            "play_url",
        )
        extracted = self._extract_url_like_value(primary_value, candidate_keys)
        if extracted:
            return extracted
        for fallback in fallback_values:
            extracted = self._extract_url_like_value(fallback, candidate_keys)
            if extracted:
                return extracted
        return None

    def _coerce_thumbnail_url(self, primary_value, fallback_values: list) -> str | None:
        candidate_keys = (
            "thumbnail_url",
            "cover_url",
            "cover_image_url",
            "poster_url",
            "poster",
            "snapshot_url",
            "url",
        )
        extracted = self._extract_url_like_value(primary_value, candidate_keys)
        if extracted:
            return extracted
        for fallback in fallback_values:
            extracted = self._extract_url_like_value(fallback, candidate_keys)
            if extracted:
                return extracted
        return None

    def _extract_video_task_payload(self, data) -> dict[str, str | int | float | None]:
        url = self._pick_nested_value(
            data,
            [
                "output.video_url",
                "output.url",
                "output.watermark_video_url",
                "output.video.url",
                "output.result.video_url",
                "output.result.url",
                "data.output.video_url",
                "data.output.url",
                "data.output.watermark_video_url",
                "data.output.video.url",
                "data.video_url",
                "data.url",
                "data.result.video_url",
                "data.result.url",
                "data.result.video.url",
                "result.video_url",
                "result.url",
                "result.video.url",
                "video_url",
                "url",
                "task_result.video_url",
                "task_result.url",
                "data.task_result.video_url",
                "data.task_result.url",
                "output.task_result.video_url",
                "output.task_result.url",
                "output.result.videos.0.video_url",
                "output.result.videos.0.url",
                "data.output.result.videos.0.video_url",
                "data.output.result.videos.0.url",
                "data.result.videos.0.video_url",
                "data.result.videos.0.url",
                "result.videos.0.video_url",
                "result.videos.0.url",
                "output.video_urls.0",
                "data.output.video_urls.0",
                "data.video_urls.0",
                "result.video_urls.0",
                "video_urls.0",
                "output.file_url",
                "data.output.file_url",
                "data.file_url",
                "result.file_url",
                "file_url",
                "output.media_url",
                "data.output.media_url",
                "data.media_url",
                "result.media_url",
                "media_url",
                "creations.0.url",
                "creations.0.video_url",
                "data.0.url",
                "data.0.video_url",
                "data.0.video.url",
                "outputs.0.video_url",
                "outputs.0.url",
                "outputs.0.video.url",
                "outputs.0",
            ],
        )
        thumbnail_url = self._pick_nested_value(
            data,
            [
                "output.thumbnail_url",
                "output.cover_url",
                "output.cover_image_url",
                "output.video.thumbnail_url",
                "output.video.cover_url",
                "data.output.thumbnail_url",
                "data.output.cover_url",
                "data.thumbnail_url",
                "data.cover_url",
                "data.result.thumbnail_url",
                "data.result.cover_url",
                "data.result.video.thumbnail_url",
                "data.result.video.cover_url",
                "result.thumbnail_url",
                "result.cover_url",
                "result.video.thumbnail_url",
                "result.video.cover_url",
                "task_result.thumbnail_url",
                "task_result.cover_url",
                "data.task_result.thumbnail_url",
                "data.task_result.cover_url",
                "output.task_result.thumbnail_url",
                "output.task_result.cover_url",
                "output.result.videos.0.thumbnail_url",
                "output.result.videos.0.cover_url",
                "data.output.result.videos.0.thumbnail_url",
                "data.output.result.videos.0.cover_url",
                "data.result.videos.0.thumbnail_url",
                "data.result.videos.0.cover_url",
                "result.videos.0.thumbnail_url",
                "result.videos.0.cover_url",
                "thumbnail_url",
                "cover_url",
                "creations.0.thumbnail_url",
                "creations.0.cover_url",
                "data.0.thumbnail_url",
                "data.0.cover_url",
            ],
        )
        duration = self._pick_nested_value(
            data,
            [
                "usage.output_video_duration",
                "usage.duration",
                "output.output_video_duration",
                "output.duration",
                "data.usage.output_video_duration",
                "data.usage.duration",
                "data.output.output_video_duration",
                "data.output.duration",
                "data.duration",
                "result.duration",
                "result.video.duration",
                "data.result.duration",
                "task_result.duration",
                "task_result.video_duration",
                "data.task_result.duration",
                "data.task_result.video_duration",
                "output.task_result.duration",
                "output.task_result.video_duration",
                "output.result.videos.0.duration",
                "data.output.result.videos.0.duration",
                "data.result.videos.0.duration",
                "result.videos.0.duration",
                "creations.0.duration",
                "data.0.duration",
                "duration",
            ],
        )
        task_id = self._pick_nested_value(
            data,
            [
                "output.task_id",
                "data.output.task_id",
                "data.task_id",
                "task_id",
                "output.id",
                "data.id",
                "id",
            ],
        )
        status = self._pick_nested_value(
            data,
            [
                "output.task_status",
                "output.status",
                "data.output.task_status",
                "data.output.status",
                "data.task_status",
                "data.status",
                "task_status",
                "status",
                "state",
                "task_result.status",
                "data.task_result.status",
                "output.task_result.status",
            ],
        )
        error = self._pick_nested_value(
            data,
            [
                "output.message",
                "output.error.message",
                "output.error.detail",
                "output.error",
                "data.output.message",
                "data.output.error.message",
                "data.output.error.detail",
                "data.output.error",
                "data.message",
                "data.error.message",
                "data.error.detail",
                "data.error.raw_message",
                "data.error",
                "task_result.message",
                "task_result.error.message",
                "task_result.error.detail",
                "task_result.error",
                "data.task_result.message",
                "data.task_result.error.message",
                "data.task_result.error.detail",
                "data.task_result.error",
                "output.task_result.message",
                "output.task_result.error.message",
                "output.task_result.error.detail",
                "output.task_result.error",
                "message",
                "error.message",
                "error.detail",
                "error.raw_message",
                "error",
                "err_msg",
            ],
        )
        if isinstance(error, dict):
            error = self._pick_nested_value(error, ["message", "detail", "raw_message"]) or str(error)
        url = self._coerce_media_url(
            url,
            [
                self._get_nested_value(data, "output"),
                self._get_nested_value(data, "data.output"),
                self._get_nested_value(data, "task_result"),
                self._get_nested_value(data, "data.task_result"),
                self._get_nested_value(data, "output.task_result"),
                self._get_nested_value(data, "result"),
                self._get_nested_value(data, "data.result"),
                self._get_nested_value(data, "outputs"),
                self._get_nested_value(data, "data"),
                data,
            ],
        )
        thumbnail_url = self._coerce_thumbnail_url(
            thumbnail_url,
            [
                self._get_nested_value(data, "output"),
                self._get_nested_value(data, "data.output"),
                self._get_nested_value(data, "task_result"),
                self._get_nested_value(data, "data.task_result"),
                self._get_nested_value(data, "output.task_result"),
                self._get_nested_value(data, "result"),
                self._get_nested_value(data, "data.result"),
                self._get_nested_value(data, "outputs"),
                self._get_nested_value(data, "data"),
                data,
            ],
        )
        if task_id is not None and not isinstance(task_id, str):
            task_id = str(task_id)
        if error is not None and not isinstance(error, str):
            error = str(error)
        return {
            "url": url,
            "thumbnail_url": thumbnail_url,
            "duration": duration,
            "task_id": task_id,
            "status": self._normalize_task_status(status),
            "error": error,
        }

    def _normalize_happyhorse_resolution(self, resolution: str | None) -> str:
        resolution_map = {
            "720p": "720P",
            "1080p": "1080P",
            "4k": "4K",
        }
        if not resolution:
            return "1080P"
        return resolution_map.get(resolution.lower(), resolution)

    def _happyhorse_headers(self, api_key: str) -> dict[str, str]:
        return {
            **self._headers(api_key),
            "X-DashScope-Async": "enable",
        }

    def _collect_happyhorse_reference_images(
        self,
        *,
        first_frame_url: str | None = None,
        attachments: list[dict] | None = None,
    ) -> list[str]:
        urls: list[str] = []
        seen: set[str] = set()

        def _push(url: str | None) -> None:
            normalized = str(url or "").strip()
            if not normalized or normalized in seen:
                return
            seen.add(normalized)
            urls.append(normalized)

        _push(first_frame_url)
        for attachment in attachments or []:
            asset_type = str(
                attachment.get("asset_type") or attachment.get("assetType") or ""
            ).strip().lower()
            role = str(attachment.get("role") or "").strip().lower()
            if asset_type != "image":
                continue
            if role and role not in {"first_frame", "reference_image"}:
                continue
            _push(attachment.get("url"))

        return urls

    async def _post_happyhorse_task(
        self,
        client: httpx.AsyncClient,
        *,
        base_url: str,
        api_key: str,
        payload: dict,
        model: str,
    ) -> dict:
        endpoint = "/happyhorse/v1/services/aigc/video-generation/video-synthesis"
        try:
            resp = await client.post(
                f"{base_url.rstrip('/')}{endpoint}",
                headers=self._happyhorse_headers(api_key),
                json=payload,
            )
            resp.raise_for_status()
            return resp.json()
        except httpx.HTTPStatusError as exc:
            raise Exception(
                f"{model} 请求失败: endpoint={endpoint}, message={exc.response.text}"
            ) from exc

    async def _post_video_generation_task(
        self,
        client: httpx.AsyncClient,
        *,
        base_url: str,
        api_key: str,
        payload: dict,
        model: str,
    ) -> dict:
        endpoints = [
            "/v1/video/generations",
            "/v1/videos/generations",
        ]
        headers = self._headers(api_key)
        last_probe_error: str | None = None

        for endpoint in endpoints:
            try:
                resp = await client.post(
                    f"{base_url.rstrip('/')}{endpoint}",
                    headers=headers,
                    json=payload,
                )
                if resp.status_code in {404, 405}:
                    last_probe_error = (
                        f"endpoint={endpoint}, status={resp.status_code}, body={resp.text}"
                    )
                    continue
                resp.raise_for_status()
                return resp.json()
            except httpx.HTTPStatusError as exc:
                raise Exception(
                    f"{model} 请求失败: endpoint={endpoint}, message={exc.response.text}"
                ) from exc

        raise Exception(
            f"{model} 请求失败: 所有视频生成端点均不可用，"
            f"tried={', '.join(endpoints)}, last_error={last_probe_error or 'unknown'}"
        )

    def _prepare_external_media_url(self, url: str, media_label: str) -> str:
        if not url:
            raise ValueError(f"{media_label}地址不能为空")

        local_upload_path = self._extract_local_upload_path(url)
        if local_upload_path:
            public_url = self._build_public_upload_url(local_upload_path)
            _log(f"Using PUBLIC_BASE_URL for local {media_label}: {public_url}")
            return public_url

        if self._is_absolute_url(url) or self._is_cos_signed_url(url):
            return url

        if url.startswith("/uploads/"):
            return self._build_public_upload_url(url)

        raise ValueError(f"不支持的{media_label}地址格式: {url}")

    async def _download_image_as_data_uri(
        self,
        url: str,
        client: httpx.AsyncClient,
    ) -> str:
        _log(f"Processing image URL: {url[:100]}...")

        _log("Downloading image for external video provider...")
        try:
            resp = await client.get(url)
            resp.raise_for_status()
            image_data = resp.content
            _log(f"Image downloaded successfully, size: {len(image_data)} bytes")
        except Exception as e:
            _log(f"Failed to download image: {e}")
            raise

        content_type = resp.headers.get("content-type") or self._guess_image_content_type(url)
        data_uri = self._build_data_uri(image_data, content_type)
        _log("Image converted to base64 data URI for external video provider")
        return data_uri

    def _read_local_image_as_data_uri(self, url: str) -> str:
        file_path = self._resolve_local_upload_path(url)
        if not Path(file_path).exists():
            raise ValueError(f"本地图片不存在，无法转换为外部可访问格式: {url}")

        with open(file_path, "rb") as file:
            image_data = file.read()

        content_type = self._guess_image_content_type(file_path)
        _log(f"Local image converted to base64 data URI: {url}")
        return self._build_data_uri(image_data, content_type)

    async def _prepare_external_image_url(
        self,
        url: str,
        client: httpx.AsyncClient,
        *,
        allow_local_data_uri_fallback: bool = True,
    ) -> str:
        if not url:
            raise ValueError("图片地址不能为空")

        if self._is_data_uri(url):
            return url

        local_upload_path = self._extract_local_upload_path(url)
        if local_upload_path:
            public_base_url = self._get_public_upload_base_url()
            if public_base_url:
                public_url = f"{public_base_url}{local_upload_path}"
                _log(f"Using PUBLIC_BASE_URL for local image: {public_url}")
                return public_url
            if allow_local_data_uri_fallback:
                return self._read_local_image_as_data_uri(local_upload_path)
            raise ValueError(
                "当前图片是本地 / 私网托管资源，且未配置外网可访问的 PUBLIC_BASE_URL，外部视频模型无法访问该图片"
            )

        if self._is_cos_signed_url(url):
            return await self._download_image_as_data_uri(url, client)

        if self._is_absolute_url(url):
            return url

        if url.startswith("/uploads/"):
            public_base_url = self._get_public_upload_base_url()
            if public_base_url:
                public_url = f"{public_base_url}{url}"
                _log(f"Using PUBLIC_BASE_URL for local image: {public_url}")
                return public_url
            if allow_local_data_uri_fallback:
                return self._read_local_image_as_data_uri(url)
            raise ValueError(
                "当前图片是本地 / 私网托管资源，且未配置外网可访问的 PUBLIC_BASE_URL，外部视频模型无法访问该图片"
            )

        raise ValueError(f"不支持的图片地址格式: {url}")

    async def _prepare_external_image_urls(
        self,
        client: httpx.AsyncClient,
        *urls: str | None,
        allow_local_data_uri_fallback: bool = True,
    ) -> list[str]:
        prepared_urls: list[str] = []
        for url in urls:
            if not url:
                continue
            prepared_urls.append(
                await self._prepare_external_image_url(
                    url,
                    client,
                    allow_local_data_uri_fallback=allow_local_data_uri_fallback,
                )
            )
        return prepared_urls

    def _normalize_seedance_attachment(self, attachment: dict | None) -> dict | None:
        if not isinstance(attachment, dict):
            return None
        url = str(attachment.get("url") or "").strip()
        asset_type = str(attachment.get("asset_type") or "").strip()
        if not url or asset_type not in {"image", "video", "audio"}:
            return None
        return {
            "asset_id": str(attachment.get("asset_id") or "").strip() or None,
            "asset_type": asset_type,
            "asset_name": str(attachment.get("asset_name") or "").strip() or None,
            "url": url,
            "role": str(attachment.get("role") or "").strip() or None,
            "source": str(attachment.get("source") or "").strip() or None,
        }

    def _append_unique_seedance_attachment(
        self,
        target: list[dict],
        attachment: dict | None,
    ) -> None:
        normalized = self._normalize_seedance_attachment(attachment)
        if not normalized:
            return
        key = (
            normalized.get("asset_id")
            or f"{normalized['asset_type']}:{normalized['url']}"
        )
        for index, current in enumerate(target):
            current_key = current.get("asset_id") or f"{current['asset_type']}:{current['url']}"
            if current_key != key:
                continue
            merged = dict(current)
            for merge_key, merge_value in normalized.items():
                if merge_value not in (None, ""):
                    merged[merge_key] = merge_value
            target[index] = merged
            return
        target.append(normalized)

    def _build_seedance_attachment_pool(
        self,
        *,
        attachments: list[dict] | None,
        reference_mode: str | None,
        image_url: str | None,
        first_frame_url: str | None,
        last_frame_url: str | None,
        reference_video_url: str | None,
        reference_audio_url: str | None,
        first_frame_asset_id: str | None = None,
        last_frame_asset_id: str | None = None,
        reference_video_asset_id: str | None = None,
        reference_audio_asset_id: str | None = None,
        reference_image_asset_ids: list[str] | None = None,
    ) -> list[dict]:
        pool: list[dict] = []
        for attachment in attachments or []:
            self._append_unique_seedance_attachment(pool, attachment)

        role_by_asset_id: dict[str, str] = {}
        if first_frame_asset_id:
            role_by_asset_id[str(first_frame_asset_id)] = "first_frame"
        if last_frame_asset_id:
            role_by_asset_id[str(last_frame_asset_id)] = "last_frame"
        if reference_video_asset_id:
            role_by_asset_id[str(reference_video_asset_id)] = "reference_video"
        if reference_audio_asset_id:
            role_by_asset_id[str(reference_audio_asset_id)] = "reference_audio"
        for asset_id in reference_image_asset_ids or []:
            normalized_asset_id = str(asset_id or "").strip()
            if normalized_asset_id and normalized_asset_id not in role_by_asset_id:
                role_by_asset_id[normalized_asset_id] = "reference_image"

        if role_by_asset_id:
            for index, attachment in enumerate(pool):
                asset_id = str(attachment.get("asset_id") or "").strip()
                forced_role = role_by_asset_id.get(asset_id)
                if not forced_role:
                    continue
                updated_attachment = dict(attachment)
                updated_attachment["role"] = forced_role
                pool[index] = updated_attachment

        normalized_reference_mode = (reference_mode or "full").strip() or "full"
        image_role_priority = {
            "first_frame": 0,
            "last_frame": 1,
            "reference_image": 2,
        }

        if normalized_reference_mode == "video_ref":
            legacy_image_candidates = [
                {"asset_type": "image", "url": first_frame_url or image_url, "role": "first_frame", "asset_name": "首帧参考"},
                {"asset_type": "image", "url": last_frame_url, "role": "last_frame", "asset_name": "尾帧参考"},
            ]
        elif normalized_reference_mode == "first_frame":
            legacy_image_candidates = [
                {"asset_type": "image", "url": first_frame_url or image_url, "role": "first_frame", "asset_name": "首帧参考"},
            ]
        elif normalized_reference_mode == "last_frame":
            legacy_image_candidates = [
                {"asset_type": "image", "url": last_frame_url, "role": "last_frame", "asset_name": "尾帧参考"},
            ]
        else:
            legacy_image_candidates = [
                {"asset_type": "image", "url": image_url, "role": "reference_image", "asset_name": "参考图片"},
                {"asset_type": "image", "url": first_frame_url, "role": "first_frame", "asset_name": "首帧参考"},
                {"asset_type": "image", "url": last_frame_url, "role": "last_frame", "asset_name": "尾帧参考"},
            ]

        for attachment in legacy_image_candidates:
            self._append_unique_seedance_attachment(pool, attachment)

        if normalized_reference_mode == "full":
            self._append_unique_seedance_attachment(
                pool,
                {
                    "asset_type": "video",
                    "url": reference_video_url,
                    "role": "reference_video",
                    "asset_name": "参考视频",
                },
            )
            self._append_unique_seedance_attachment(
                pool,
                {
                    "asset_type": "audio",
                    "url": reference_audio_url,
                    "role": "reference_audio",
                    "asset_name": "参考音频",
                },
            )

        images: list[dict] = []
        videos: list[dict] = []
        audios: list[dict] = []
        for attachment in pool:
            asset_type = attachment.get("asset_type")
            if asset_type == "image":
                images.append(attachment)
            elif asset_type == "video" and normalized_reference_mode == "full":
                videos.append(attachment)
            elif asset_type == "audio" and normalized_reference_mode == "full":
                audios.append(attachment)

        images.sort(key=lambda item: image_role_priority.get(item.get("role") or "", 99))
        return [*images, *videos, *audios]

    def _rewrite_prompt_mentions_to_seedance_tokens(
        self,
        prompt: str,
        mentions: list[dict] | None,
        token_by_asset_id: dict[str, str],
    ) -> str:
        if not mentions:
            return prompt

        normalized_mentions: list[dict] = []
        for mention in mentions:
            if not isinstance(mention, dict):
                continue
            display_text = str(mention.get("display_text") or "").strip()
            asset_id = str(mention.get("asset_id") or "").strip()
            token = token_by_asset_id.get(asset_id)
            if not display_text or not token:
                continue
            normalized_mentions.append(
                {
                    "display_text": display_text,
                    "token": token,
                    "start": mention.get("start"),
                    "end": mention.get("end"),
                }
            )

        ranged_mentions = [
            item for item in normalized_mentions
            if isinstance(item.get("start"), int) and isinstance(item.get("end"), int)
        ]
        if ranged_mentions:
            ranged_mentions.sort(key=lambda item: item["start"])
            parts: list[str] = []
            cursor = 0
            for item in ranged_mentions:
                start = max(int(item["start"]), 0)
                end = max(int(item["end"]), start)
                if start < cursor or start > len(prompt):
                    continue
                parts.append(prompt[cursor:start])
                parts.append(item["token"])
                cursor = min(end, len(prompt))
            parts.append(prompt[cursor:])
            return "".join(parts)

        resolved_prompt = prompt
        for item in sorted(normalized_mentions, key=lambda current: len(current["display_text"]), reverse=True):
            resolved_prompt = resolved_prompt.replace(item["display_text"], item["token"])
        return resolved_prompt

    def _build_seedance_prompt_and_content(
        self,
        *,
        prompt: str,
        attachments: list[dict] | None,
        mentions: list[dict] | None,
        reference_mode: str | None,
        image_url: str | None,
        first_frame_url: str | None,
        last_frame_url: str | None,
        reference_video_url: str | None,
        reference_audio_url: str | None,
        first_frame_asset_id: str | None = None,
        last_frame_asset_id: str | None = None,
        reference_video_asset_id: str | None = None,
        reference_audio_asset_id: str | None = None,
        reference_image_asset_ids: list[str] | None = None,
    ) -> tuple[str, list[dict], list[dict]]:
        final_attachments = self._build_seedance_attachment_pool(
            attachments=attachments,
            reference_mode=reference_mode,
            image_url=image_url,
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

        token_counters = {"image": 0, "video": 0, "audio": 0}
        token_prefix = {"image": "图片", "video": "视频", "audio": "音频"}
        token_by_asset_id: dict[str, str] = {}
        asset_bindings: list[dict] = []
        content: list[dict] = []

        for attachment in final_attachments:
            asset_type = attachment["asset_type"]
            token_counters[asset_type] += 1
            resolved_token = f"{token_prefix[asset_type]}{token_counters[asset_type]}"
            asset_id = attachment.get("asset_id")
            if asset_id:
                token_by_asset_id[asset_id] = resolved_token

            asset_bindings.append(
                {
                    "asset_id": asset_id,
                    "asset_type": asset_type,
                    "asset_name": attachment.get("asset_name"),
                    "url": attachment.get("url"),
                    "role": attachment.get("role"),
                    "source": attachment.get("source"),
                    "resolved_token": resolved_token,
                }
            )

        resolved_prompt = self._rewrite_prompt_mentions_to_seedance_tokens(
            prompt,
            mentions,
            token_by_asset_id,
        )
        content.append({"type": "text", "text": resolved_prompt})

        for attachment in final_attachments:
            if attachment["asset_type"] == "image":
                content.append(
                    {
                        "type": "image_url",
                        "image_url": {"url": attachment["url"]},
                        "role": "reference_image",
                    }
                )
            elif attachment["asset_type"] == "video":
                content.append(
                    {
                        "type": "video_url",
                        "video_url": {"url": attachment["url"]},
                        "role": "reference_video",
                    }
                )
            elif attachment["asset_type"] == "audio":
                content.append(
                    {
                        "type": "audio_url",
                        "audio_url": {"url": attachment["url"]},
                        "role": "reference_audio",
                    }
                )

        return resolved_prompt, content, asset_bindings

    async def _poll_vidu_task(
        self,
        task_id: str,
        api_key: str,
        base_url: str,
        max_wait: int | None = None,
        poll_interval: int | None = None,
    ) -> dict:
        """轮询 Vidu 任务直到完成或超时"""
        max_wait, poll_interval = self._resolve_polling_seconds(max_wait, poll_interval)
        _log(f"Starting to poll Vidu task: {task_id}")
        async with httpx.AsyncClient(timeout=180.0) as client:
            start_time = time.time()
            while time.time() - start_time < max_wait:
                resp = await client.get(
                    self._vidu_api_url(base_url, f"/ent/v2/tasks/{task_id}/creations"),
                    headers=self._vidu_headers(api_key, base_url),
                )
                resp.raise_for_status()
                data = resp.json()
                parsed = self._extract_video_task_payload(data)
                state = parsed["status"]
                _log(f"Vidu task {task_id} state: {state}")

                if state in {"success", "succeeded", "completed"} or (parsed["url"] and not state):
                    return {
                        "url": parsed["url"] or "",
                        "thumbnail_url": parsed["thumbnail_url"] or "",
                        "duration": parsed["duration"],
                    }

                if state in {"failed", "error", "canceled", "cancelled", "unknown"}:
                    error = parsed["error"] or "Vidu generation failed"
                    raise Exception(f"Vidu task failed: {error}")

                await asyncio.sleep(poll_interval)

            raise Exception(f"Vidu task timeout after {max_wait}s")

    async def _poll_seedance_task(
        self,
        task_id: str,
        api_key: str,
        base_url: str,
        max_wait: int | None = None,
        poll_interval: int | None = None,
    ) -> dict:
        max_wait, poll_interval = self._resolve_polling_seconds(max_wait, poll_interval)
        _log(f"Starting to poll Seedance task: {task_id}")
        async with httpx.AsyncClient(timeout=180.0) as client:
            start_time = time.time()
            while time.time() - start_time < max_wait:
                resp = await client.get(
                    f"{base_url.rstrip('/')}/volc/api/v3/contents/generations/tasks/{task_id}",
                    headers=self._headers(api_key),
                )
                resp.raise_for_status()
                data = resp.json()

                task_data = data.get("data", data)
                status = (task_data.get("status") or "").lower()
                _log(f"Seedance task {task_id} status: {status}")

                if status in {"succeeded", "success", "completed"}:
                    content = task_data.get("content") or task_data.get("data") or {}
                    video_url = (
                        content.get("video_url")
                        or content.get("url")
                        or task_data.get("video_url")
                        or task_data.get("url")
                    )
                    cover_url = (
                        content.get("cover_url")
                        or content.get("thumbnail_url")
                        or task_data.get("cover_url")
                        or task_data.get("thumbnail_url")
                    )
                    return {
                        "url": video_url or "",
                        "thumbnail_url": cover_url or "",
                        "duration": task_data.get("duration") or content.get("duration"),
                    }

                if status in {"failed", "error"}:
                    error = (
                        task_data.get("message")
                        or task_data.get("error")
                        or task_data.get("err_msg")
                        or "Seedance generation failed"
                    )
                    raise Exception(f"Seedance task failed: {error}")

                await asyncio.sleep(poll_interval)

            raise Exception(f"Seedance task timeout after {max_wait}s")

    async def _poll_kling_task(
        self,
        task_id: str,
        api_key: str,
        base_url: str,
        *,
        query_path: str,
        task_label: str,
        max_wait: int | None = None,
        poll_interval: int | None = None,
    ) -> dict:
        max_wait, poll_interval = self._resolve_polling_seconds(max_wait, poll_interval)
        _log(f"Starting to poll {task_label} task: {task_id}")
        async with httpx.AsyncClient(timeout=180.0) as client:
            start_time = time.time()
            while time.time() - start_time < max_wait:
                resp = await client.get(
                    f"{base_url.rstrip('/')}{query_path.format(task_id=task_id)}",
                    headers=self._headers(api_key),
                )
                resp.raise_for_status()
                data = resp.json()
                parsed = self._extract_video_task_payload(data)
                status = parsed["status"]
                _log(f"{task_label} task {task_id} status: {status}")

                if status in {"succeed", "succeeded", "success", "completed", "finished"} or (parsed["url"] and not status):
                    return {
                        "url": parsed["url"] or "",
                        "thumbnail_url": parsed["thumbnail_url"] or "",
                        "duration": parsed["duration"],
                    }

                if status in {"failed", "error", "cancelled", "canceled"}:
                    error_message = parsed["error"] or f"{task_label} generation failed"
                    raise Exception(f"{task_label} task failed: {error_message}")

                await asyncio.sleep(poll_interval)

            raise Exception(f"{task_label} task timeout after {max_wait}s")

    async def _poll_happyhorse_task(
        self,
        task_id: str,
        api_key: str,
        base_url: str,
        max_wait: int | None = None,
        poll_interval: int | None = None,
    ) -> dict:
        max_wait, poll_interval = self._resolve_polling_seconds(max_wait, poll_interval)
        _log(f"Starting to poll HappyHorse task: {task_id}")
        endpoint = f"/happyhorse/v1/tasks/{task_id}"
        async with httpx.AsyncClient(timeout=180.0) as client:
            start_time = time.time()
            while time.time() - start_time < max_wait:
                try:
                    resp = await client.get(
                        f"{base_url.rstrip('/')}{endpoint}",
                        headers=self._headers(api_key),
                    )
                    resp.raise_for_status()
                    data = resp.json()
                except httpx.HTTPStatusError as exc:
                    raise Exception(
                        "HappyHorse 任务查询失败: "
                        f"task_id={task_id}, endpoint={endpoint}, message={exc.response.text}"
                    ) from exc

                parsed = self._extract_video_task_payload(data)
                status = parsed["status"]
                _log(f"HappyHorse task {task_id} status: {status}")

                if status in {"succeed", "succeeded", "success", "completed", "finished"} or (parsed["url"] and not status):
                    return {
                        "url": parsed["url"] or "",
                        "thumbnail_url": parsed["thumbnail_url"] or "",
                        "duration": parsed["duration"],
                    }

                if status in {"failed", "error", "cancelled", "canceled", "unknown"}:
                    error_message = parsed["error"] or "HappyHorse generation failed"
                    raise Exception(f"HappyHorse task failed: {error_message}")

                await asyncio.sleep(poll_interval)

            raise Exception(f"HappyHorse task timeout after {max_wait}s")

    async def generate(
        self,
        prompt: str,
        api_key: str,
        base_url: str = "https://api.onelinkai.cloud",
        image_url: str | None = None,
        model: str = "video-gen-1",
        duration: float | str = 5.0,
        reference_mode: str | None = None,
        first_frame_url: str | None = None,
        last_frame_url: str | None = None,
        resolution: str | None = None,
        sound_effect: bool = False,
        seed: int | None = None,
        audio: bool = True,
        off_peak: bool = False,
        reference_video_url: str | None = None,
        reference_audio_url: str | None = None,
        ratio: str | None = None,
        generation_mode: str | None = None,
        generate_mode: str | None = None,
        generate_audio: bool | None = None,
        watermark: bool | None = None,
        audio_type: str | None = None,
        mentions: list[dict] | None = None,
        attachments: list[dict] | None = None,
        subjects: list[dict] | None = None,
        multiframe_segments: list[dict] | None = None,
        first_frame_asset_id: str | None = None,
        last_frame_asset_id: str | None = None,
        reference_video_asset_id: str | None = None,
        reference_audio_asset_id: str | None = None,
        reference_image_asset_ids: list[str] | None = None,
    ) -> dict:
        normalized_reference_mode = (reference_mode or "").strip() or None
        normalized_image_url = image_url
        normalized_first_frame_url = first_frame_url
        normalized_last_frame_url = last_frame_url
        normalized_reference_video_url = reference_video_url
        normalized_reference_audio_url = reference_audio_url
        normalized_attachments: list[dict] = []

        async with httpx.AsyncClient(timeout=180.0) as client:
            if image_url:
                normalized_image_url = await self._prepare_external_image_url(image_url, client)
            if first_frame_url:
                normalized_first_frame_url = await self._prepare_external_image_url(first_frame_url, client)
            if last_frame_url:
                normalized_last_frame_url = await self._prepare_external_image_url(last_frame_url, client)
            if reference_video_url:
                normalized_reference_video_url = self._prepare_external_media_url(
                    reference_video_url, "参考视频"
                )
            if reference_audio_url:
                normalized_reference_audio_url = self._prepare_external_media_url(
                    reference_audio_url, "参考音频"
                )
            for attachment in attachments or []:
                normalized_attachment = self._normalize_seedance_attachment(attachment)
                if not normalized_attachment:
                    continue
                if normalized_attachment["asset_type"] == "image":
                    normalized_attachment["url"] = await self._prepare_external_image_url(
                        normalized_attachment["url"],
                        client,
                    )
                else:
                    normalized_attachment["url"] = self._prepare_external_media_url(
                        normalized_attachment["url"],
                        "参考素材",
                    )
                normalized_attachments.append(normalized_attachment)

        effective_image_url = normalized_image_url
        effective_first_frame_url = normalized_first_frame_url
        effective_last_frame_url = normalized_last_frame_url
        if normalized_reference_mode == "first_frame":
            effective_image_url = None
            effective_last_frame_url = None
            if not effective_first_frame_url:
                effective_first_frame_url = normalized_image_url
        elif normalized_reference_mode == "last_frame":
            effective_image_url = None
            effective_first_frame_url = None
        elif normalized_reference_mode == "video_ref":
            effective_image_url = None
            if not effective_first_frame_url:
                effective_first_frame_url = normalized_image_url

        if self._is_vidu_model(model):
            return await self._generate_vidu(
                prompt=prompt,
                api_key=api_key,
                base_url=base_url,
                image_url=effective_image_url,
                first_frame_url=effective_first_frame_url,
                last_frame_url=effective_last_frame_url,
                model=model,
                duration=duration,
                resolution=resolution,
                ratio=ratio,
                generation_mode=generation_mode,
                seed=seed,
                audio=audio,
                audio_type=audio_type,
                off_peak=off_peak,
                watermark=watermark,
                attachments=normalized_attachments,
                subjects=subjects,
                multiframe_segments=multiframe_segments,
            )
        elif self._is_seedance_model(model):
            return await self._generate_seedance(
                prompt=prompt,
                api_key=api_key,
                base_url=base_url,
                image_url=effective_image_url,
                first_frame_url=effective_first_frame_url,
                last_frame_url=effective_last_frame_url,
                reference_mode=normalized_reference_mode,
                model=model,
                duration=duration,
                resolution=resolution,
                reference_video_url=normalized_reference_video_url,
                reference_audio_url=normalized_reference_audio_url,
                ratio=ratio,
                generate_mode=generate_mode,
                generate_audio=generate_audio,
                watermark=watermark,
                mentions=mentions,
                attachments=normalized_attachments,
                first_frame_asset_id=first_frame_asset_id,
                last_frame_asset_id=last_frame_asset_id,
                reference_video_asset_id=reference_video_asset_id,
                reference_audio_asset_id=reference_audio_asset_id,
                reference_image_asset_ids=reference_image_asset_ids or [],
            )
        elif self._is_happyhorse_model(model):
            return await self._generate_happyhorse(
                prompt=prompt,
                api_key=api_key,
                base_url=base_url,
                model=model,
                duration=duration,
                resolution=resolution,
                ratio=ratio,
                generate_mode=generate_mode,
                first_frame_url=effective_first_frame_url,
                attachments=normalized_attachments,
            )
        elif self._is_kling_model(model):
            return await self._generate_kling(
                prompt=prompt,
                api_key=api_key,
                base_url=base_url,
                image_url=effective_image_url,
                first_frame_url=effective_first_frame_url,
                last_frame_url=effective_last_frame_url,
                model=model,
                duration=duration,
                ratio=ratio,
                reference_video_url=normalized_reference_video_url,
                reference_mode=normalized_reference_mode,
                generate_mode=generate_mode,
                generate_audio=generate_audio,
                attachments=normalized_attachments,
            )

        resolved_image_url = effective_image_url or effective_first_frame_url
        resolved_first_frame_url = effective_first_frame_url or effective_image_url

        payload: dict = {
            "model": model,
            "prompt": prompt,
        }
        if isinstance(duration, str) and duration == "auto":
            payload["duration"] = 5.0
        elif isinstance(duration, (int, float)):
            payload["duration"] = duration
        else:
            payload["duration"] = 5.0

        if resolved_image_url:
            payload["image_url"] = resolved_image_url
        if resolved_first_frame_url:
            payload["first_frame_url"] = resolved_first_frame_url
        if effective_last_frame_url:
            payload["last_frame_url"] = effective_last_frame_url
        if resolution:
            payload["resolution"] = resolution
        if sound_effect:
            payload["sound_effect"] = True
        if generate_mode:
            payload["generate_mode"] = generate_mode

        async with httpx.AsyncClient(timeout=180.0) as client:
            data = await self._post_video_generation_task(
                client,
                base_url=base_url,
                api_key=api_key,
                payload=payload,
                model=model,
            )

            video_data = data.get("data", [{}])[0] if data.get("data") else {}
            return {
                "url": video_data.get("url", ""),
                "duration": video_data.get("duration", payload.get("duration", 5.0)),
                "thumbnail_url": video_data.get("thumbnail_url", ""),
                "task_id": data.get("id", ""),
            }

    async def _generate_vidu(
        self,
        prompt: str,
        api_key: str,
        base_url: str,
        image_url: str | None = None,
        first_frame_url: str | None = None,
        last_frame_url: str | None = None,
        model: str = "video-viduq3-pro",
        duration: float | str = 5.0,
        resolution: str | None = None,
        ratio: str | None = None,
        generation_mode: str | None = None,
        seed: int | None = None,
        audio: bool = True,
        audio_type: str | None = None,
        off_peak: bool = False,
        watermark: bool | None = None,
        attachments: list[dict] | None = None,
        subjects: list[dict] | None = None,
        multiframe_segments: list[dict] | None = None,
    ) -> dict:
        normalized_duration = self._normalize_vidu_duration(duration)
        normalized_generation_mode = (generation_mode or "").strip() or None

        if not normalized_generation_mode:
            if first_frame_url and last_frame_url:
                normalized_generation_mode = "start_end"
            elif first_frame_url or image_url:
                normalized_generation_mode = "first_frame"
            else:
                normalized_generation_mode = "text_to_video"

        def _collect_reference_image_urls() -> list[str]:
            urls: list[str] = []
            seen: set[str] = set()

            def _push(url: str | None) -> None:
                normalized = str(url or "").strip()
                if not normalized or normalized in seen:
                    return
                seen.add(normalized)
                urls.append(normalized)

            for attachment in attachments or []:
                asset_type = str(
                    attachment.get("asset_type") or attachment.get("assetType") or ""
                ).strip().lower()
                role = str(attachment.get("role") or "").strip().lower()
                if asset_type != "image":
                    continue
                if role in {"reference_image", "first_frame", "last_frame", ""}:
                    _push(attachment.get("url"))
            return urls

        async with httpx.AsyncClient(timeout=180.0) as client:
            endpoint = "/vidu/ent/v2/text2video"
            vidu_payload: dict[str, object] = {
                "model": model,
                "prompt": prompt,
                "duration": normalized_duration,
                "seed": seed if seed is not None else 0,
            }

            if resolution:
                vidu_payload["resolution"] = resolution.lower()
            if ratio and normalized_generation_mode in {"text_to_video", "reference_subjects"}:
                vidu_payload["aspect_ratio"] = ratio
            if normalized_generation_mode in {
                "text_to_video",
                "first_frame",
                "start_end",
                "reference_subjects",
            }:
                vidu_payload["audio"] = audio
                vidu_payload["off_peak"] = off_peak
            if audio_type:
                vidu_payload["audio_type"] = audio_type
            if watermark is not None:
                vidu_payload["watermark"] = watermark

            if normalized_generation_mode == "text_to_video":
                endpoint = "/vidu/ent/v2/text2video"
            elif normalized_generation_mode in {"first_frame", "start_end"}:
                start_frame_url = first_frame_url or image_url
                if not start_frame_url:
                    raise ValueError("Vidu 生成需要至少一张首帧图片")
                endpoint = "/vidu/ent/v2/img2video"
                expected_image_count = 1
                if normalized_generation_mode == "start_end":
                    endpoint = "/vidu/ent/v2/start-end2video"
                    expected_image_count = 2
                images = await self._prepare_external_image_urls(
                    client,
                    start_frame_url,
                    last_frame_url,
                )
                if len(images) != expected_image_count:
                    raise ValueError(
                        f"Vidu 图片参数不合法：当前模式需要 {expected_image_count} 张图片，实际得到 {len(images)} 张"
                    )
                vidu_payload["images"] = images
            elif normalized_generation_mode == "reference_subjects":
                endpoint = "/vidu/ent/v2/reference2video"
                if subjects:
                    normalized_subjects: list[dict[str, object]] = []
                    for subject in subjects:
                        if not isinstance(subject, dict):
                            continue
                        subject_name = str(subject.get("name") or "").strip()
                        if not subject_name:
                            continue
                        subject_images = await self._prepare_external_image_urls(
                            client,
                            *(subject.get("images") or []),
                        )
                        if not subject_images:
                            continue
                        normalized_subjects.append(
                            {
                                "name": subject_name,
                                "images": subject_images[:3],
                            }
                        )
                    if not normalized_subjects:
                        raise ValueError("Vidu 参考主体模式至少需要 1 个有效主体")
                    vidu_payload["subjects"] = normalized_subjects
                else:
                    reference_images = await self._prepare_external_image_urls(
                        client,
                        *_collect_reference_image_urls(),
                    )
                    if not reference_images:
                        raise ValueError("Vidu 参考主体模式至少需要 1 张参考图")
                    vidu_payload["images"] = reference_images[:7]
            elif normalized_generation_mode == "multiframe":
                endpoint = "/vidu/ent/v2/multiframe"
                start_frame_url = first_frame_url or image_url
                if not start_frame_url:
                    raise ValueError("Vidu 智能多帧需要起始图")
                start_image = await self._prepare_external_image_url(start_frame_url, client)
                segment_inputs = [
                    item for item in (multiframe_segments or []) if isinstance(item, dict)
                ]
                if not segment_inputs:
                    segment_inputs = [
                        {"key_image": url, "prompt": prompt, "duration": normalized_duration}
                        for url in _collect_reference_image_urls()
                    ]
                if len(segment_inputs) < 2:
                    raise ValueError("Vidu 智能多帧至少需要 2 个关键帧")

                image_settings: list[dict[str, object]] = []
                for segment in segment_inputs[:9]:
                    key_image_url = (
                        segment.get("key_image")
                        or segment.get("keyImage")
                        or segment.get("url")
                    )
                    prepared_key_image = await self._prepare_external_image_url(
                        str(key_image_url or "").strip(),
                        client,
                    )
                    image_settings.append(
                        {
                            "prompt": str(segment.get("prompt") or prompt or "").strip(),
                            "key_image": prepared_key_image,
                            "duration": self._normalize_vidu_duration(
                                segment.get("duration") or normalized_duration
                            ),
                        }
                    )
                vidu_payload = {
                    "model": model,
                    "start_image": start_image,
                    "image_settings": image_settings,
                    "resolution": (resolution or "720p").lower(),
                }
                if watermark is not None:
                    vidu_payload["watermark"] = watermark
            else:
                raise ValueError(f"未支持的 Vidu 生成模式: {normalized_generation_mode}")

            payload_for_log = {
                **vidu_payload,
                "images": [
                    self._describe_external_image(image)
                    for image in (vidu_payload.get("images") or [])
                ],
                "start_image": self._describe_external_image(
                    str(vidu_payload.get("start_image") or "")
                )
                if vidu_payload.get("start_image")
                else None,
                "image_settings": [
                    {
                        **item,
                        "key_image": self._describe_external_image(
                            str(item.get("key_image") or "")
                        ),
                    }
                    for item in (vidu_payload.get("image_settings") or [])
                    if isinstance(item, dict)
                ],
            }
            _log(f"Vidu API payload: {payload_for_log}")

            try:
                resp = await client.post(
                    self._vidu_api_url(base_url, endpoint),
                    headers=self._vidu_headers(api_key, base_url),
                    json=vidu_payload,
                )
                resp.raise_for_status()
                data = resp.json()
            except httpx.HTTPStatusError as exc:
                response_text = exc.response.text
                image_count = len(vidu_payload.get("images") or [])
                if not image_count and vidu_payload.get("start_image"):
                    image_count = 1
                raise Exception(
                    f"Vidu 请求失败: endpoint={endpoint}, generation_mode={normalized_generation_mode}, images_count={image_count}, "
                    f"message={response_text}"
                ) from exc

            _log(f"Vidu API response: {data}")
            parsed = self._extract_video_task_payload(data)
            if parsed["url"]:
                return {
                    "url": parsed["url"],
                    "duration": parsed["duration"] or vidu_payload.get("duration", 5.0),
                    "thumbnail_url": parsed["thumbnail_url"] or "",
                    "task_id": parsed["task_id"] or "",
                }

            task_id = parsed["task_id"] or ""
            if not task_id:
                raise Exception(f"No task_id in Vidu response: {data}")

            _log(f"Vidu task_id: {task_id}, waiting for video generation...")

            result = await self._poll_vidu_task(task_id, api_key, base_url)

            _log(f"Vidu extracted video_url: {result.get('url')}")

            return {
                "url": result.get("url", ""),
                "duration": result.get("duration") or vidu_payload.get("duration", 5.0),
                "thumbnail_url": result.get("thumbnail_url", ""),
                "task_id": task_id,
            }

    async def _generate_seedance(
        self,
        prompt: str,
        api_key: str,
        base_url: str,
        image_url: str | None = None,
        first_frame_url: str | None = None,
        last_frame_url: str | None = None,
        reference_mode: str | None = None,
        model: str = "doubao-seedance-2.0",
        duration: float | str = 5.0,
        resolution: str | None = None,
        reference_video_url: str | None = None,
        reference_audio_url: str | None = None,
        ratio: str | None = None,
        generate_mode: str | None = None,
        generate_audio: bool | None = None,
        watermark: bool | None = None,
        mentions: list[dict] | None = None,
        attachments: list[dict] | None = None,
        first_frame_asset_id: str | None = None,
        last_frame_asset_id: str | None = None,
        reference_video_asset_id: str | None = None,
        reference_audio_asset_id: str | None = None,
        reference_image_asset_ids: list[str] | None = None,
    ) -> dict:
        normalized_duration = self._normalize_seedance_duration(duration)
        normalized_reference_mode = (reference_mode or "full").strip() or "full"
        resolved_prompt, content, asset_bindings = self._build_seedance_prompt_and_content(
            prompt=prompt,
            attachments=attachments,
            mentions=mentions,
            reference_mode=normalized_reference_mode,
            image_url=image_url,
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

        payload: dict = {
            "model": model,
            "content": content,
            "generate_audio": True if generate_audio is None else generate_audio,
            "ratio": ratio or "16:9",
            "duration": normalized_duration,
        }
        if watermark is not None:
            payload["watermark"] = watermark
        if resolution:
            payload["resolution"] = resolution
        if generate_mode:
            payload["generate_mode"] = generate_mode

        async with httpx.AsyncClient(timeout=300.0) as client:
            try:
                resp = await client.post(
                    f"{base_url.rstrip('/')}/volc/api/v3/contents/generations/tasks",
                    headers=self._headers(api_key),
                    json=payload,
                )
                resp.raise_for_status()
                data = resp.json()
            except httpx.HTTPStatusError as exc:
                response_text = exc.response.text
                raise Exception(
                    f"Seedance 请求失败: message={response_text}"
                ) from exc

            task_id = (
                data.get("data", {}).get("task_id")
                or data.get("data", {}).get("id")
                or data.get("task_id")
                or data.get("id")
            )
            if not task_id:
                raise Exception(f"No task_id in Seedance response: {data}")

            result = await self._poll_seedance_task(task_id, api_key, base_url)
            return {
                "url": result.get("url", ""),
                "duration": result.get("duration") or payload.get("duration", 5),
                "thumbnail_url": result.get("thumbnail_url", ""),
                "task_id": task_id,
                "prompt_raw": prompt,
                "prompt_resolved": resolved_prompt,
                "asset_bindings": asset_bindings,
            }

    async def _generate_happyhorse(
        self,
        prompt: str,
        api_key: str,
        base_url: str,
        model: str = "happyhorse-1.0-t2v",
        duration: float | str = 5.0,
        resolution: str | None = None,
        ratio: str | None = None,
        generate_mode: str | None = None,
        first_frame_url: str | None = None,
        attachments: list[dict] | None = None,
    ) -> dict:
        normalized_duration = self._normalize_happyhorse_duration(duration)
        normalized_resolution = self._normalize_happyhorse_resolution(resolution)
        normalized_ratio = ratio or "16:9"
        payload: dict = {
            "model": model,
            "input": {
                "prompt": prompt,
            },
            "parameters": {
                "resolution": normalized_resolution,
            },
        }

        if model == "happyhorse-1.0-t2v":
            payload["parameters"]["ratio"] = normalized_ratio
            payload["parameters"]["duration"] = normalized_duration
        elif model == "happyhorse-1.0-i2v":
            if not first_frame_url:
                raise ValueError("HappyHorse 图生视频需要首帧图片")
            payload["input"]["media"] = [
                {
                    "type": "first_frame",
                    "url": first_frame_url,
                }
            ]
            payload["parameters"]["duration"] = normalized_duration
        elif model == "happyhorse-1.0-r2v":
            reference_images = self._collect_happyhorse_reference_images(
                attachments=attachments,
            )
            if not reference_images:
                raise ValueError("HappyHorse 参考生视频至少需要 1 张参考图")
            payload["input"]["media"] = [
                {
                    "type": "reference_image",
                    "url": url,
                }
                for url in reference_images[:9]
            ]
            payload["parameters"]["ratio"] = normalized_ratio
            payload["parameters"]["duration"] = normalized_duration
        else:
            raise ValueError(f"未支持的 HappyHorse 模型: {model}")

        if generate_mode:
            payload["parameters"]["generate_mode"] = generate_mode

        async with httpx.AsyncClient(timeout=180.0) as client:
            data = await self._post_happyhorse_task(
                client,
                base_url=base_url,
                api_key=api_key,
                payload=payload,
                model=model,
            )
            parsed = self._extract_video_task_payload(data)

            if parsed["url"]:
                return {
                    "url": parsed["url"],
                    "duration": parsed["duration"] or normalized_duration,
                    "thumbnail_url": parsed["thumbnail_url"] or "",
                    "task_id": parsed["task_id"] or "",
                }

            task_id = parsed["task_id"] or ""
            if not task_id:
                raise Exception(f"No task_id in HappyHorse response: {data}")

            result = await self._poll_happyhorse_task(task_id, api_key, base_url)
            return {
                "url": result.get("url", ""),
                "duration": result.get("duration") or normalized_duration,
                "thumbnail_url": result.get("thumbnail_url", ""),
                "task_id": task_id,
            }

    async def _generate_kling(
        self,
        prompt: str,
        api_key: str,
        base_url: str,
        image_url: str | None = None,
        first_frame_url: str | None = None,
        last_frame_url: str | None = None,
        reference_video_url: str | None = None,
        attachments: list[dict] | None = None,
        model: str = "video-kling-v3",
        duration: float | str = 5.0,
        ratio: str | None = None,
        reference_mode: str | None = None,
        generate_mode: str | None = None,
        generate_audio: bool | None = None,
    ) -> dict:
        image_urls = self._collect_kling_image_urls(
            image_url=image_url,
            first_frame_url=first_frame_url,
            last_frame_url=last_frame_url,
            attachments=attachments,
        )
        route_config = self._get_kling_route_config(
            model,
            image_count=len(image_urls),
            has_reference_video=bool(reference_video_url),
            reference_mode=reference_mode,
        )
        if not route_config:
            raise ValueError(f"未识别的 Kling 模型: {model}")

        route = route_config["route"]
        normalized_duration = self._normalize_kling_duration(duration)
        normalized_mode = self._normalize_kling_mode(
            generate_mode,
            default=route_config["default_mode"],
        )
        model_name = route_config["model_name"]
        task_label = route_config["task_label"]
        payload: dict[str, Any] = {
            "model_name": model_name,
            "prompt": prompt,
            "duration": normalized_duration,
            "callback_url": "",
            "external_task_id": "",
        }

        if route == "text2video":
            payload["negative_prompt"] = ""
            payload["mode"] = normalized_mode
            payload["sound"] = "off" if generate_audio is False else "on"
            if ratio:
                payload["aspect_ratio"] = ratio
        elif route == "image2video":
            if not image_urls:
                raise ValueError("Kling 图生视频需要至少 1 张参考图")
            payload["image"] = image_urls[0]
            payload["mode"] = normalized_mode
            if ratio:
                payload["aspect_ratio"] = ratio
        elif route == "multi-image2video":
            if len(image_urls) < 2:
                raise ValueError("Kling 多图参考生视频需要至少 2 张参考图")
            payload["image_list"] = [{"image": url} for url in image_urls[:4]]
            payload["mode"] = normalized_mode
            if ratio:
                payload["aspect_ratio"] = ratio
        elif route == "omni-video":
            if not reference_video_url:
                raise ValueError("Kling 视频 Omni 需要提供参考视频")
            payload["video_url"] = reference_video_url
            payload["mode"] = normalized_mode
        else:
            raise ValueError(f"未支持的 Kling 路由类型: {route}")

        async with httpx.AsyncClient(timeout=180.0) as client:
            try:
                resp = await client.post(
                    f"{base_url.rstrip('/')}{route_config['submit_path']}",
                    headers=self._headers(api_key),
                    json=payload,
                )
                resp.raise_for_status()
                data = resp.json()
            except httpx.HTTPStatusError as exc:
                raise Exception(
                    f"{task_label} 请求失败: message={exc.response.text}"
                ) from exc

            parsed = self._extract_video_task_payload(data)
            if parsed["url"]:
                return {
                    "url": parsed["url"],
                    "duration": parsed["duration"] or duration,
                    "thumbnail_url": parsed["thumbnail_url"] or "",
                    "task_id": parsed["task_id"] or "",
                }

            task_id = parsed["task_id"]
            if not task_id:
                raise Exception(f"No task_id in {task_label} response: {data}")

            result = await self._poll_kling_task(
                task_id,
                api_key,
                base_url,
                query_path=route_config["query_path"],
                task_label=task_label,
            )
            return {
                "url": result.get("url", ""),
                "duration": result.get("duration") or duration,
                "thumbnail_url": result.get("thumbnail_url", ""),
                "task_id": task_id,
            }


video_gen_service = VideoGenService()
