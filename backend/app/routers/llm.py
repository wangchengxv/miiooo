from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.services.llm import llm_service
from app.services.user_api_key import get_user_api_key

router = APIRouter()


class ChatMessage(BaseModel):
    role: str = Field(pattern="^(system|user|assistant)$")
    content: str


class ChatRequest(BaseModel):
    messages: list[ChatMessage]
    model: str | None = None
    temperature: float = 0.7
    max_tokens: int | None = None


@router.post("/chat")
async def chat_completion(req: ChatRequest, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    key_data = await get_user_api_key(user.id, db)
    if not key_data:
        raise HTTPException(status_code=400, detail="未配置 API Key，请先在设置中配置")

    api_key, base_url = key_data

    try:
        result = await llm_service.chat_completion(
            messages=[m.model_dump() for m in req.messages],
            api_key=api_key,
            base_url=base_url,
            model=req.model,
            temperature=req.temperature,
            max_tokens=req.max_tokens,
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"模型调用失败: {str(e)}")


@router.post("/chat/stream")
async def chat_stream(req: ChatRequest, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    key_data = await get_user_api_key(user.id, db)
    if not key_data:
        raise HTTPException(status_code=400, detail="未配置 API Key，请先在设置中配置")

    api_key, base_url = key_data

    async def event_generator():
        try:
            async for chunk in llm_service.stream_chat_completion(
                messages=[m.model_dump() for m in req.messages],
                api_key=api_key,
                base_url=base_url,
                model=req.model,
                temperature=req.temperature,
                max_tokens=req.max_tokens,
            ):
                yield chunk
        except Exception as e:
            yield f"data: {{\"error\": \"{str(e)}\"}}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@router.get("/models")
async def list_models(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    key_data = await get_user_api_key(user.id, db)
    if not key_data:
        raise HTTPException(status_code=400, detail="未配置 API Key，请先在设置中配置")

    api_key, base_url = key_data

    try:
        models = await llm_service.list_models(api_key=api_key, base_url=base_url)
        return {"models": models}
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"获取模型列表失败: {str(e)}")
