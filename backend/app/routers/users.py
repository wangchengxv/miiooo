from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.schemas.user import UpdateUserRequest
from app.schemas.auth import UserResponse

router = APIRouter()


@router.patch("/me", response_model=UserResponse)
async def update_profile(req: UpdateUserRequest, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    if req.nickname is not None:
        if not req.nickname.strip():
            raise HTTPException(status_code=400, detail="昵称不能为空")
        user.nickname = req.nickname.strip()
    if req.avatar_url is not None:
        user.avatar_url = req.avatar_url

    await db.commit()
    await db.refresh(user)

    return UserResponse(
        id=str(user.id),
        phone=user.phone[:3] + "****" + user.phone[-4:],
        nickname=user.nickname,
        avatar_url=user.avatar_url,
    )


@router.delete("/me")
async def delete_account(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    user.is_active = False
    await db.commit()
    return {"message": "账号已注销"}
