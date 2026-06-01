from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config import settings
from app.database import ensure_runtime_schema_compatibility
from app.routers import auth, users, providers, models, projects, llm, episodes, subjects, upload, assets, storyboards, tasks, voices, audio_clips, video_clips, compositions, notifications, exports, images, user_styles, workbench, creation, project_scripts


def create_app() -> FastAPI:
    app = FastAPI(title="Miioo API", version="0.1.0")
    allow_origins = [origin.strip() for origin in settings.CORS_ORIGINS.split(",") if origin.strip()]

    @app.on_event("startup")
    async def _ensure_runtime_schema_compatibility() -> None:
        await ensure_runtime_schema_compatibility()

    app.add_middleware(
        CORSMiddleware,
        allow_origins=allow_origins,
        allow_origin_regex=settings.CORS_ORIGIN_REGEX or None,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(auth.router, prefix="/api/auth", tags=["auth"])
    app.include_router(users.router, prefix="/api/users", tags=["users"])
    app.include_router(providers.router, prefix="/api/providers", tags=["providers"])
    app.include_router(models.router, prefix="/api/models", tags=["models"])
    app.include_router(projects.router, prefix="/api/projects", tags=["projects"])
    app.include_router(episodes.router, prefix="/api/projects/{project_id}/episodes", tags=["episodes"])
    app.include_router(project_scripts.router, prefix="/api/projects/{project_id}/script-workspace", tags=["project-script"])
    app.include_router(subjects.router, prefix="/api/projects/{project_id}/subjects", tags=["subjects"])
    app.include_router(upload.router, prefix="/api/projects/{project_id}/episodes", tags=["upload"])
    app.include_router(assets.router, prefix="/api/assets", tags=["assets"])
    app.include_router(storyboards.router, prefix="/api/projects/{project_id}/storyboards", tags=["storyboards"])
    app.include_router(tasks.router, prefix="/api/tasks", tags=["tasks"])
    app.include_router(voices.router, prefix="/api/voices", tags=["voices"])
    app.include_router(audio_clips.router, prefix="/api/projects/{project_id}/audio-clips", tags=["audio-clips"])
    app.include_router(video_clips.router, prefix="/api/projects/{project_id}/video-clips", tags=["video-clips"])
    app.include_router(workbench.router, prefix="/api/projects/{project_id}/workbench", tags=["workbench"])
    app.include_router(compositions.router, prefix="/api/projects/{project_id}/compositions", tags=["compositions"])
    app.include_router(notifications.router, prefix="/api/notifications", tags=["notifications"])
    app.include_router(exports.router, prefix="/api/exports", tags=["exports"])
    app.include_router(llm.router, prefix="/api/llm", tags=["llm"])
    app.include_router(images.router, prefix="/api/images", tags=["images"])
    app.include_router(user_styles.router, prefix="/api/user-styles", tags=["user-styles"])
    app.include_router(creation.router, prefix="/api/creation", tags=["creation"])

    app.mount("/uploads", StaticFiles(directory=str(settings.upload_root)), name="uploads")

    return app


app = create_app()
