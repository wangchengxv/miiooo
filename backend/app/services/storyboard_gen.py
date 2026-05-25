import json
import re

from app.services.llm import llm_service


STORYBOARD_SYSTEM_PROMPT = """你是一位专业的分镜师。根据剧本内容和主体信息，将剧本拆分为镜头列表。

输出要求：返回 JSON 数组，每个元素代表一个镜头，包含以下字段：
- content: 镜头文本（台词、旁白或动作描述）
- shot_type: 类型（narration/dialogue/action/transition）
- camera: 镜头（远景/全景/中景/近景/特写）
- duration: 预计时长（秒数，数字）
- image_prompt: 用于图片生成的画面描述（英文，详细描述画面内容、构图，光线、氛围）
- characters: 出现的角色名称列表
- scene: 场景名称
- props: 出现的道具名称列表

注意：
- 每个镜头 3-8 秒
- image_prompt 要具体描述画面，适合 AI 图片生成
- `characters`、`scene`、`props` 必须优先使用主体信息中已经给出的原名，不要改写、不要加前后缀、不要使用别名
- 如果主体信息中没有完全匹配的对象，可以留空，但不要因此返回空数组
- 只输出 JSON 数组，不要其他内容"""


def _extract_json_content(content: str) -> str:
    cleaned = content.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```[a-zA-Z0-9_-]*\n?", "", cleaned)
        cleaned = re.sub(r"\n?```$", "", cleaned).strip()

    if cleaned.startswith("[") and cleaned.endswith("]"):
        return cleaned
    if cleaned.startswith("{") and cleaned.endswith("}"):
        return cleaned

    start_candidates = [idx for idx in (cleaned.find("["), cleaned.find("{")) if idx != -1]
    if not start_candidates:
        return cleaned

    start_index = min(start_candidates)
    end_bracket = cleaned.rfind("]")
    end_brace = cleaned.rfind("}")
    end_index = max(end_bracket, end_brace)
    if end_index >= start_index:
        return cleaned[start_index : end_index + 1]
    return cleaned


def _normalize_shots_payload(payload: object) -> list[dict]:
    if isinstance(payload, list):
        candidate_items = payload
    elif isinstance(payload, dict):
        candidate_items = payload.get("shots") or payload.get("storyboards") or payload.get("items") or []
    else:
        candidate_items = []

    if not isinstance(candidate_items, list):
        return []

    normalized_shots: list[dict] = []
    for item in candidate_items:
        if not isinstance(item, dict):
            continue

        content = (item.get("content") or item.get("description") or item.get("shot_description") or "").strip()
        image_prompt = (item.get("image_prompt") or item.get("prompt") or "").strip()
        if not content and not image_prompt:
            continue

        characters = item.get("characters")
        if isinstance(characters, str):
            characters = [characters]
        elif not isinstance(characters, list):
            characters = []

        props = item.get("props")
        if isinstance(props, str):
            props = [props]
        elif not isinstance(props, list):
            props = []

        normalized_shots.append(
            {
                "content": content or None,
                "shot_type": item.get("shot_type") or item.get("type"),
                "camera": item.get("camera"),
                "duration": item.get("duration"),
                "image_prompt": image_prompt or None,
                "characters": [str(name).strip() for name in characters if str(name).strip()],
                "scene": (item.get("scene") or item.get("scene_name") or None),
                "props": [str(name).strip() for name in props if str(name).strip()],
            }
        )

    return normalized_shots


async def generate_storyboard(
    script_content: str,
    characters: list[dict],
    scenes: list[dict],
    props: list[dict],
    api_key: str,
    base_url: str = "https://api.onelinkai.cloud",
    model: str | None = None,
    visual_style: str = "",
) -> list[dict]:
    context_parts = []
    if characters:
        char_info = ", ".join(
            [
                " / ".join(
                    filter(
                        None,
                        [
                            c["name"],
                            c.get("role"),
                            c.get("description"),
                            c.get("appearance"),
                        ],
                    )
                )
                for c in characters
            ]
        )
        context_parts.append(f"角色：{char_info}")
    if scenes:
        scene_info = ", ".join(
            [
                " / ".join(
                    filter(
                        None,
                        [
                            s["name"],
                            s.get("description"),
                            s.get("time_setting"),
                            s.get("atmosphere"),
                        ],
                    )
                )
                for s in scenes
            ]
        )
        context_parts.append(f"场景：{scene_info}")
    if props:
        prop_info = ", ".join(
            [
                " / ".join(
                    filter(
                        None,
                        [
                            p["name"],
                            p.get("description"),
                            p.get("importance"),
                        ],
                    )
                )
                for p in props
            ]
        )
        context_parts.append(f"道具：{prop_info}")

    style_guidance = []
    if visual_style:
        style_guidance.append(f"视觉风格提示：{visual_style}")
    style_guidance.append("角色一致性：必须保持同一角色在所有镜头中的外貌特征、服装、发型等完全一致")
    style_guidance.append("场景一致性：必须保持同一场景在所有镜头中的环境、道具布置、光线氛围完全一致")

    context = "\n".join(context_parts)
    style_text = "\n".join(style_guidance)

    messages = [
        {"role": "system", "content": STORYBOARD_SYSTEM_PROMPT},
        {"role": "user", "content": f"项目全局设定：\n{style_text}\n\n主体信息：\n{context}\n\n剧本内容：\n{script_content}"},
    ]

    result = await llm_service.chat_completion(
        messages=messages,
        api_key=api_key,
        base_url=base_url,
        model=model,
        temperature=0.7,
        max_tokens=4000,
    )
    content = result["choices"][0]["message"]["content"]
    payload = json.loads(_extract_json_content(content))
    shots = _normalize_shots_payload(payload)
    if not shots:
        raise ValueError("AI 未返回有效分镜数据")
    return shots
