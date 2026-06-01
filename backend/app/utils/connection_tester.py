import httpx

from app.utils.encryption import decrypt_api_key
from app.utils.onelink_base_url import (
    get_onelink_openai_compat_base_url,
    normalize_onelink_base_url,
)
from app.utils.url_security import validate_outbound_url

AIPING_DEFAULT_BASE_URL = "https://aiping.cn/api"
AIPING_TEST_MODEL = "MiniMax-Speech-2.8-hd"
AIPING_TEST_VOICE_ID = "male-qn-qingse"


def _resolve_aiping_test_url(base_url: str | None) -> str:
    cleaned = (base_url or "").strip() or AIPING_DEFAULT_BASE_URL
    trimmed = cleaned.rstrip("/")
    if trimmed.endswith("/api/v1") or trimmed.endswith("/v1"):
        return f"{trimmed}/audio/speech"
    if trimmed.endswith("/api"):
        return f"{trimmed}/v1/audio/speech"
    return f"{trimmed}/api/v1/audio/speech"


def _get_valid_api_key(api_key_encrypted: str) -> str:
    api_key = decrypt_api_key(api_key_encrypted)
    if not api_key.strip():
        raise ValueError("未配置有效 API Key")
    if "*" in api_key:
        raise ValueError("数据库中保存的是脱敏 API Key，请重新输入真实 API Key 后再测试")
    return api_key


async def _test_openai_compatible_connection(
    base_url: str,
    api_key: str,
) -> tuple[bool, str]:
    normalized_base_url = get_onelink_openai_compat_base_url(
        normalize_onelink_base_url(base_url)
    )
    safe_base_url = validate_outbound_url(
        normalized_base_url,
        label="服务商 Base URL",
    )
    url = f"{safe_base_url.rstrip('/')}/v1/models"
    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.get(url, headers={"Authorization": f"Bearer {api_key}"})
        if resp.status_code == 200:
            return True, "连接成功"
        return False, f"服务商返回错误: {resp.status_code}"


async def _test_aiping_connection(base_url: str, api_key: str) -> tuple[bool, str]:
    safe_base_url = validate_outbound_url(
        (base_url or "").strip() or AIPING_DEFAULT_BASE_URL,
        label="服务商 Base URL",
    )
    url = _resolve_aiping_test_url(safe_base_url)
    payload = {
        "model": AIPING_TEST_MODEL,
        "text": "连接测试",
        "stream": False,
        "voice_setting": {
            "voice_id": AIPING_TEST_VOICE_ID,
            "speed": 1,
            "vol": 1,
            "pitch": 0,
        },
    }
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(
            url,
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json=payload,
        )
        if resp.status_code != 200:
            return False, f"服务商返回错误: {resp.status_code}"

        data = resp.json()
        base_resp = data.get("base_resp") or {}
        status_code = base_resp.get("status_code", 0)
        if status_code in (0, "0", None):
            return True, "连接成功"
        return False, base_resp.get("status_msg") or "AI Ping 连接失败"


async def test_provider_connection(
    base_url: str,
    api_key_encrypted: str,
    *,
    provider_type: str | None = None,
) -> tuple[bool, str]:
    try:
        api_key = _get_valid_api_key(api_key_encrypted)
        normalized_provider_type = (provider_type or "").strip().lower()
        if normalized_provider_type == "aiping":
            return await _test_aiping_connection(base_url, api_key)
        return await _test_openai_compatible_connection(base_url, api_key)
    except httpx.TimeoutException:
        return False, "连接超时，请检查 Base URL"
    except ValueError as exc:
        return False, str(exc)
    except Exception as e:
        return False, f"连接失败: {str(e)}"
