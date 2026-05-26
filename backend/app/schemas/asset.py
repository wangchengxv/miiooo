from pydantic import BaseModel, Field


class AssetCreate(BaseModel):
    project_id: str | None = None
    subject_id: str | None = None
    name: str = Field(min_length=1, max_length=200)
    asset_type: str = Field(pattern="^(image|video|audio|document)$")
    category: str = Field(pattern="^(character|scene|prop|storyboard|audio|film|document|reference|bgm|voiceover|other)$")
    file_url: str = Field(min_length=1, max_length=500)
    thumbnail_url: str | None = None
    prompt: str | None = None
    model: str | None = None
    size: str | None = None
    is_primary: bool = False
    is_starred: bool = False
    metadata_json: dict | None = None
    description: str | None = None
    reference_image_urls: list[str] | None = None


class AssetUpdate(BaseModel):
    name: str | None = Field(None, min_length=1, max_length=200)
    is_primary: bool | None = None
    is_starred: bool | None = None
    category: str | None = None
    metadata_json: dict | None = None
    subject_id: str | None = None
    description: str | None = None
    reference_image_urls: list[str] | None = None


class AssetResponse(BaseModel):
    id: str
    user_id: str
    project_id: str | None
    subject_id: str | None
    name: str
    asset_type: str
    category: str
    file_url: str
    thumbnail_url: str | None
    prompt: str | None
    model: str | None
    size: str | None
    is_primary: bool
    is_starred: bool
    metadata_json: dict | None = None
    description: str | None = None
    reference_image_urls: list[str] | None = None
    is_deleted: bool = False
    deleted_at: str | None = None
    created_at: str

    class Config:
        from_attributes = True
