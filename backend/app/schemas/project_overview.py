from pydantic import BaseModel


class AssetCounts(BaseModel):
    character: int = 0
    prop: int = 0
    scene: int = 0
    storyboard: int = 0
    image: int = 0
    video: int = 0


class StoryboardThumbnail(BaseModel):
    id: str
    image_url: str
    shot_number: int


class StoryboardOperationRecord(BaseModel):
    storyboard_id: str
    shot_number: int
    action: str
    action_label: str
    occurred_at: str
    description: str


class EpisodeProgress(BaseModel):
    episode_id: str
    title: str
    episode_number: int
    storyboard_count: int
    image_generated_count: int
    video_generated_count: int
    thumbnail_url: str | None
    status: str
    operation_history: list[StoryboardOperationRecord] = []


class ProjectOverviewResponse(BaseModel):
    asset_counts: AssetCounts
    storyboard_thumbnails: list[StoryboardThumbnail]
    episode_progress: list[EpisodeProgress]
