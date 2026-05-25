from pydantic import BaseModel, Field


class EpisodeCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    episode_number: int = Field(ge=1)
    content: str | None = None
    summary: str | None = None


class EpisodeUpdate(BaseModel):
    title: str | None = Field(None, min_length=1, max_length=200)
    content: str | None = None
    summary: str | None = None
    status: str | None = Field(None, pattern="^(draft|scripted|extracted|storyboarded)$")


class EpisodeResponse(BaseModel):
    id: str
    project_id: str
    title: str
    episode_number: int
    content: str | None
    summary: str | None
    status: str
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True
