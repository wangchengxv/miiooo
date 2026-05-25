import json

from app.services.llm import llm_service


EXTRACT_SYSTEM_PROMPT = """你是一位专业的影视剧本分析师。从给定的剧本内容中提取所有主体（角色、场景、道具）。

输出严格的 JSON 格式，不要包含任何其他文字：
{
  "characters": [
    {"name": "角色名", "role": "主角/配角/路人", "description": "简短描述", "appearance": "外貌描述", "personality": "性格特点"}
  ],
  "scenes": [
    {"name": "场景名", "description": "场景描述", "time": "白天/夜晚/黄昏等", "atmosphere": "氛围"}
  ],
  "props": [
    {"name": "道具名", "description": "道具描述", "owner": "所属角色或场景"}
  ]
}

规则：
- 只提取剧本中明确出现或暗示的主体
- 角色名使用剧本中的原名
- 场景名简洁概括（如"咖啡店内"、"街道"）
- 道具只提取有剧情意义的物品
- 如果某个类别没有内容，返回空数组"""

GLOBAL_EXTRACT_SYSTEM_PROMPT = """你是一位专业的影视剧本分析师。请从整部剧本中提取项目级主体（角色、场景、道具）。

输出严格的 JSON 格式，不要包含任何其他文字：
{
  "characters": [
    {"name": "角色名", "role": "主角/配角/反派", "description": "人物定位", "appearance": "外貌描述", "personality": "性格特点"}
  ],
  "scenes": [
    {"name": "场景名", "description": "场景描述", "time": "白天/夜晚/黄昏等", "atmosphere": "氛围"}
  ],
  "props": [
    {"name": "道具名", "description": "道具描述", "owner": "所属角色或场景"}
  ]
}

规则：
- 提取整部剧本中反复出现或具有视觉意义的主体
- 优先保留项目全局可复用的角色、场景、道具
- 如果同名主体多次出现，只保留一条综合描述
- 如果某个类别没有内容，返回空数组"""


async def extract_subjects(
    script_content: str,
    api_key: str,
    base_url: str = "https://api.onelinkai.cloud",
    model: str | None = None,
    mode: str = "episode",
) -> dict:
    if not script_content or not script_content.strip():
        return {"characters": [], "scenes": [], "props": []}

    system_prompt = GLOBAL_EXTRACT_SYSTEM_PROMPT if mode == "global" else EXTRACT_SYSTEM_PROMPT
    messages = [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": f"请从以下剧本中提取主体：\n\n{script_content}"},
    ]

    result = await llm_service.chat_completion(
        messages=messages,
        api_key=api_key,
        base_url=base_url,
        model=model,
        temperature=0.3,
    )
    content = result["choices"][0]["message"]["content"]

    content = content.strip()
    if content.startswith("```"):
        content = content.split("\n", 1)[1] if "\n" in content else content[3:]
        if content.endswith("```"):
            content = content[:-3]
        content = content.strip()

    return json.loads(content)
