from pydantic import BaseModel, Field

from app.schemas.subject import SubjectResponse


class ProjectScriptMessageResponse(BaseModel):
    id: str
    role: str
    content: str
    message_type: str
    created_at: str


class ProjectScriptResponse(BaseModel):
    id: str
    project_id: str
    source_type: str
    title: str | None
    content: str | None
    parsed_content: str | None
    status: str
    last_uploaded_filename: str | None
    last_uploaded_file_type: str | None
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True


class ProjectScriptWorkspaceResponse(BaseModel):
    script: ProjectScriptResponse
    messages: list[ProjectScriptMessageResponse]


class ProjectScriptUpdateRequest(BaseModel):
    title: str | None = Field(None, max_length=200)
    content: str | None = None


class ProjectScriptChatRequest(BaseModel):
    message: str = Field(min_length=1)
    model: str | None = None
    apply_to_script: bool = True


class ProjectScriptSplitPreviewRequest(BaseModel):
    episode_count: int | None = Field(None, ge=1, le=200)
    model: str | None = None
    split_mode: str = "rule_first"


class ProjectScriptSplitPreviewItem(BaseModel):
    episode_number: int = Field(ge=1)
    title: str = Field(min_length=1, max_length=200)
    summary: str | None = None
    content: str = Field(min_length=1)


class ProjectScriptSplitPreviewResponse(BaseModel):
    items: list[ProjectScriptSplitPreviewItem]
    split_source: str = "ai"


class ProjectScriptFinalizeRequest(BaseModel):
    episode_count: int | None = Field(None, ge=1, le=200)
    model: str | None = None
    split_mode: str = "rule_first"
    auto_extract_subjects: bool = False


class ProjectScriptFinalizeResponse(BaseModel):
    replaced_count: int
    created_count: int
    script_status: str
    selected_episode_number: int | None = None
    backup_history_id: str | None = None
    items: list[ProjectScriptSplitPreviewItem]
    split_source: str = "ai"
    extracted_episode_count: int = 0
    subject_created_count: int = 0
    subject_updated_count: int = 0
    failed_episode_numbers: list[int] = Field(default_factory=list)


class ProjectScriptApplySplitRequest(BaseModel):
    items: list[ProjectScriptSplitPreviewItem] = Field(min_length=1)


class ProjectScriptApplySplitResponse(BaseModel):
    replaced_count: int
    created_count: int
    script_status: str


class ProjectScriptExtractSubjectsResponse(BaseModel):
    created: list[SubjectResponse]
    updated: list[SubjectResponse]


class ProjectScriptHistoryResponse(BaseModel):
    id: str
    version_number: int
    source_type: str
    source_detail: str | None
    history_kind: str
    content: str | None
    episode_count: int | None = None
    snapshot_payload: list[ProjectScriptSplitPreviewItem] | None = None
    created_at: str

    class Config:
        from_attributes = True


class ProjectScriptHistoryListResponse(BaseModel):
    items: list[ProjectScriptHistoryResponse]
