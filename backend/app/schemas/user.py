from pydantic import BaseModel, Field


class UpdateUserRequest(BaseModel):
    nickname: str | None = Field(None, max_length=50)
    avatar_url: str | None = None
