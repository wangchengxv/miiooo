from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    DATABASE_URL: str
    SECRET_KEY: str
    ENCRYPTION_KEY: str
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    CORS_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000"
    CORS_ORIGIN_REGEX: str = (
        r"^https?://"
        r"(localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|"
        r"172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}|([\w-]+\.)*local)"
        r"(:\d+)?$"
    )
    COOKIE_SECURE: bool = False
    COOKIE_SAMESITE: str = "lax"
    COOKIE_DOMAIN: str = ""

    ONELINKAI_API_KEY: str = ""
    ONELINKAI_BASE_URL: str = "https://api.onelinkai.cloud"
    DEFAULT_CHAT_MODEL: str = "gpt-4o"
    VIDEO_TASK_MAX_WAIT_SECONDS: int = 1800
    VIDEO_TASK_POLL_INTERVAL_SECONDS: int = 5

    UPLOAD_DIR: str = "uploads"
    PUBLIC_BASE_URL: str = ""

    REDIS_URL: str = "redis://127.0.0.1:6379/0"
    AUTH_CODE_EXPIRE_SECONDS: int = 300
    AUTH_CODE_RESEND_SECONDS: int = 60
    AUTH_CODE_DAILY_LIMIT: int = 10
    AUTH_CODE_MAX_VERIFY_ERRORS: int = 5

    TENCENT_SMS_SECRET_ID: str = ""
    TENCENT_SMS_SECRET_KEY: str = ""
    TENCENT_SMS_SDK_APP_ID: str = ""
    TENCENT_SMS_SIGN_NAME: str = ""
    TENCENT_SMS_LOGIN_TEMPLATE_ID: str = ""
    TENCENT_SMS_REGION: str = "ap-guangzhou"

    WECHAT_LOGIN_ENABLED: bool = False
    WECHAT_OPEN_APP_ID: str = ""
    WECHAT_OPEN_APP_SECRET: str = ""
    WECHAT_OPEN_REDIRECT_URI: str = ""
    AUTH_DEBUG_CODE_ENABLED: bool = False
    AUTH_DEV_WECHAT_CONFIRM_ENABLED: bool = False
    ALLOW_PRIVATE_OUTBOUND_URLS: bool = False

    @property
    def backend_dir(self) -> Path:
        return Path(__file__).resolve().parents[1]

    @property
    def upload_root(self) -> Path:
        upload_dir = Path(self.UPLOAD_DIR)
        if not upload_dir.is_absolute():
            upload_dir = self.backend_dir / upload_dir
        upload_dir.mkdir(parents=True, exist_ok=True)
        return upload_dir.resolve()

    model_config = SettingsConfigDict(
        env_file=".env",
        extra="ignore",
    )


settings = Settings()
