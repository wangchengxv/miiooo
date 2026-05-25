from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    phone: str = Field(min_length=11, max_length=11)
    password: str = Field(min_length=6)


class RegisterRequest(BaseModel):
    phone: str = Field(min_length=11, max_length=11)
    password: str = Field(min_length=6)
    nickname: str = Field(default="创作者", max_length=50)


class SendCodeRequest(BaseModel):
    phone: str = Field(min_length=11, max_length=11)


class VerifyCodeLoginRequest(BaseModel):
    phone: str = Field(min_length=11, max_length=11)
    code: str = Field(min_length=4, max_length=6)


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class RefreshRequest(BaseModel):
    refresh_token: str


class SendCodeResponse(BaseModel):
    success: bool = True
    message: str = "验证码已发送"
    expires_in: int = 300
    debug_code: str | None = None


class QrCodeSessionResponse(BaseModel):
    session_id: str
    qr_code_value: str
    expires_in: int = 180
    status: str = "pending"


class QrCodePollResponse(BaseModel):
    status: str
    access_token: str | None = None
    refresh_token: str | None = None
    token_type: str = "bearer"


class QrCodeConfirmRequest(BaseModel):
    session_id: str
    phone: str = Field(min_length=11, max_length=11)
    nickname: str | None = Field(default=None, max_length=50)


class UserResponse(BaseModel):
    id: str
    phone: str
    nickname: str
    avatar_url: str | None
    has_api_configured: bool = False

    class Config:
        from_attributes = True
