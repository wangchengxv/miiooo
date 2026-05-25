import httpx

from app.utils.onelink_base_url import get_onelink_openai_compat_base_url


class TTSService:
    def __init__(self):
        pass

    def _headers(self, api_key: str) -> dict[str, str]:
        return {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }

    async def generate(
        self,
        text: str,
        api_key: str,
        base_url: str = "https://api.onelinkai.cloud",
        voice: str = "zh-CN-XiaoxiaoNeural",
        speed: float = 1.0,
        model: str = "tts-1",
    ) -> dict:
        payload = {
            "model": model,
            "input": text,
            "voice": voice,
            "speed": speed,
        }

        request_base_url = get_onelink_openai_compat_base_url(base_url)
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(
                f"{request_base_url.rstrip('/')}/v1/audio/speech",
                headers=self._headers(api_key),
                json=payload,
            )
            resp.raise_for_status()

            content_type = resp.headers.get("content-type", "")
            if "json" in content_type:
                data = resp.json()
                return {
                    "url": data.get("url") or data.get("audio_url", ""),
                    "duration": data.get("duration", len(text) * 0.3),
                }
            else:
                return {
                    "url": f"{request_base_url.rstrip('/')}/v1/audio/speech?text={text[:20]}",
                    "duration": len(text) * 0.3,
                }


tts_service = TTSService()
