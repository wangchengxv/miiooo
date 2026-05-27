import json
import re

from app.services.llm import llm_service


DEFAULT_CAMERA = "中景"
DEFAULT_DURATION = 4.0

STORYBOARD_SYSTEM_PROMPT = """你是一位专业影视分镜师和剧本拆解师。

你的任务不是自由发挥，而是把给定剧本拆解成覆盖完整剧情的镜头列表。

硬性要求：
1. 必须严格按照剧本推进顺序拆镜，不能跳过关键动作、转折、情绪变化和重要台词。
2. 必须优先使用给定主体库中的原名填写 `characters`、`scene`、`props`，不要改写、不要使用别名。
3. 每个镜头都要对应剧本中的具体情节，不要写空泛镜头。
4. 镜头数必须精确满足要求。
5. 只输出合法 JSON，不要输出 markdown，不要解释说明。

输出 JSON 对象格式：
{
  "shots": [
    {
      "content": "镜头内容，中文，概括该镜头发生的剧情或动作",
      "shot_type": "narration|dialogue|action|transition",
      "camera": "远景|全景|中景|近景|特写",
      "duration": 4,
      "image_prompt": "English visual prompt for image generation",
      "characters": ["角色原名1", "角色原名2"],
      "scene": "场景原名",
      "props": ["道具原名1"],
      "beat_refs": [1, 2]
    }
  ]
}"""

STORYBOARD_REPAIR_PROMPT = """你需要修复上一轮分镜拆解结果。

要求：
1. 保持剧情顺序和核心内容不变。
2. 返回 EXACTLY {target_count} 个镜头。
3. 每个镜头都必须尽量覆盖提供的剧情节拍。
4. 继续优先使用主体库原名。
5. 只输出合法 JSON 对象，格式仍为 {"shots":[...]}。

当前问题：
- 期望镜头数：{target_count}
- 实际镜头数：{actual_count}

上一轮结果：
{existing_result}
"""


def _compact_whitespace(value: str) -> str:
    return re.sub(r"\s+", " ", value or "").strip()


def _truncate(value: str, limit: int) -> str:
    text = _compact_whitespace(value)
    if len(text) <= limit:
        return text
    return text[: limit - 1].rstrip() + "…"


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


def _extract_story_beats(script_content: str) -> list[str]:
    normalized = script_content.replace("\r\n", "\n").replace("\r", "\n")
    normalized = re.sub(r"[ \t]+", " ", normalized)
    blocks = [block.strip(" \n\t-") for block in re.split(r"\n{2,}", normalized) if block.strip()]

    beats: list[str] = []
    for block in blocks:
        line = re.sub(r"^#{1,6}\s*", "", block).strip()
        line = re.sub(r"^[（(【\[]?(第?\d+[场幕集话章节回]|Scene\s*\d+|SCENE\s*\d+)[）)\]】:：.\s-]*", "", line).strip()
        line = re.sub(r"^\d+[.)、]\s*", "", line).strip()
        if not line:
            continue

        segments = [seg.strip() for seg in re.split(r"(?<=[。！？!?；;])\s*", line) if seg.strip()]
        if not segments:
            segments = [line]

        for segment in segments:
            compact = _compact_whitespace(segment)
            if not compact:
                continue
            if len(compact) > 90:
                sub_segments = [part.strip() for part in re.split(r"[，,、]", compact) if part.strip()]
                merged = ""
                for part in sub_segments:
                    if not merged:
                        merged = part
                        continue
                    if len(merged) + len(part) + 1 <= 90:
                        merged = f"{merged}，{part}"
                    else:
                        beats.append(merged)
                        merged = part
                if merged:
                    beats.append(merged)
            else:
                beats.append(compact)

    deduped: list[str] = []
    seen: set[str] = set()
    for beat in beats:
        if len(beat) < 4:
            continue
        if beat in seen:
            continue
        deduped.append(beat)
        seen.add(beat)

    if deduped:
        return deduped[:18]

    fallback = _compact_whitespace(script_content)
    return [_truncate(fallback, 180)] if fallback else []


def _estimate_target_shot_count(script_content: str, beats: list[str]) -> int:
    text = _compact_whitespace(script_content)
    beat_count = len(beats)
    char_based = max(4, round(len(text) / 180)) if text else 4
    beat_based = max(4, min(beat_count, 12))
    target = max(char_based, beat_based)
    return max(4, min(target, 12))


def _serialize_subjects(title: str, items: list[dict], fields: list[str]) -> str:
    if not items:
        return f"{title}: []"
    normalized_items = []
    for item in items:
        normalized = {field: _compact_whitespace(str(item.get(field) or "")) for field in fields}
        normalized_items.append({key: value for key, value in normalized.items() if value})
    return f"{title}: {json.dumps(normalized_items, ensure_ascii=False)}"


def _build_user_prompt(
    *,
    script_content: str,
    characters: list[dict],
    scenes: list[dict],
    props: list[dict],
    visual_style: str,
    episode_title: str | None,
    episode_number: int | None,
    story_beats: list[str],
    target_shot_count: int,
) -> str:
    style_guidance = [
        f"视觉风格：{visual_style or '保持项目默认电影感风格'}",
        "角色一致性：同一角色在所有镜头中的外貌、服装、发型、年龄感必须一致",
        "场景一致性：同一场景的时间、天气、空间关系、光线、道具布置必须前后连贯",
        "提取原则：优先提取具体剧情动作、冲突、情绪变化和关键台词，不要只做抽象总结",
    ]
    beat_lines = "\n".join([f"{idx}. {beat}" for idx, beat in enumerate(story_beats, start=1)])
    episode_label = []
    if episode_number is not None:
        episode_label.append(f"分集序号：第 {episode_number} 集")
    if episode_title:
        episode_label.append(f"分集标题：{episode_title}")

    return (
        "请根据以下信息拆解分镜：\n"
        f"{chr(10).join(episode_label) if episode_label else '分集信息：未提供标题'}\n"
        f"目标镜头数：{target_shot_count}（必须精确返回这个数量）\n"
        "单镜头建议时长：3-6 秒，必要时允许 2-8 秒\n\n"
        "项目要求：\n"
        f"{chr(10).join(style_guidance)}\n\n"
        "主体库：\n"
        f"{_serialize_subjects('角色', characters, ['name', 'role', 'description', 'appearance', 'personality'])}\n"
        f"{_serialize_subjects('场景', scenes, ['name', 'description', 'time_setting', 'atmosphere'])}\n"
        f"{_serialize_subjects('道具', props, ['name', 'description', 'importance'])}\n\n"
        "剧本关键节拍（请优先覆盖这些节拍，并保持顺序）：\n"
        f"{beat_lines}\n\n"
        "原始剧本：\n"
        f"{script_content}\n\n"
        "补充规则：\n"
        "1. 如果一个节拍信息量很大，可以拆成多个镜头。\n"
        "2. 如果多个连续节拍描述的是同一瞬间，也可以合并到一个镜头，但必须保证整体剧情没有缺失。\n"
        "3. `beat_refs` 填写该镜头对应的节拍编号，便于回查。\n"
        "4. `image_prompt` 请用英文，强调主体、动作、构图、镜头景别、光线与氛围。\n"
        "5. 如果主体库里没有完全匹配的名称，字段允许留空，但不要凭空编造不存在的主体。"
    )


def _normalize_name_list(value: object) -> list[str]:
    if isinstance(value, str):
        candidates = re.split(r"[，,、/|]", value)
    elif isinstance(value, list):
        candidates = [str(item) for item in value]
    else:
        candidates = []

    normalized: list[str] = []
    seen: set[str] = set()
    for candidate in candidates:
        name = _compact_whitespace(candidate)
        if not name or name in seen:
            continue
        normalized.append(name)
        seen.add(name)
    return normalized


def _normalize_beat_refs(value: object) -> list[int]:
    if isinstance(value, int):
        return [value]
    if isinstance(value, str):
        parts = re.findall(r"\d+", value)
        return [int(part) for part in parts]
    if isinstance(value, list):
        refs: list[int] = []
        for item in value:
            if isinstance(item, int):
                refs.append(item)
            elif isinstance(item, str) and item.isdigit():
                refs.append(int(item))
        return refs
    return []


def _normalize_duration(value: object) -> float | None:
    if isinstance(value, (int, float)):
        duration = float(value)
    elif isinstance(value, str):
        match = re.search(r"\d+(?:\.\d+)?", value)
        duration = float(match.group()) if match else DEFAULT_DURATION
    else:
        return None

    if duration < 2:
        return 2.0
    if duration > 8:
        return 8.0
    return round(duration, 1)


def _infer_shot_type(content: str) -> str:
    if any(token in content for token in ("转场", "切到", "切至", "切换")):
        return "transition"
    if any(token in content for token in ("说", "问", "喊", "回答", "对白", "台词", "旁白")):
        return "dialogue"
    if any(token in content for token in ("跑", "冲", "打", "抱", "推开", "拿起", "进入", "离开", "跌倒", "追")):
        return "action"
    return "narration"


def _fallback_image_prompt(
    *,
    content: str,
    scene_name: str | None,
    character_names: list[str],
    prop_names: list[str],
    visual_style: str,
    camera: str,
) -> str:
    parts = [
        "cinematic storyboard frame",
        camera.lower(),
        visual_style or "film style",
    ]
    if scene_name:
        parts.append(f"scene {scene_name}")
    if character_names:
        parts.append(f"characters {', '.join(character_names[:3])}")
    if prop_names:
        parts.append(f"props {', '.join(prop_names[:3])}")
    parts.append(f"action {content}")
    parts.append("coherent lighting, dramatic composition, detailed environment")
    return _truncate(", ".join(parts), 320)


def _match_subject_names(text: str, subject_names: list[str]) -> list[str]:
    matched: list[str] = []
    for name in subject_names:
        if name and name in text and name not in matched:
            matched.append(name)
    return matched


def _post_process_shots(
    *,
    shots: list[dict],
    story_beats: list[str],
    characters: list[dict],
    scenes: list[dict],
    props: list[dict],
    visual_style: str,
    target_shot_count: int,
) -> list[dict]:
    character_names = [item.get("name", "") for item in characters]
    scene_names = [item.get("name", "") for item in scenes]
    prop_names = [item.get("name", "") for item in props]

    processed: list[dict] = []
    for index, shot in enumerate(shots):
        beat_refs = [ref for ref in _normalize_beat_refs(shot.get("beat_refs")) if 1 <= ref <= len(story_beats)]
        fallback_beat = story_beats[min(index, len(story_beats) - 1)] if story_beats else ""
        content = _compact_whitespace(str(shot.get("content") or "")) or fallback_beat
        combined_text = " ".join(
            filter(
                None,
                [
                    content,
                    _compact_whitespace(str(shot.get("scene") or "")),
                    _compact_whitespace(str(shot.get("image_prompt") or "")),
                ],
            )
        )

        shot_characters = _normalize_name_list(shot.get("characters")) or _match_subject_names(combined_text, character_names)
        shot_props = _normalize_name_list(shot.get("props")) or _match_subject_names(combined_text, prop_names)

        scene_name = _compact_whitespace(str(shot.get("scene") or ""))
        if not scene_name:
            inferred_scenes = _match_subject_names(combined_text, scene_names)
            scene_name = inferred_scenes[0] if inferred_scenes else None

        camera = _compact_whitespace(
            str(
                shot.get("camera")
                or shot.get("shot_size")
                or shot.get("shotSize")
                or shot.get("framing")
                or DEFAULT_CAMERA
            )
        )
        image_prompt = _compact_whitespace(str(shot.get("image_prompt") or shot.get("prompt") or shot.get("visualPrompt") or ""))
        if not image_prompt:
            image_prompt = _fallback_image_prompt(
                content=content,
                scene_name=scene_name,
                character_names=shot_characters,
                prop_names=shot_props,
                visual_style=visual_style,
                camera=camera,
            )

        processed.append(
            {
                "content": content or None,
                "shot_type": _compact_whitespace(str(shot.get("shot_type") or shot.get("type") or "")) or _infer_shot_type(content),
                "camera": camera,
                "duration": _normalize_duration(shot.get("duration")) or DEFAULT_DURATION,
                "image_prompt": image_prompt,
                "characters": shot_characters,
                "scene": scene_name or None,
                "props": shot_props,
                "beat_refs": beat_refs,
            }
        )

    if len(processed) > target_shot_count:
        return processed[:target_shot_count]

    if len(processed) < target_shot_count:
        for idx in range(len(processed), target_shot_count):
            fallback_source = ""
            if story_beats:
                fallback_source = story_beats[min(idx, len(story_beats) - 1)]
            elif shots:
                fallback_source = _truncate(_compact_whitespace(str(shots[-1].get("content") or "")), 120)
            fallback_beat = fallback_source or f"补足镜头 {idx + 1}"
            inferred_characters = _match_subject_names(fallback_beat, character_names)
            inferred_props = _match_subject_names(fallback_beat, prop_names)
            inferred_scenes = _match_subject_names(fallback_beat, scene_names)
            processed.append(
                {
                    "content": fallback_beat,
                    "shot_type": _infer_shot_type(fallback_beat),
                    "camera": DEFAULT_CAMERA,
                    "duration": DEFAULT_DURATION,
                    "image_prompt": _fallback_image_prompt(
                        content=fallback_beat,
                        scene_name=inferred_scenes[0] if inferred_scenes else None,
                        character_names=inferred_characters,
                        prop_names=inferred_props,
                        visual_style=visual_style,
                        camera=DEFAULT_CAMERA,
                    ),
                    "characters": inferred_characters,
                    "scene": inferred_scenes[0] if inferred_scenes else None,
                    "props": inferred_props,
                    "beat_refs": [min(idx + 1, len(story_beats))] if story_beats else [],
                }
            )

    return processed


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

        content = _compact_whitespace(
            str(
                item.get("content")
                or item.get("description")
                or item.get("shot_description")
                or item.get("actionSummary")
                or item.get("dialogue")
                or ""
            )
        )
        image_prompt = _compact_whitespace(str(item.get("image_prompt") or item.get("prompt") or item.get("visualPrompt") or ""))
        if not content and not image_prompt:
            continue

        normalized_shots.append(
            {
                "content": content or None,
                "shot_type": item.get("shot_type") or item.get("type"),
                "camera": item.get("camera") or item.get("shot_size") or item.get("shotSize") or item.get("framing"),
                "duration": item.get("duration"),
                "image_prompt": image_prompt or None,
                "characters": _normalize_name_list(item.get("characters")),
                "scene": _compact_whitespace(str(item.get("scene") or item.get("scene_name") or item.get("sceneName") or item.get("location") or "")) or None,
                "props": _normalize_name_list(item.get("props")),
                "beat_refs": _normalize_beat_refs(item.get("beat_refs") or item.get("beatRefs")),
            }
        )

    return normalized_shots


async def _call_storyboard_llm(
    *,
    messages: list[dict],
    api_key: str,
    base_url: str,
    model: str | None,
    temperature: float,
) -> tuple[list[dict], str]:
    result = await llm_service.chat_completion(
        messages=messages,
        api_key=api_key,
        base_url=base_url,
        model=model,
        temperature=temperature,
        max_tokens=4000,
    )
    content = result["choices"][0]["message"]["content"]
    payload = json.loads(_extract_json_content(content))
    return _normalize_shots_payload(payload), content


async def generate_storyboard(
    script_content: str,
    characters: list[dict],
    scenes: list[dict],
    props: list[dict],
    api_key: str,
    base_url: str = "https://api.onelinkai.cloud",
    model: str | None = None,
    visual_style: str = "",
    episode_title: str | None = None,
    episode_number: int | None = None,
) -> list[dict]:
    story_beats = _extract_story_beats(script_content)
    target_shot_count = _estimate_target_shot_count(script_content, story_beats)

    messages = [
        {"role": "system", "content": STORYBOARD_SYSTEM_PROMPT},
        {
            "role": "user",
            "content": _build_user_prompt(
                script_content=script_content,
                characters=characters,
                scenes=scenes,
                props=props,
                visual_style=visual_style,
                episode_title=episode_title,
                episode_number=episode_number,
                story_beats=story_beats,
                target_shot_count=target_shot_count,
            ),
        },
    ]

    shots, raw_content = await _call_storyboard_llm(
        messages=messages,
        api_key=api_key,
        base_url=base_url,
        model=model,
        temperature=0.4,
    )

    if len(shots) != target_shot_count:
        repair_prompt = STORYBOARD_REPAIR_PROMPT.format(
            target_count=target_shot_count,
            actual_count=len(shots),
            existing_result=_truncate(raw_content, 2200),
        )
        repair_messages = [
            {"role": "system", "content": STORYBOARD_SYSTEM_PROMPT},
            {
                "role": "user",
                "content": (
                    f"{_build_user_prompt(
                        script_content=script_content,
                        characters=characters,
                        scenes=scenes,
                        props=props,
                        visual_style=visual_style,
                        episode_title=episode_title,
                        episode_number=episode_number,
                        story_beats=story_beats,
                        target_shot_count=target_shot_count,
                    )}\n\n{repair_prompt}"
                ),
            },
        ]
        repaired_shots, _ = await _call_storyboard_llm(
            messages=repair_messages,
            api_key=api_key,
            base_url=base_url,
            model=model,
            temperature=0.2,
        )
        if repaired_shots:
            shots = repaired_shots

    processed_shots = _post_process_shots(
        shots=shots,
        story_beats=story_beats,
        characters=characters,
        scenes=scenes,
        props=props,
        visual_style=visual_style,
        target_shot_count=target_shot_count,
    )
    if not processed_shots:
        raise ValueError("AI 未返回有效分镜数据")
    return processed_shots
