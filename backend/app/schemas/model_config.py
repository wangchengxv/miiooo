from typing import Any

from pydantic import BaseModel, Field


class CreateModelRequest(BaseModel):
    provider_id: str
    name: str = Field(max_length=100)
    model_id: str = Field(max_length=200)
    category: str = Field(pattern="^(chat|image|video|voice)$")
    description: str | None = Field(None, max_length=500)
    is_enabled: bool | None = True
    is_default: bool | None = False


class UpdateModelRequest(BaseModel):
    is_enabled: bool | None = None
    is_default: bool | None = None
    name: str | None = Field(None, max_length=100)
    description: str | None = Field(None, max_length=500)


class ModelConfigResponse(BaseModel):
    id: str
    provider_id: str
    name: str
    model_id: str
    category: str
    description: str | None
    is_enabled: bool
    is_default: bool
    capabilities: dict[str, Any] | None = None
    created_at: str

    class Config:
        from_attributes = True
