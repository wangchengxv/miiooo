from pydantic import BaseModel


class SubjectImageResponse(BaseModel):
    id: str
    subject_id: str
    image_url: str
    asset_id: str | None = None
    is_primary: bool
    prompt: str | None
    model: str | None
    size: str | None
    generation_mode: str | None = None
    created_at: str

    class Config:
        from_attributes = True
