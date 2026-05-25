import json
from typing import Any
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.episode import Episode
from app.models.project import Project
from app.models.project_script import ProjectScript
from app.models.project_script_history import ProjectScriptHistory
from app.models.project_script_message import ProjectScriptMessage
from app.models.subject import Subject
from app.schemas.project_script import ProjectScriptSplitPreviewItem
from app.services.llm import llm_service
from app.services.subject_extract import extract_subjects
from app.services.user_api_key import get_user_api_key
from app.services.visual_styles import resolve_visual_style_text


PROJECT_SCRIPT_CHAT_SYSTEM_PROMPT = """你是一位专业的影视编剧协作助手。

你的任务：
1. 基于项目设定、当前主剧本和历史对话，帮助用户完善整部剧本。
2. 回复应直接给出可用于剧本创作的内容和修改建议。
3. 如果用户要求改写剧本，请输出完整、可直接替换到主剧本编辑器中的 Markdown 文本。
4. 不要输出 JSON。"""


PROJECT_SCRIPT_SPLIT_SYSTEM_PROMPT = """你是一位专业的剧集策划与拆分编辑。

请把用户提供的整稿剧本拆解为多集预览，输出严格 JSON，不要包含任何额外文字：
{
  "episodes": [
    {
      "episode_number": 1,
      "title": "第1集标题",
      "summary": "本集梗概",
      "content": "该集完整 Markdown 剧本正文"
    }
  ]
}

要求：
- 按剧情自然段落拆分，保证每集独立可读。
- `episode_number` 从 1 递增。
- `title` 简洁明确。
- `summary` 1-3 句即可。
- `content` 必须是完整的 Markdown 剧本正文。
- 如果用户给了目标集数，尽量接近该集数，但以剧情合理为先。"""

SCRIPT_HISTORY_KIND = "script_content"
EPISODE_SNAPSHOT_KIND = "episode_snapshot"


def _clean_json_content(content: str) -> str:
    cleaned = content.strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.split("\n", 1)[1] if "\n" in cleaned else cleaned[3:]
        if cleaned.endswith("```"):
            cleaned = cleaned[:-3]
        cleaned = cleaned.strip()
    return cleaned


def _serialize_episode_snapshot_item(
    episode_number: int,
    title: str,
    content: str,
    summary: str | None = None,
) -> dict[str, Any]:
    return {
        "episode_number": int(episode_number),
        "title": title.strip() or f"第{episode_number}集",
        "summary": summary.strip() if isinstance(summary, str) and summary.strip() else None,
        "content": content.strip(),
    }


def _parse_episode_snapshot_payload(snapshot_payload: dict[str, Any] | None) -> list[ProjectScriptSplitPreviewItem]:
    items = (snapshot_payload or {}).get("items") or []
    parsed_items: list[ProjectScriptSplitPreviewItem] = []
    for index, item in enumerate(items, start=1):
        episode_number = item.get("episode_number") or index
        title = (item.get("title") or "").strip() or f"第{episode_number}集"
        content = (item.get("content") or "").strip()
        if not content:
            continue
        parsed_items.append(
            ProjectScriptSplitPreviewItem(
                episode_number=int(episode_number),
                title=title,
                summary=(item.get("summary") or "").strip() or None,
                content=content,
            )
        )
    parsed_items.sort(key=lambda item: item.episode_number)
    return parsed_items


async def get_or_create_project_script(project_id: str, db: AsyncSession) -> ProjectScript:
    result = await db.execute(
        select(ProjectScript).where(ProjectScript.project_id == UUID(project_id))
    )
    script = result.scalar_one_or_none()
    if script:
        return script

    script = ProjectScript(project_id=UUID(project_id))
    db.add(script)
    await db.commit()
    await db.refresh(script)
    return script


async def list_project_script_messages(project_script_id: UUID, db: AsyncSession) -> list[ProjectScriptMessage]:
    result = await db.execute(
        select(ProjectScriptMessage)
        .where(ProjectScriptMessage.project_script_id == project_script_id)
        .order_by(ProjectScriptMessage.created_at, ProjectScriptMessage.id)
    )
    return result.scalars().all()


async def append_project_script_message(
    project_script_id: UUID,
    role: str,
    content: str,
    message_type: str,
    db: AsyncSession,
) -> ProjectScriptMessage:
    message = ProjectScriptMessage(
        project_script_id=project_script_id,
        role=role,
        content=content,
        message_type=message_type,
    )
    db.add(message)
    await db.flush()
    return message


async def build_chat_messages(
    project: Project,
    project_script: ProjectScript,
    history: list[ProjectScriptMessage],
    user_message: str,
    db: AsyncSession,
) -> list[dict]:
    visual_style = await resolve_visual_style_text(project.visual_style, project.user_id, db)
    current_script = (project_script.content or project_script.parsed_content or "").strip()
    settings_hint = (
        f"项目名称：{project.name}\n"
        f"语言：{project.language}\n"
        f"视觉风格：{visual_style}"
    )

    messages: list[dict] = [
        {
            "role": "system",
            "content": f"{PROJECT_SCRIPT_CHAT_SYSTEM_PROMPT}\n\n{settings_hint}",
        }
    ]
    if current_script:
        messages.append(
            {
                "role": "system",
                "content": f"当前主剧本如下，若用户要求改写或优化，请基于此文本继续修改：\n\n{current_script}",
            }
        )

    for message in history[-20:]:
        messages.append({"role": message.role, "content": message.content})
    messages.append({"role": "user", "content": user_message})
    return messages


async def chat_with_project_script(
    project: Project,
    project_script: ProjectScript,
    user_message: str,
    model: str | None,
    apply_to_script: bool,
    db: AsyncSession,
) -> tuple[ProjectScript, ProjectScriptMessage, ProjectScriptMessage]:
    key_data = await get_user_api_key(project.user_id, db)
    if not key_data:
        raise HTTPException(status_code=400, detail="未配置 API Key，请先在设置中配置")

    api_key, base_url = key_data
    history = await list_project_script_messages(project_script.id, db)
    messages = await build_chat_messages(project, project_script, history, user_message, db)
    result = await llm_service.chat_completion(
        messages=messages,
        api_key=api_key,
        base_url=base_url,
        model=model,
        temperature=0.7,
    )
    assistant_content = result["choices"][0]["message"]["content"].strip()
    if not assistant_content:
        raise HTTPException(status_code=502, detail="模型未返回有效内容")

    user_msg = await append_project_script_message(project_script.id, "user", user_message, "chat", db)
    assistant_msg = await append_project_script_message(
        project_script.id, "assistant", assistant_content, "chat", db
    )
    project_script.source_type = "chat"
    if apply_to_script:
        project_script.content = assistant_content
        project_script.status = "parsed" if assistant_content else project_script.status
        await db.flush()
        await create_script_history(project_script, "chat", "AI 对话修改", db)
    await db.commit()
    await db.refresh(project_script)
    await db.refresh(user_msg)
    await db.refresh(assistant_msg)
    return project_script, user_msg, assistant_msg


async def split_project_script_preview(
    project: Project,
    project_script: ProjectScript,
    episode_count: int | None,
    model: str | None,
    db: AsyncSession,
) -> list[ProjectScriptSplitPreviewItem]:
    script_content = (project_script.content or project_script.parsed_content or "").strip()
    if not script_content:
        raise HTTPException(status_code=400, detail="主剧本为空，请先上传、编辑或与模型对话")

    key_data = await get_user_api_key(project.user_id, db)
    if not key_data:
        raise HTTPException(status_code=400, detail="未配置 API Key，请先在设置中配置")

    api_key, base_url = key_data
    visual_style = await resolve_visual_style_text(project.visual_style, project.user_id, db)
    user_content = (
        f"项目名称：{project.name}\n"
        f"语言：{project.language}\n"
        f"视觉风格：{visual_style}\n"
        f"目标集数：{episode_count if episode_count else '未指定'}\n\n"
        f"整稿剧本如下：\n\n{script_content}"
    )
    result = await llm_service.chat_completion(
        messages=[
            {"role": "system", "content": PROJECT_SCRIPT_SPLIT_SYSTEM_PROMPT},
            {"role": "user", "content": user_content},
        ],
        api_key=api_key,
        base_url=base_url,
        model=model,
        temperature=0.4,
    )
    content = _clean_json_content(result["choices"][0]["message"]["content"])
    try:
        payload = json.loads(content)
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=502, detail="AI 拆分结果格式无效") from exc

    items = payload.get("episodes") or []
    preview_items: list[ProjectScriptSplitPreviewItem] = []
    for index, item in enumerate(items, start=1):
        episode_number = item.get("episode_number") or index
        title = (item.get("title") or "").strip() or f"第{episode_number}集"
        episode_content = (item.get("content") or "").strip()
        if not episode_content:
            continue
        preview_items.append(
            ProjectScriptSplitPreviewItem(
                episode_number=int(episode_number),
                title=title,
                summary=(item.get("summary") or "").strip() or None,
                content=episode_content,
            )
        )

    if not preview_items:
        raise HTTPException(status_code=502, detail="AI 未返回有效的分集拆分结果")

    preview_items.sort(key=lambda item: item.episode_number)
    project_script.status = "split_ready"
    await append_project_script_message(
        project_script.id,
        "assistant",
        f"已生成 {len(preview_items)} 集拆分预览，可继续逐集修改后再确认应用。",
        "split_summary",
        db,
    )
    await db.commit()
    await db.refresh(project_script)
    return preview_items


async def apply_split_to_episodes(
    project_script: ProjectScript,
    items: list[ProjectScriptSplitPreviewItem],
    db: AsyncSession,
) -> tuple[int, int, int | None]:
    project_uuid = project_script.project_id
    existing_result = await db.execute(
        select(func.count(Episode.id)).where(Episode.project_id == project_uuid)
    )
    replaced_count = existing_result.scalar() or 0

    existing_items = await db.execute(
        select(Episode).where(Episode.project_id == project_uuid)
    )
    for episode in existing_items.scalars().all():
        await db.delete(episode)
    await db.flush()

    created_count = 0
    for item in items:
        episode = Episode(
            project_id=project_uuid,
            title=item.title,
            episode_number=item.episode_number,
            content=item.content,
            summary=item.summary,
            status="scripted",
        )
        db.add(episode)
        created_count += 1

    project_script.status = "split_applied"
    await append_project_script_message(
        project_script.id,
        "assistant",
        f"已将拆分结果应用为 {created_count} 个正式分集，覆盖原有 {replaced_count} 个分集。",
        "split_summary",
        db,
    )
    await db.commit()
    await db.refresh(project_script)
    return replaced_count, created_count, items[0].episode_number if items else None


async def create_episode_snapshot_history(
    script: ProjectScript,
    episodes: list[Episode],
    db: AsyncSession,
    source_detail: str | None = None,
) -> ProjectScriptHistory | None:
    snapshot_items = [
        _serialize_episode_snapshot_item(
            episode_number=episode.episode_number,
            title=episode.title,
            summary=episode.summary,
            content=episode.content or "",
        )
        for episode in sorted(episodes, key=lambda item: item.episode_number)
        if (episode.content or "").strip()
    ]
    if not snapshot_items:
        return None

    return await create_script_history(
        script=script,
        source_type=EPISODE_SNAPSHOT_KIND,
        source_detail=source_detail or f"覆盖前备份 {len(snapshot_items)} 个正式分集",
        db=db,
        snapshot_type=EPISODE_SNAPSHOT_KIND,
        snapshot_payload={"items": snapshot_items},
        content_override=script.content or script.parsed_content or "",
    )


async def finalize_project_script(
    project: Project,
    project_script: ProjectScript,
    episode_count: int | None,
    model: str | None,
    db: AsyncSession,
) -> tuple[list[ProjectScriptSplitPreviewItem], int, int, int | None, ProjectScriptHistory | None]:
    script_content = (project_script.content or project_script.parsed_content or "").strip()
    if not script_content:
        raise HTTPException(status_code=400, detail="主剧本为空，请先上传、编辑或与模型对话")

    existing_result = await db.execute(
        select(Episode)
        .where(Episode.project_id == project_script.project_id)
        .order_by(Episode.episode_number)
    )
    existing_episodes = existing_result.scalars().all()

    project_script.status = "finalized"
    await db.flush()
    await create_script_history(project_script, "finalize", "剧本定稿", db)

    backup_history = await create_episode_snapshot_history(
        project_script,
        existing_episodes,
        db,
        source_detail=f"定稿覆盖前备份 {len(existing_episodes)} 个正式分集" if existing_episodes else None,
    )

    preview_items = await split_project_script_preview(
        project=project,
        project_script=project_script,
        episode_count=episode_count,
        model=model,
        db=db,
    )
    replaced_count, created_count, selected_episode_number = await apply_split_to_episodes(
        project_script,
        preview_items,
        db,
    )
    await append_project_script_message(
        project_script.id,
        "assistant",
        f"已完成定稿，并自动拆解为 {created_count} 个正式分集。"
        + (f" 原有 {replaced_count} 个分集已备份到历史版本。" if replaced_count else ""),
        "split_summary",
        db,
    )
    await db.commit()
    await db.refresh(project_script)
    return preview_items, replaced_count, created_count, selected_episode_number, backup_history


async def extract_global_subjects_from_script(
    project: Project,
    project_script: ProjectScript,
    db: AsyncSession,
) -> tuple[list[Subject], list[Subject]]:
    script_content = (project_script.content or project_script.parsed_content or "").strip()
    if not script_content:
        raise HTTPException(status_code=400, detail="主剧本为空，请先上传、编辑或与模型对话")

    key_data = await get_user_api_key(project.user_id, db)
    if not key_data:
        raise HTTPException(status_code=400, detail="未配置 API Key，请先在设置中配置")

    api_key, base_url = key_data
    extracted = await extract_subjects(
        script_content,
        api_key=api_key,
        base_url=base_url,
        mode="global",
    )

    existing_result = await db.execute(
        select(Subject).where(Subject.project_id == project.id)
    )
    existing_subjects = existing_result.scalars().all()
    existing_map = {
        (subject.type, subject.name.strip().lower()): subject
        for subject in existing_subjects
    }

    created: list[Subject] = []
    updated: list[Subject] = []
    for item in extracted.get("characters", []):
        key = ("character", item["name"].strip().lower())
        subject = existing_map.get(key)
        if subject:
            subject.role = item.get("role")
            subject.description = item.get("description")
            subject.appearance = item.get("appearance")
            subject.personality = item.get("personality")
            subject.is_global = True
            subject.episode_id = None
            updated.append(subject)
        else:
            subject = Subject(
                project_id=project.id,
                episode_id=None,
                type="character",
                name=item["name"],
                role=item.get("role"),
                description=item.get("description"),
                appearance=item.get("appearance"),
                personality=item.get("personality"),
                is_global=True,
            )
            db.add(subject)
            created.append(subject)
            existing_map[key] = subject

    for item in extracted.get("scenes", []):
        key = ("scene", item["name"].strip().lower())
        subject = existing_map.get(key)
        if subject:
            subject.description = item.get("description")
            subject.time_setting = item.get("time")
            subject.atmosphere = item.get("atmosphere")
            subject.is_global = True
            subject.episode_id = None
            updated.append(subject)
        else:
            subject = Subject(
                project_id=project.id,
                episode_id=None,
                type="scene",
                name=item["name"],
                description=item.get("description"),
                time_setting=item.get("time"),
                atmosphere=item.get("atmosphere"),
                is_global=True,
            )
            db.add(subject)
            created.append(subject)
            existing_map[key] = subject

    for item in extracted.get("props", []):
        key = ("prop", item["name"].strip().lower())
        subject = existing_map.get(key)
        if subject:
            subject.description = item.get("description")
            subject.is_global = True
            subject.episode_id = None
            updated.append(subject)
        else:
            subject = Subject(
                project_id=project.id,
                episode_id=None,
                type="prop",
                name=item["name"],
                description=item.get("description"),
                is_global=True,
            )
            db.add(subject)
            created.append(subject)
            existing_map[key] = subject

    project_script.status = "subjects_extracted"
    await db.commit()
    for subject in created + updated:
        await db.refresh(subject)
    await db.refresh(project_script)
    return created, updated


async def create_script_history(
    script: ProjectScript,
    source_type: str,
    source_detail: str | None,
    db: AsyncSession,
    snapshot_type: str = SCRIPT_HISTORY_KIND,
    snapshot_payload: dict[str, Any] | None = None,
    content_override: str | None = None,
) -> ProjectScriptHistory | None:
    content = content_override if content_override is not None else (script.content or script.parsed_content or "")
    if not content.strip():
        return None

    result = await db.execute(
        select(func.coalesce(func.max(ProjectScriptHistory.version_number), 0))
        .where(ProjectScriptHistory.project_script_id == script.id)
    )
    max_version = result.scalar() or 0

    history = ProjectScriptHistory(
        project_script_id=script.id,
        version_number=max_version + 1,
        content=content,
        source_type=source_type,
        source_detail=source_detail,
        snapshot_type=snapshot_type,
        snapshot_payload=snapshot_payload,
    )
    db.add(history)
    await db.flush()
    return history


async def list_script_histories(
    project_script_id: UUID,
    db: AsyncSession,
) -> list[ProjectScriptHistory]:
    result = await db.execute(
        select(ProjectScriptHistory)
        .where(ProjectScriptHistory.project_script_id == project_script_id)
        .order_by(ProjectScriptHistory.version_number.desc())
    )
    return result.scalars().all()


async def get_script_history(
    history_id: str,
    project_script_id: UUID,
    db: AsyncSession,
) -> ProjectScriptHistory | None:
    result = await db.execute(
        select(ProjectScriptHistory).where(
            ProjectScriptHistory.id == UUID(history_id),
            ProjectScriptHistory.project_script_id == project_script_id,
        )
    )
    return result.scalar_one_or_none()


async def restore_script_history(
    script: ProjectScript,
    history_id: str,
    db: AsyncSession,
) -> ProjectScript:
    history = await get_script_history(history_id, script.id, db)
    if not history:
        raise HTTPException(status_code=404, detail="历史版本不存在")

    if history.snapshot_type == EPISODE_SNAPSHOT_KIND:
        await restore_episode_snapshot_history(script, history, db)
        return script

    script.content = history.content
    script.status = "parsed"
    script.source_type = "manual"
    await db.flush()

    await create_script_history(script, "manual", f"恢复到版本 {history.version_number}", db)
    await db.commit()
    await db.refresh(script)
    return script


async def restore_episode_snapshot_history(
    script: ProjectScript,
    history: ProjectScriptHistory,
    db: AsyncSession,
) -> ProjectScript:
    snapshot_items = _parse_episode_snapshot_payload(history.snapshot_payload)
    if not snapshot_items:
        raise HTTPException(status_code=400, detail="该历史版本不包含可恢复的分集快照")

    existing_result = await db.execute(
        select(Episode).where(Episode.project_id == script.project_id)
    )
    for episode in existing_result.scalars().all():
        await db.delete(episode)
    await db.flush()

    for item in snapshot_items:
        db.add(
            Episode(
                project_id=script.project_id,
                title=item.title,
                episode_number=item.episode_number,
                content=item.content,
                summary=item.summary,
                status="scripted",
            )
        )

    script.status = "split_applied"
    await db.flush()
    await create_script_history(script, "manual", f"恢复分集快照版本 {history.version_number}", db)
    await db.commit()
    await db.refresh(script)
    return script
