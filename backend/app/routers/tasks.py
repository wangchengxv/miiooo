from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, BackgroundTasks
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db, async_session
from app.dependencies import get_current_user
from app.models.user import User
from app.models.gen_task import GenTask
from app.models.storyboard import Storyboard
from app.models.asset import Asset
from app.models.notification import Notification
from app.models.project import Project
from app.services.image_gen import image_gen_service
from app.services.media_storage import persist_remote_file
from app.services.user_api_key import get_user_api_key
from app.services.visual_styles import resolve_visual_style_text

router = APIRouter()


async def _create_notification(
    db: AsyncSession,
    user_id: UUID,
    notif_type: str,
    title: str,
    content: str | None = None,
    link: str | None = None,
):
    notif = Notification(
        user_id=user_id,
        type=notif_type,
        title=title,
        content=content,
        link=link,
    )
    db.add(notif)
    await db.commit()


class GenTaskResponse(BaseModel):
    id: str
    user_id: str
    project_id: str | None
    task_type: str
    status: str
    total_count: int
    success_count: int
    fail_count: int
    model: str | None
    size: str | None
    params: dict | None
    results: list | None
    created_at: str
    updated_at: str


def _to_response(t: GenTask) -> GenTaskResponse:
    return GenTaskResponse(
        id=str(t.id),
        user_id=str(t.user_id),
        project_id=str(t.project_id) if t.project_id else None,
        task_type=t.task_type,
        status=t.status,
        total_count=t.total_count,
        success_count=t.success_count,
        fail_count=t.fail_count,
        model=t.model,
        size=t.size,
        params=t.params,
        results=t.results,
        created_at=t.created_at.isoformat(),
        updated_at=t.updated_at.isoformat(),
    )


@router.get("", response_model=list[GenTaskResponse])
async def list_tasks(
    project_id: str | None = Query(None),
    status: str | None = Query(None),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    query = select(GenTask).where(GenTask.user_id == user.id)
    if project_id:
        query = query.where(GenTask.project_id == UUID(project_id))
    if status:
        query = query.where(GenTask.status == status)
    query = query.order_by(GenTask.created_at.desc())
    result = await db.execute(query)
    return [_to_response(t) for t in result.scalars().all()]


@router.get("/{task_id}", response_model=GenTaskResponse)
async def get_task(
    task_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(GenTask).where(GenTask.id == UUID(task_id), GenTask.user_id == user.id)
    )
    task = result.scalar_one_or_none()
    if not task:
        raise HTTPException(status_code=404, detail="任务不存在")
    return _to_response(task)


class CreateTaskRequest(BaseModel):
    project_id: str
    task_type: str = "storyboard"
    storyboard_ids: list[str] = []
    model: str = "dall-e-3"
    size: str = "1024x1024"
    params: dict | None = None


async def _run_storyboard_gen_task(task_id: UUID, storyboard_ids: list[str], model: str, size: str, user_id: UUID, project_id: UUID, visual_style: str = ""):
    async with async_session() as db:
        from app.services.user_api_key import get_user_api_key

        result = await db.execute(select(GenTask).where(GenTask.id == task_id))
        task = result.scalar_one_or_none()
        if not task:
            return

        task.status = "running"
        await db.commit()

        key_data = await get_user_api_key(user_id, db)
        if not key_data:
            task.status = "failed"
            task.results = [{"error": "未配置 API Key"}]
            await db.commit()
            await _create_notification(
                db, user_id, "task_failed",
                f"分镜图生成失败",
                f"未配置 API Key，请先在配置页面设置",
                f"/config"
            )
            return

        api_key, base_url = key_data

        project_result = await db.execute(select(Project).where(Project.id == project_id))
        project = project_result.scalar_one_or_none()
        if project and not visual_style:
            visual_style = project.visual_style or ""
        resolved_visual_style = await resolve_visual_style_text(visual_style, user_id, db)

        results = []
        for sid in storyboard_ids:
            sb_result = await db.execute(select(Storyboard).where(Storyboard.id == UUID(sid)))
            sb = sb_result.scalar_one_or_none()
            if not sb or not sb.image_prompt:
                results.append({"id": sid, "success": False, "error": "无提示词"})
                task.fail_count += 1
                continue

            prompt = sb.image_prompt
            if resolved_visual_style:
                prompt = f"{sb.image_prompt}, {resolved_visual_style}"

            try:
                urls = await image_gen_service.generate(prompt=prompt, api_key=api_key, base_url=base_url, model=model, size=size)
                if urls:
                    persisted_url = await persist_remote_file(
                        urls[0],
                        f"storyboards/{project_id}",
                        fallback_extension=".png",
                    )
                    sb.image_url = persisted_url
                    asset = Asset(
                        user_id=user_id,
                        project_id=project_id,
                        name=f"分镜 #{sb.shot_number}",
                        asset_type="image",
                        category="storyboard",
                        file_url=persisted_url,
                        prompt=prompt,
                        model=model,
                        size=size,
                    )
                    db.add(asset)
                    results.append({"id": sid, "success": True, "url": persisted_url})
                    task.success_count += 1
                else:
                    results.append({"id": sid, "success": False, "error": "未返回结果"})
                    task.fail_count += 1
            except Exception as e:
                results.append({"id": sid, "success": False, "error": str(e)})
                task.fail_count += 1

            task.results = results
            await db.commit()

        # 最终状态
        if task.fail_count == 0:
            task.status = "completed"
        elif task.success_count == 0:
            task.status = "failed"
        else:
            task.status = "partial"

        task.results = results
        await db.commit()

        # 创建通知
        if task.status == "completed":
            await _create_notification(
                db, user_id, "task_complete",
                f"分镜图生成完成",
                f"成功生成 {task.success_count} 张分镜图",
                f"/tasks"
            )
        elif task.status == "failed":
            await _create_notification(
                db, user_id, "task_failed",
                f"分镜图生成失败",
                f"任务执行失败，请检查 API Key 和网络",
                f"/tasks"
            )
        elif task.status == "partial":
            await _create_notification(
                db, user_id, "task_complete",
                f"分镜图生成部分完成",
                f"成功 {task.success_count} 张，失败 {task.fail_count} 张",
                f"/tasks"
            )


@router.post("", response_model=GenTaskResponse, status_code=201)
async def create_task(
    req: CreateTaskRequest,
    background_tasks: BackgroundTasks,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    visual_style = ""
    project_result = await db.execute(select(Project).where(Project.id == UUID(req.project_id)))
    project = project_result.scalar_one_or_none()
    if project:
        visual_style = project.visual_style or ""

    task = GenTask(
        user_id=user.id,
        project_id=UUID(req.project_id),
        task_type=req.task_type,
        status="pending",
        total_count=len(req.storyboard_ids),
        model=req.model,
        size=req.size,
        params=req.params,
        results=[],
    )
    db.add(task)
    await db.commit()
    await db.refresh(task)

    if req.task_type == "storyboard" and req.storyboard_ids:
        background_tasks.add_task(
            _run_storyboard_gen_task,
            task.id, req.storyboard_ids, req.model, req.size, user.id, UUID(req.project_id), visual_style
        )

    return _to_response(task)


@router.post("/{task_id}/cancel")
async def cancel_task(
    task_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(GenTask).where(GenTask.id == UUID(task_id), GenTask.user_id == user.id)
    )
    task = result.scalar_one_or_none()
    if not task:
        raise HTTPException(status_code=404, detail="任务不存在")
    if task.status in ("completed", "failed", "cancelled"):
        raise HTTPException(status_code=400, detail="任务已结束，无法取消")

    task.status = "cancelled"
    await db.commit()
    return {"message": "已取消"}


@router.post("/{task_id}/retry", response_model=GenTaskResponse)
async def retry_task(
    task_id: str,
    background_tasks: BackgroundTasks,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(GenTask).where(GenTask.id == UUID(task_id), GenTask.user_id == user.id)
    )
    task = result.scalar_one_or_none()
    if not task:
        raise HTTPException(status_code=404, detail="任务不存在")

    # 收集失败项
    failed_ids = [r["id"] for r in (task.results or []) if not r.get("success")]
    if not failed_ids:
        raise HTTPException(status_code=400, detail="没有失败项可重试")

    task.status = "pending"
    task.fail_count = 0
    task.results = [r for r in (task.results or []) if r.get("success")]
    await db.commit()
    await db.refresh(task)

    if task.task_type == "storyboard":
        visual_style = ""
        project_result = await db.execute(select(Project).where(Project.id == task.project_id))
        project = project_result.scalar_one_or_none()
        if project:
            visual_style = project.visual_style or ""
        background_tasks.add_task(
            _run_storyboard_gen_task,
            task.id, failed_ids, task.model or "dall-e-3", task.size or "1024x1024", user.id, task.project_id, visual_style
        )

    return _to_response(task)


class VideoTaskStatusResponse(BaseModel):
    status: str
    progress: int
    video_url: str | None = None
    thumbnail_url: str | None = None
    error: str | None = None


@router.get("/video/{task_id}", response_model=VideoTaskStatusResponse)
async def get_video_task_status(
    task_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(GenTask).where(GenTask.id == UUID(task_id), GenTask.user_id == user.id)
    )
    task = result.scalar_one_or_none()
    if not task:
        raise HTTPException(status_code=404, detail="任务不存在")

    if task.status == "completed":
        video_url = None
        thumbnail_url = None
        if task.results and len(task.results) > 0:
            first_result = task.results[0]
            video_url = first_result.get("url")
            thumbnail_url = first_result.get("thumbnail_url")
        return VideoTaskStatusResponse(
            status="done",
            progress=100,
            video_url=video_url,
            thumbnail_url=thumbnail_url,
        )
    elif task.status == "failed":
        error_msg = "任务执行失败"
        if task.results and len(task.results) > 0:
            error_msg = task.results[0].get("error", error_msg)
        return VideoTaskStatusResponse(
            status="failed",
            progress=0,
            error=error_msg,
        )
    elif task.status == "running":
        progress = 50
        return VideoTaskStatusResponse(
            status="generating",
            progress=progress,
        )
    else:
        return VideoTaskStatusResponse(
            status="pending",
            progress=0,
        )
