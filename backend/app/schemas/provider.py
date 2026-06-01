from pydantic import BaseModel, Field


class CreateProviderRequest(BaseModel):
    name: str = Field(max_length=100)
    provider_type: str = Field(max_length=50)
    base_url: str | None = None
    api_key: str
    secondary_base_url: str | None = None
    secondary_api_key: str | None = None
    credential_mode: str | None = None


class UpdateProviderRequest(BaseModel):
    name: str | None = Field(None, max_length=100)
    base_url: str | None = None
    api_key: str | None = None
    secondary_base_url: str | None = None
    secondary_api_key: str | None = None
    credential_mode: str | None = None
    is_enabled: bool | None = None
    default_image_watermark: bool | None = None
    default_video_watermark: bool | None = None


class ProviderResponse(BaseModel):
    id: str
    name: str
    provider_type: str
    base_url: str | None
    api_key_masked: str
    secondary_base_url: str | None = None
    secondary_api_key_masked: str | None = None
    credential_mode: str | None = None
    is_enabled: bool
    default_image_watermark: bool
    default_video_watermark: bool
    is_connected: bool
    last_tested_at: str | None
    created_at: str

    class Config:
        from_attributes = True


class OneClickSetupRequest(BaseModel):
    api_key: str


class VolcengineSetupRequest(BaseModel):
    ark_api_key: str
    voice_api_key: str
    ark_base_url: str | None = None
    voice_base_url: str | None = None


class PresetModelInfo(BaseModel):
    name: str
    model_id: str
    category: str
    description: str


class OneClickSetupResponse(BaseModel):
    provider: ProviderResponse
    models: list[PresetModelInfo]
    test_success: bool
    test_message: str


class OneClickCleanupResponse(BaseModel):
    removed_count: int
    removed_legacy_count: int
    removed_duplicate_count: int
    remaining_preset_count: int
    message: str
