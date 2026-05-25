from pydantic import BaseModel, Field


class CreateProjectRequest(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str | None = None
    aspect_ratio: str = Field(default="16:9", pattern="^(16:9|9:16|1:1|4:3)$")
    visual_style: str = Field(max_length=50)
    project_type: str | None = Field(None, max_length=50)
    cover_url: str | None = None


class UpdateProjectRequest(BaseModel):
    name: str | None = Field(None, min_length=1, max_length=200)
    description: str | None = None
    cover_url: str | None = None
    aspect_ratio: str | None = Field(None, pattern="^(16:9|9:16|1:1|4:3)$")
    visual_style: str | None = Field(None, max_length=50)
    project_type: str | None = Field(None, max_length=50)
    language: str | None = Field(None, max_length=20)
    notes: str | None = None
    status: str | None = None


class ProjectResponse(BaseModel):
    id: str
    name: str
    description: str | None
    cover_url: str | None
    aspect_ratio: str
    visual_style: str
    visual_style_label: str | None = None
    project_type: str | None
    language: str
    notes: str | None
    status: str
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True
