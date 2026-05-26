import httpx
from app.utils.encryption import decrypt_api_key
from app.utils.onelink_base_url import get_onelink_openai_compat_base_url, normalize_onelink_base_url
from app.utils.url_security import validate_outbound_url


async def test_provider_connection(base_url: str, api_key_encrypted: str) -> tuple[bool, str]:
    try:
        api_key = decrypt_api_key(api_key_encrypted)
        if not api_key.strip():
            return False, "未配置有效 API Key"
        if "*" in api_key:
            return False, "数据库中保存的是脱敏 API Key，请重新输入真实 API Key 后再测试"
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
    except httpx.TimeoutException:
        return False, "连接超时，请检查 Base URL"
    except Exception as e:
        return False, f"连接失败: {str(e)}"
