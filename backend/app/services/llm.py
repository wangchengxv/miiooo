from collections.abc import AsyncGenerator

import httpx

from app.utils.onelink_base_url import get_onelink_openai_compat_base_url


class LLMService:
    def __init__(self):
        pass

    def _headers(self, api_key: str) -> dict[str, str]:
        return {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }

    async def chat_completion(
        self,
        messages: list[dict],
        api_key: str,
        base_url: str = "https://api.onelinkai.cloud",
        model: str | None = None,
        default_model: str = "gpt-4o",
        temperature: float = 0.7,
        max_tokens: int | None = None,
    ) -> dict:
        payload: dict = {
            "model": model or default_model,
            "messages": messages,
            "temperature": temperature,
        }
        if max_tokens:
            payload["max_tokens"] = max_tokens

        request_base_url = get_onelink_openai_compat_base_url(base_url)
        async with httpx.AsyncClient(timeout=120.0) as client:
            resp = await client.post(
                f"{request_base_url.rstrip('/')}/v1/chat/completions",
                headers=self._headers(api_key),
                json=payload,
            )
            resp.raise_for_status()
            return resp.json()

    async def stream_chat_completion(
        self,
        messages: list[dict],
        api_key: str,
        base_url: str = "https://api.onelinkai.cloud",
        model: str | None = None,
        default_model: str = "gpt-4o",
        temperature: float = 0.7,
        max_tokens: int | None = None,
    ) -> AsyncGenerator[str, None]:
        payload: dict = {
            "model": model or default_model,
            "messages": messages,
            "temperature": temperature,
            "stream": True,
        }
        if max_tokens:
            payload["max_tokens"] = max_tokens

        request_base_url = get_onelink_openai_compat_base_url(base_url)
        async with httpx.AsyncClient(timeout=120.0) as client:
            async with client.stream(
                "POST",
                f"{request_base_url.rstrip('/')}/v1/chat/completions",
                headers=self._headers(api_key),
                json=payload,
            ) as resp:
                resp.raise_for_status()
                async for line in resp.aiter_lines():
                    if line.startswith("data: "):
                        yield line + "\n\n"

    async def list_models(
        self,
        api_key: str,
        base_url: str = "https://api.onelinkai.cloud",
    ) -> list[dict]:
        request_base_url = get_onelink_openai_compat_base_url(base_url)
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                f"{request_base_url.rstrip('/')}/v1/models",
                headers=self._headers(api_key),
            )
            resp.raise_for_status()
            data = resp.json()
            return data.get("data", [])


llm_service = LLMService()
