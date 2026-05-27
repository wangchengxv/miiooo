import secrets
from datetime import date, datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.models.provider import ApiProvider
from app.schemas.auth import (
    LoginRequest,
    QrCodeConfirmRequest,
    QrCodePollResponse,
    QrCodeSessionResponse,
    RefreshRequest,
    RegisterRequest,
    SendCodeRequest,
    SendCodeResponse,
    TokenResponse,
    UserResponse,
    VerifyCodeLoginRequest,
)
from app.services.tencent_sms import (
    TencentSmsConfigError,
    TencentSmsDeliveryError,
    send_login_verification_code,
)
from app.utils.security import (
    clear_auth_cookies,
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    REFRESH_COOKIE_NAME,
    set_auth_cookies,
    verify_password,
)

router = APIRouter()
CODE_EXPIRE_SECONDS = settings.AUTH_CODE_EXPIRE_SECONDS
QR_EXPIRE_SECONDS = 180
login_codes: dict[str, dict[str, Any]] = {}
qr_sessions: dict[str, dict[str, Any]] = {}


def _is_expired(expires_at: datetime) -> bool:
    return datetime.now(timezone.utc) >= expires_at


def _cleanup_expired_auth_state() -> None:
    expired_phones = [
        phone for phone, state in login_codes.items()
        if _is_expired(state["expires_at"])
    ]
    for phone in expired_phones:
        login_codes.pop(phone, None)

    expired_sessions = [
        session_id for session_id, state in qr_sessions.items()
        if _is_expired(state["expires_at"])
    ]
    for session_id in expired_sessions:
        qr_sessions.pop(session_id, None)


def _build_token_response(user_id) -> TokenResponse:
    return TokenResponse(
        access_token=create_access_token(user_id),
        refresh_token=create_refresh_token(user_id),
    )


def _issue_auth_tokens(response: Response, user_id) -> TokenResponse:
    token_response = _build_token_response(user_id)
    set_auth_cookies(response, token_response.access_token, token_response.refresh_token)
    return token_response


async def _get_or_create_user(phone: str, db: AsyncSession, nickname: str | None = None) -> User:
    result = await db.execute(select(User).where(User.phone == phone))
    user = result.scalar_one_or_none()
    if user:
        if not user.is_active:
            raise HTTPException(status_code=403, detail="账号已注销，无法继续登录")
        return user

    user = User(
        phone=phone,
        password_hash=hash_password(secrets.token_urlsafe(12)),
        nickname=(nickname or "创作者").strip() or "创作者",
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return user


@router.post("/register", response_model=TokenResponse)
async def register(req: RegisterRequest, response: Response, db: AsyncSession = Depends(get_db)):
    existing = await db.execute(select(User).where(User.phone == req.phone))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="该手机号已注册")

    user = User(phone=req.phone, password_hash=hash_password(req.password), nickname=req.nickname)
    db.add(user)
    await db.commit()
    await db.refresh(user)

    return _issue_auth_tokens(response, user.id)


@router.post("/login", response_model=TokenResponse)
async def login(req: LoginRequest, response: Response, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.phone == req.phone, User.is_active == True))
    user = result.scalar_one_or_none()
    if not user or not verify_password(req.password, user.password_hash):
        raise HTTPException(status_code=401, detail="手机号或密码错误")

    return _issue_auth_tokens(response, user.id)


@router.post("/send-code", response_model=SendCodeResponse)
async def send_login_code(req: SendCodeRequest):
    _cleanup_expired_auth_state()
    now = datetime.now(timezone.utc)
    state = login_codes.get(req.phone)
    if state:
        last_sent_at = state.get("last_sent_at")
        if isinstance(last_sent_at, datetime):
            elapsed = (now - last_sent_at).total_seconds()
            if elapsed < settings.AUTH_CODE_RESEND_SECONDS:
                raise HTTPException(
                    status_code=429,
                    detail=f"发送过于频繁，请 {int(settings.AUTH_CODE_RESEND_SECONDS - elapsed)} 秒后重试",
                )
        last_sent_date = state.get("sent_date")
        send_count = int(state.get("send_count", 0))
        if last_sent_date == date.today() and send_count >= settings.AUTH_CODE_DAILY_LIMIT:
            raise HTTPException(status_code=429, detail="今日验证码发送次数已达上限")
        if last_sent_date != date.today():
            send_count = 0
    else:
        send_count = 0

    code = f"{secrets.randbelow(1000000):06d}"
    try:
        await send_login_verification_code(req.phone, code)
    except TencentSmsConfigError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except TencentSmsDeliveryError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    login_codes[req.phone] = {
        "code": code,
        "expires_at": now + timedelta(seconds=CODE_EXPIRE_SECONDS),
        "last_sent_at": now,
        "sent_date": date.today(),
        "send_count": send_count + 1,
        "verify_errors": 0,
    }
    return SendCodeResponse(
        message="验证码发送成功，请注意查收短信",
        expires_in=CODE_EXPIRE_SECONDS,
        debug_code=code if settings.AUTH_DEBUG_CODE_ENABLED else None,
    )


@router.post("/verify-code-login", response_model=TokenResponse)
async def verify_code_login(req: VerifyCodeLoginRequest, response: Response, db: AsyncSession = Depends(get_db)):
    _cleanup_expired_auth_state()
    session = login_codes.get(req.phone)
    if not session:
        raise HTTPException(status_code=400, detail="请先获取验证码")
    if _is_expired(session["expires_at"]):
        login_codes.pop(req.phone, None)
        raise HTTPException(status_code=400, detail="验证码已过期，请重新获取")
    verify_errors = int(session.get("verify_errors", 0))
    if verify_errors >= settings.AUTH_CODE_MAX_VERIFY_ERRORS:
        login_codes.pop(req.phone, None)
        raise HTTPException(status_code=429, detail="验证码错误次数过多，请重新获取")
    if session["code"] != req.code:
        session["verify_errors"] = verify_errors + 1
        raise HTTPException(status_code=400, detail="验证码错误")

    login_codes.pop(req.phone, None)
    user = await _get_or_create_user(req.phone, db)
    return _issue_auth_tokens(response, user.id)


@router.get("/wechat/qrcode", response_model=QrCodeSessionResponse)
async def create_wechat_qrcode():
    if not settings.AUTH_DEV_WECHAT_CONFIRM_ENABLED:
        raise HTTPException(status_code=403, detail="当前环境未开启开发态微信登录")
    _cleanup_expired_auth_state()
    session_id = secrets.token_urlsafe(18)
    qr_value = f"miioo://auth/wechat?session={session_id}"
    qr_sessions[session_id] = {
        "status": "pending",
        "expires_at": datetime.now(timezone.utc) + timedelta(seconds=QR_EXPIRE_SECONDS),
        "tokens": None,
    }
    return QrCodeSessionResponse(
        session_id=session_id,
        qr_code_value=qr_value,
        expires_in=QR_EXPIRE_SECONDS,
        status="pending",
    )


@router.get("/wechat/poll/{session_id}", response_model=QrCodePollResponse)
async def poll_wechat_login(session_id: str, response: Response):
    _cleanup_expired_auth_state()
    session = qr_sessions.get(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="扫码会话不存在")
    if _is_expired(session["expires_at"]):
        qr_sessions.pop(session_id, None)
        return QrCodePollResponse(status="expired")
    if session["status"] != "confirmed":
        return QrCodePollResponse(status=session["status"])

    tokens = session["tokens"]
    if tokens:
        set_auth_cookies(response, tokens["access_token"], tokens["refresh_token"])
    qr_sessions.pop(session_id, None)
    return QrCodePollResponse(
        status="confirmed",
        access_token=tokens["access_token"],
        refresh_token=tokens["refresh_token"],
    )


@router.post("/wechat/confirm", response_model=QrCodePollResponse)
async def confirm_wechat_login(req: QrCodeConfirmRequest, db: AsyncSession = Depends(get_db)):
    if not settings.AUTH_DEV_WECHAT_CONFIRM_ENABLED:
        raise HTTPException(status_code=403, detail="当前环境未开启开发态微信登录")
    _cleanup_expired_auth_state()
    session = qr_sessions.get(req.session_id)
    if not session:
        raise HTTPException(status_code=404, detail="扫码会话不存在")
    if _is_expired(session["expires_at"]):
        qr_sessions.pop(req.session_id, None)
        raise HTTPException(status_code=400, detail="二维码已过期，请刷新后重试")

    user = await _get_or_create_user(req.phone, db, req.nickname)
    session["status"] = "confirmed"
    session["tokens"] = {
        "access_token": create_access_token(user.id),
        "refresh_token": create_refresh_token(user.id),
    }
    return QrCodePollResponse(status="confirmed")


@router.post("/refresh", response_model=TokenResponse)
async def refresh(
    request: Request,
    response: Response,
    req: RefreshRequest | None = None,
    db: AsyncSession = Depends(get_db),
):
    refresh_token = req.refresh_token if req else request.cookies.get(REFRESH_COOKIE_NAME)
    payload = decode_token(refresh_token) if refresh_token else None
    if not payload or payload.get("type") != "refresh":
        raise HTTPException(status_code=401, detail="无效的 refresh token")

    user_id = payload.get("sub")
    result = await db.execute(select(User).where(User.id == user_id, User.is_active == True))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=401, detail="用户不存在或已禁用")

    return _issue_auth_tokens(response, user.id)


@router.post("/logout")
async def logout(response: Response):
    clear_auth_cookies(response)
    return {"message": "已退出登录"}


@router.get("/me", response_model=UserResponse)
async def get_me(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(ApiProvider).where(ApiProvider.user_id == user.id, ApiProvider.is_enabled == True)
    )
    has_api = result.first() is not None

    return UserResponse(
        id=str(user.id),
        phone=user.phone[:3] + "****" + user.phone[-4:],
        nickname=user.nickname,
        avatar_url=user.avatar_url,
        has_api_configured=has_api,
    )
