# Miioo 后端 API 接入文档

本文档面向“另一版本前端”的接入同学，基于当前 `backend/app` 实际代码整理，覆盖认证、通用约定、上传下载、任务轮询，以及全部已注册 API 模块。

## 1. 基础信息

- 服务基地址：`http://localhost:8000`
- API 统一前缀：`/api`
- 静态文件前缀：`/uploads`
- 在线调试文档：`/docs`
- OpenAPI JSON：`/openapi.json`
- 鉴权方式：`Authorization: Bearer <access_token>`

## 2. 认证与 Token 规则

### 2.1 Token 机制

- 采用 JWT
- `token_type` 固定为 `bearer`
- 同时存在两类 token：
  - `access_token`：业务接口鉴权
  - `refresh_token`：刷新登录态

### 2.2 需要鉴权的接口

除 `auth` 登录注册相关、`/api/images/upload` 以外，绝大多数业务接口都要求登录。

### 2.3 Header 示例

```http
Authorization: Bearer eyJhbGciOi...
Content-Type: application/json
```

## 3. 通用约定

### 3.1 响应风格

- 列表接口通常返回数组，或 `list + total + page + has_more`
- 删除、标记已读、取消任务等动作接口通常返回：

```json
{
  "message": "操作成功"
}
```

- 任务类接口通常返回：

```json
{
  "id": "uuid",
  "status": "pending",
  "total_count": 4,
  "success_count": 0,
  "fail_count": 0
}
```

### 3.2 错误格式

FastAPI 默认错误响应，前端重点读取 `detail`：

```json
{
  "detail": "项目不存在"
}
```

常见状态码：

- `400` 参数错误、业务校验失败
- `401` 未登录或 token 无效
- `403` 资源不可操作
- `404` 资源不存在
- `422` 请求体校验失败
- `500` 服务内部错误
- `502` 上游模型服务异常

### 3.3 时间与 ID

- 主键基本都是 UUID 字符串
- 时间字段基本为 ISO 字符串，如：

```json
"created_at": "2026-05-17T10:20:30.123456"
```

### 3.4 命名兼容

部分工作台与创作接口同时返回 `snake_case` 和 `camelCase`，用于兼容不同前端实现，例如：

- `page_size` / `pageSize`
- `has_more` / `hasMore`
- `is_liked` / `isLiked`

### 3.5 上传文件访问

- 上传或生成后的媒体，一般会返回 `file_url` 或 `url`
- 若值形如 `/uploads/images/xxx.png`，前端应拼接服务域名访问：
  - `http://localhost:8000/uploads/images/xxx.png`

## 4. 常用枚举与业务口径

### 4.1 画幅比例

- `16:9`
- `9:16`
- `1:1`
- `4:3`

### 4.2 模型分类

- `chat`
- `image`
- `video`
- `voice`

### 4.3 主体类型

- `character`
- `scene`
- `prop`

### 4.4 资产类型

- `image`
- `video`
- `audio`
- `document`

### 4.5 常见资产分类

当前代码中常见分类包括：

- `character`
- `scene`
- `prop`
- `storyboard`
- `reference`

### 4.6 项目设定枚举

- `dialogue_density`: `low | medium | high`
- `shot_rhythm`: `slow | medium | fast`

## 5. 分页、上传、下载、轮询规则

### 5.1 分页

常见分页参数：

- `page`：页码，从 `1` 开始
- `page_size`：每页数量，通常最大 `100`

常见返回：

```json
{
  "list": [],
  "total": 0,
  "page": 1,
  "page_size": 20,
  "has_more": false,
  "pageSize": 20,
  "hasMore": false
}
```

### 5.2 文件上传

常见上传方式：

- `multipart/form-data`
- 字段名通常为 `file`

常见限制：

- 图片：`jpg/jpeg/png/gif/webp`
- 全局图片上传接口限制约 `5MB`
- 创作/工作台图片上传限制约 `20MB`
- 文档上传支持：`txt/md/markdown/docx`

### 5.3 下载

下载类接口有两种形式：

- 返回文件流 / ZIP
- 返回重定向到真实 `file_url`

前端对接建议：

- 浏览器环境：直接 `window.open(url)` 或 `a.download`
- 若接口要求鉴权：使用带 token 的请求拿到 blob 下载

### 5.4 任务轮询

项目中存在三类常见轮询：

- 通用任务：`/api/tasks/{task_id}`
- 项目工作台图片任务：`/api/projects/{project_id}/workbench/tasks/{task_id}`
- 创作模块图片/视频任务：
  - `/api/creation/tasks/{task_id}`
  - `/api/creation/videos/tasks/{task_id}`

推荐策略：

- 生成后立即开始轮询
- 轮询间隔 `2~3s`
- 遇到终态停止：`completed / failed / cancelled / partial`

## 6. 鉴权模块 `auth`

路由前缀：`/api/auth`

### 6.1 注册

- 方法：`POST`
- 路径：`/api/auth/register`
- 鉴权：否

请求体：

```json
{
  "phone": "13800000000",
  "password": "123456",
  "nickname": "创作者A"
}
```

返回：

```json
{
  "access_token": "xxx",
  "refresh_token": "xxx",
  "token_type": "bearer"
}
```

### 6.2 账号密码登录

- 方法：`POST`
- 路径：`/api/auth/login`
- 鉴权：否

请求体：

```json
{
  "phone": "13800000000",
  "password": "123456"
}
```

### 6.3 发送验证码

- 方法：`POST`
- 路径：`/api/auth/send-code`
- 鉴权：否
- 说明：后端会生成 6 位验证码并通过腾讯云短信真实发送；60 秒内不可重复发送

请求体：

```json
{
  "phone": "13800000000"
}
```

返回重点：

- `message`：发送结果提示
- `expires_in`：验证码有效期（秒）
- `debug_code`：仅开发态开启时返回，便于本地联调；正式环境不返回

### 6.4 验证码登录

- 方法：`POST`
- 路径：`/api/auth/verify-code-login`
- 鉴权：否

请求体：

```json
{
  "phone": "13800000000",
  "code": "123456"
}
```

### 6.5 创建微信扫码登录会话

- 方法：`GET`
- 路径：`/api/auth/wechat/qrcode`
- 鉴权：否

返回重点：

- `session_id`
- `qr_code_value`
- `expires_in`
- `status`

### 6.6 轮询扫码状态

- 方法：`GET`
- 路径：`/api/auth/wechat/poll/{session_id}`
- 鉴权：否

状态值常见：

- `pending`
- `confirmed`
- `expired`

当 `confirmed` 时会返回 token。

### 6.7 确认扫码登录

- 方法：`POST`
- 路径：`/api/auth/wechat/confirm`
- 鉴权：否

请求体：

```json
{
  "session_id": "xxx",
  "phone": "13800000000",
  "nickname": "微信用户"
}
```

### 6.8 刷新 Token

- 方法：`POST`
- 路径：`/api/auth/refresh`
- 鉴权：否

请求体：

```json
{
  "refresh_token": "xxx"
}
```

### 6.9 获取当前用户信息

- 方法：`GET`
- 路径：`/api/auth/me`
- 鉴权：是

返回重点：

- `id`
- `phone`：脱敏手机号
- `nickname`
- `avatar_url`
- `has_api_configured`

## 7. 用户模块 `users`

路由前缀：`/api/users`

### 7.1 更新个人资料

- `PATCH /api/users/me`

请求体字段：

- `nickname?`
- `avatar_url?`

### 7.2 注销账号

- `DELETE /api/users/me`

说明：

- 为软删除语义
- 注销后账户不可继续登录

## 8. 服务商模块 `providers`

路由前缀：`/api/providers`

### 8.1 获取服务商列表

- `GET /api/providers`

返回字段重点：

- `id`
- `name`
- `provider_type`
- `base_url`
- `api_key_masked`
- `is_enabled`
- `default_image_watermark`
- `default_video_watermark`
- `is_connected`
- `last_tested_at`

说明：

- `default_image_watermark` / `default_video_watermark` 为服务商级默认 AI 水印开关
- 当前默认值均为 `false`
- 图片/视频生成接口在未显式传 `watermark` 时，会自动继承对应 provider 默认值
- 图片/视频生成链路会按“当前所选模型 -> provider”反查对应服务商凭证，不再默认固定绑到 `OneLinkAI`

### 8.2 新建服务商

- `POST /api/providers`

请求体：

```json
{
  "name": "OneLinkAI",
  "provider_type": "onelinkai",
  "base_url": "https://api.onelinkai.com/v1",
  "api_key": "sk-xxx"
}
```

### 8.3 更新服务商

- `PATCH /api/providers/{provider_id}`

可更新字段：

- `name`
- `base_url`
- `api_key`
- `is_enabled`
- `default_image_watermark`
- `default_video_watermark`

### 8.4 删除服务商

- `DELETE /api/providers/{provider_id}`

### 8.5 测试连通性

- `POST /api/providers/{provider_id}/test`

### 8.6 一键配置默认服务商与模型

- `POST /api/providers/oneclick-setup`

请求体：

```json
{
  "api_key": "sk-xxx"
}
```

返回重点：

- `provider`
- `models`
- `test_success`
- `test_message`

### 8.7 AI Ping 一键配置配音模型

- `POST /api/providers/aiping-setup`

请求体：

```json
{
  "api_key": "sk-xxx"
}
```

返回重点：

- `provider`
- `models`
- `test_success`
- `test_message`

说明：

- 保存后会自动创建或更新 `AI Ping` provider，并启用该 provider
- 当前会自动同步并启用预置配音模型 `MiniMax-Speech-2.8-hd`
- 连通性测试会按 AI Ping 真实 TTS 协议调用 `/api/v1/audio/speech`，而不是走 OpenAI `/v1/models`

### 8.8 Vidu 官方一键配置图片/视频模型

- `POST /api/providers/vidu-setup`

请求体：

```json
{
  "api_key": "sk-xxx"
}
```

返回重点：

- `provider`
- `models`
- `test_success`
- `test_message`

说明：

- 保存后会自动创建或更新官方 `Vidu` provider，并启用该 provider
- 当前会自动同步官方预置模型到 `image` / `video` 分类，供创作页、主体页、分镜页、工作台等多个入口复用
- 一个 `Vidu API Key` 可复用多个官方 Vidu 模型，不需要为每个模型单独建 provider
- 连通性测试会按 Vidu 官方协议发送 `Authorization: Token {api_key}`，并走官方 `/ent/v2/...` 路径，而不是 OpenAI `/v1/models`

## 9. 模型配置模块 `models`

路由前缀：`/api/models`

### 9.1 获取模型列表

- `GET /api/models`

常用查询参数：

- `category?`

补充说明：

- 若当前用户已配置 `OneLinkAI`、`AI Ping` 或官方 `Vidu` provider，后端会在读取模型列表前自动补齐对应预置模型
- `AI Ping` 当前会自动补齐 `MiniMax-Speech-2.8-hd` 到 `voice` 分类
- 官方 `Vidu` 当前会自动补齐图片模型 `image-vidu-q2`，以及视频模型 `viduq3-pro / viduq3-turbo / viduq3-pro-fast / viduq3-mix / viduq2-pro / viduq2-turbo`
- `OneLinkAI` 不再同步 `TTS-1`；旧库里若仍有 `tts-1` 记录，会在读取模型列表时自动禁用，避免继续暴露到前端
- 兼容旧请求：若历史前端仍传 `model=tts-1`，后端会优先回退到当前已启用的 `voice` 默认模型，而不是直接把旧模型继续暴露出来

### 9.2 新建模型

- `POST /api/models`

请求体：

```json
{
  "provider_id": "uuid",
  "name": "GPT-4.1",
  "model_id": "gpt-4.1",
  "category": "chat",
  "description": "对话模型",
  "is_enabled": true,
  "is_default": false
}
```

### 9.3 更新模型

- `PATCH /api/models/{model_id}`

可更新字段：

- `is_enabled`
- `is_default`
- `name`
- `description`

补充说明：

- 当 `is_default=true` 时，后端会自动清理同分类下其它默认模型，并确保当前模型处于启用状态
- 当禁用当前默认模型，或显式传 `is_default=false` 时，会同步清掉该模型的默认标记，避免“默认模型已停用”这种失真状态

### 9.4 删除模型

- `DELETE /api/models/{model_id}`

### 9.5 获取默认模型集合

- `GET /api/models/defaults`

## 10. 项目模块 `projects`

路由前缀：`/api/projects`

### 10.1 获取项目列表

- `GET /api/projects`

常用查询参数：

- `keyword?`
- `search?`

返回重点：

- 项目基本信息
- 封面
- 画幅比例
- 风格
- 时间字段

### 10.2 新建项目

- `POST /api/projects`

请求体：

```json
{
  "name": "短剧项目 A",
  "description": "项目描述",
  "aspect_ratio": "16:9",
  "visual_style": "电影感",
  "project_type": "video",
  "cover_url": "/uploads/images/demo.png"
}
```

说明：

- `visual_style` 支持三种值：
  - 内置风格 ID，例如 `xianxia-3d`
  - 用户自定义风格值，例如 `custom:{style_id}`
  - 兼容旧数据的自由文本
- 项目相关返回会额外携带 `visual_style_label`，用于前端直接展示风格名称

### 10.3 获取项目详情

- `GET /api/projects/{project_id}`

### 10.4 更新项目

- `PATCH /api/projects/{project_id}`

可更新字段：

- `name`
- `description`
- `cover_url`
- `aspect_ratio`
- `visual_style`
- `project_type`
- `language`
- `notes`
- `status`

### 10.5 删除项目

- `DELETE /api/projects/{project_id}`

### 10.6 获取项目概览

- `GET /api/projects/{project_id}/overview`

适合首页/项目总览页使用，返回重点：

- `asset_counts`
- `storyboard_thumbnails`
- `episode_progress`

### 10.7 打包下载项目资产

- `POST /api/projects/{project_id}/assets/download`

说明：

- 返回 ZIP 文件流
- 会按资产类别打包
- 适合项目归档/整包下载

## 11. 项目设定模块 `project_settings`

路由前缀：`/api/projects/{project_id}/settings`

### 11.1 获取项目全局设定

- `GET /api/projects/{project_id}/settings`

返回字段重点：

- `script_tone`
- `dialogue_density`
- `shot_rhythm`
- `character_consistency`
- `scene_consistency`
- `output_format`

### 11.2 更新项目全局设定

- `PUT /api/projects/{project_id}/settings`

请求体示例：

```json
{
  "script_tone": "热血、节奏快",
  "dialogue_density": "medium",
  "shot_rhythm": "fast",
  "character_consistency": true,
  "scene_consistency": true,
  "output_format": "短视频"
}
```

## 12. 分集模块 `episodes`

路由前缀：`/api/projects/{project_id}/episodes`

### 12.1 获取分集列表

- `GET /api/projects/{project_id}/episodes`

### 12.2 新建分集

- `POST /api/projects/{project_id}/episodes`

请求体：

```json
{
  "title": "第1集",
  "episode_number": 1,
  "content": "",
  "summary": ""
}
```

### 12.3 更新分集

- `PATCH /api/projects/{project_id}/episodes/{episode_id}`

可更新字段：

- `title`
- `content`
- `summary`
- `status`

常见状态：

- `draft`
- `scripted`
- `extracted`
- `storyboarded`

### 12.4 删除分集

- `DELETE /api/projects/{project_id}/episodes/{episode_id}`

### 12.5 AI 生成分集剧本

- `POST /api/projects/{project_id}/episodes/{episode_id}/generate`

请求体重点：

- `prompt`
- `model?`

### 12.6 流式生成分集剧本

- `POST /api/projects/{project_id}/episodes/{episode_id}/generate/stream`

说明：

- 流式返回
- 适合编辑器增量展示

## 13. 剧本上传模块 `upload`

路由前缀：`/api/projects/{project_id}/episodes`

### 13.1 上传剧本文档

- `POST /api/projects/{project_id}/episodes/{episode_id}/upload`
- Content-Type：`multipart/form-data`

表单字段：

- `file`

支持格式：

- `txt`
- `md`
- `markdown`
- `docx`

效果：

- 解析文件内容
- 写入对应分集 `content`

## 14. 主体模块 `subjects`

路由前缀：`/api/projects/{project_id}/subjects`

### 14.1 获取主体列表

- `GET /api/projects/{project_id}/subjects`

常用筛选参数：

- `type?`
- `episode_id?`
- `keyword?`

### 14.2 获取主体详情

- `GET /api/projects/{project_id}/subjects/{subject_id}`

返回重点：

- `subject`
- `primary_image`
- `candidate_images`
- `reference_images`
- `latest_generate_config`

### 14.3 新建主体

- `POST /api/projects/{project_id}/subjects`

主体通用字段很多，最常用的是：

```json
{
  "type": "character",
  "name": "主角",
  "role": "主角",
  "description": "高中生，热血",
  "appearance": "黑发，校服",
  "personality": "冲动，正义感强",
  "prompt": "二次元热血少年",
  "episode_id": "uuid",
  "is_global": true,
  "voice_id": "uuid"
}
```

按类型扩展字段：

- 角色：`age` `gender` `background`
- 场景：`scene_type` `time_setting` `atmosphere`
- 道具：`importance` `owner_subject_id`

### 14.4 更新主体

- `PATCH /api/projects/{project_id}/subjects/{subject_id}`

支持大部分字段按需更新。

### 14.5 删除主体

- `DELETE /api/projects/{project_id}/subjects/{subject_id}`

### 14.6 从分集剧本提取主体

- `POST /api/projects/{project_id}/subjects/extract`

用途：

- 从某一集剧本中提取角色/场景/道具

### 14.7 上传主体参考图

- `POST /api/projects/{project_id}/subjects/{subject_id}/reference-images/upload`
- Content-Type：`multipart/form-data`

### 14.8 绑定已有资产为参考图

- `POST /api/projects/{project_id}/subjects/{subject_id}/reference-images/bind`

请求体：

```json
{
  "asset_ids": ["uuid1", "uuid2"],
  "primary_asset_id": "uuid1"
}
```

### 14.9 生成主体图片

- `POST /api/projects/{project_id}/subjects/{subject_id}/generate-image`

请求体示例：

```json
{
  "prompt": "电影感女性角色立绘",
  "model": "gpt-image-2",
  "size": "1024x1024",
  "watermark": false,
  "ratio": "1:1",
  "resolution": "1K",
  "generation_mode": "single",
  "reference_mode": "subject"
}
```

### 14.10 获取主体图片列表

- `GET /api/projects/{project_id}/subjects/{subject_id}/images`

### 14.11 设置主体定版图

- `PATCH /api/projects/{project_id}/subjects/{subject_id}/images/{image_id}/set-primary`

### 14.12 删除主体图片

- `DELETE /api/projects/{project_id}/subjects/{subject_id}/images/{image_id}`

### 14.13 下载主体图片

- `GET /api/projects/{project_id}/subjects/{subject_id}/images/{image_id}/download`

### 14.14 批量生成主体图

- `POST /api/projects/{project_id}/subjects/batch-generate`

请求体重点：

- `subject_ids`
- `prompt?`
- `model?`
- `size?`
- `watermark?`

### 14.15 复制主体

- `POST /api/projects/{project_id}/subjects/{subject_id}/duplicate`

请求体：

```json
{
  "target_episode_id": "uuid",
  "as_global": false
}
```

## 15. 资产模块 `assets`

路由前缀：`/api/assets`

### 15.1 获取资产列表

- `GET /api/assets`

常用查询参数：

- `project_id?`
- `asset_type?`
- `category?`
- `is_starred?`
- `keyword?`
- `page?`
- `page_size?`

### 15.2 获取资产详情

- `GET /api/assets/{asset_id}`

### 15.3 新建资产记录

- `POST /api/assets`

请求体示例：

```json
{
  "project_id": "uuid",
  "subject_id": "uuid",
  "name": "角色定版图",
  "asset_type": "image",
  "category": "character",
  "file_url": "/uploads/images/demo.png",
  "thumbnail_url": "/uploads/images/demo-thumb.png",
  "prompt": "电影感角色立绘",
  "model": "gpt-image-2",
  "size": "1024x1024",
  "is_primary": true,
  "is_starred": false,
  "metadata_json": {
    "source": "manual"
  },
  "description": "角色主视觉"
}
```

### 15.4 更新资产

- `PATCH /api/assets/{asset_id}`

可更新字段：

- `name`
- `is_primary`
- `is_starred`
- `category`
- `metadata_json`
- `subject_id`
- `description`
- `reference_image_urls`

### 15.5 删除资产

- `DELETE /api/assets/{asset_id}`

### 15.6 批量删除资产

- `POST /api/assets/batch-delete`

请求体：

```json
{
  "asset_ids": ["uuid1", "uuid2"]
}
```

### 15.7 提取视频首帧/尾帧

- `POST /api/assets/{asset_id}/extract-frame`
- 鉴权：是

请求体：

```json
{
  "position": "first"
}
```

字段说明：

- `position`：仅支持 `first | last`

行为说明：

- 仅支持 `asset_type = video` 的资产
- 后端会基于托管视频文件真实提取首帧或尾帧
- 提取结果会新建一条 `image` 资产并返回该图片资产信息
- 若源视频属于创作来源，提取后的图片会进入创作图片列表；否则按原资产归属进入对应资产域

常见错误：

- `400`：不是视频资产，或 `position` 非法
- `404`：资产不存在，或底层托管视频文件不存在
- `500`：FFmpeg/FFprobe 缺失，或提帧过程失败

## 16. 分镜模块 `storyboards`

路由前缀：`/api/projects/{project_id}/storyboards`

### 16.1 获取分镜列表

- `GET /api/projects/{project_id}/storyboards`

常用参数：

- `episode_id?`

### 16.2 新建分镜

- `POST /api/projects/{project_id}/storyboards`

请求体通常包含镜头基础信息，例如：

- `episode_id`
- `shot_number`
- `title`
- `description`
- `dialogue`
- `camera_movement`
- `duration`
- `sort_order`

### 16.3 更新分镜

- `PATCH /api/projects/{project_id}/storyboards/{storyboard_id}`

支持大部分镜头字段更新。

### 16.4 删除分镜

- `DELETE /api/projects/{project_id}/storyboards/{storyboard_id}`

### 16.5 调整分镜顺序

- `POST /api/projects/{project_id}/storyboards/reorder`

请求体：

```json
{
  "ordered_ids": ["uuid1", "uuid2", "uuid3"]
}
```

### 16.6 从分集一键生成分镜

- `POST /api/projects/{project_id}/storyboards/generate`

请求体：

```json
{
  "episode_id": "uuid",
  "model": "gpt-4.1"
}
```

### 16.7 生成分镜图片

- `POST /api/projects/{project_id}/storyboards/{storyboard_id}/generate-image`

请求体：

```json
{
  "prompt": "电影感雨夜追逐镜头",
  "model": "gpt-image-2",
  "size": "1792x1024",
  "reference_images": [
    "/uploads/storyboards/project-uuid/ref-1.png",
    "https://example.com/reference-2.png"
  ]
}
```

- `reference_images` / `referenceImages` 可选
- 若本次请求未显式传入参考图，则后端会回退到当前 storyboard 已保存的 `reference_image_urls`

### 16.8 上传分镜图片

- `POST /api/projects/{project_id}/storyboards/{storyboard_id}/upload-image`
- `multipart/form-data`

### 16.9 上传分镜视频

- `POST /api/projects/{project_id}/storyboards/{storyboard_id}/upload-video`
- `multipart/form-data`
- 文件字段：`file`
- 当前支持：`mp4 / webm / mov`
- 当前限制：最大 `100MB`

### 16.10 生成分镜视频

- `POST /api/projects/{project_id}/storyboards/{storyboard_id}/generate-video`

请求体重点：

- `mode`
- `prompt`
- `model`
- `reference_mode`
- `mentions`
- `attachments`
- `first_frame_url`
- `last_frame_url`
- `first_frame_asset_id`
- `last_frame_asset_id`
- `duration`
- `resolution`
- `sound_effect`
- `reference_video_url`
- `reference_audio_url`
- `reference_video_asset_id`
- `reference_audio_asset_id`
- `reference_image_asset_ids`
- `ratio`
- `generate_mode`
- `generate_audio`
- `watermark`
- `mentioned_subjects`

说明：

- 分镜视频生成现已支持与创作页一致的数字资产编排字段：`mentions / attachments / *_asset_id`
- 前端可以在提示词中 `@` 当前参考素材，后端会在调用 Seedance 前重写成 `图片1 / 视频1 / 音频1`
- `asset_id` 仅作为内部绑定标识，不会直接作为提示词发送给模型

### 16.11 批量下载分镜图片

- `POST /api/projects/{project_id}/storyboards/download/images`

### 16.12 批量下载分镜视频

- `POST /api/projects/{project_id}/storyboards/download/videos`

请求体：

```json
{
  "storyboard_ids": ["uuid1", "uuid2"]
}
```

## 17. 项目工作台模块 `workbench`

路由前缀：`/api/projects/{project_id}/workbench`

这是“项目内图片创作 / 项目工作台”的核心接口组，适合项目上下文中的图片生成、上传、详情、收藏、批量下载等操作。

### 17.1 生成工作台图片

- `POST /api/projects/{project_id}/workbench/images/generate`

请求体示例：

```json
{
  "prompt": "赛博朋克城市雨夜街景",
  "model": "gpt-image-2",
  "size": "1792x1024",
  "aspect_ratio": "16:9",
  "resolution": "2K",
  "reference_images": [
    "/uploads/images/ref1.png"
  ],
  "count": 4,
  "asset_name": "城市概念图",
  "category": "scene",
  "save_to_assets": true,
  "inherit_project_style": true
}
```

返回：

- 一个任务对象，不是最终图片
- 需继续轮询任务状态

### 17.2 查询工作台图片列表

- `GET /api/projects/{project_id}/workbench/images`

常用参数：

- `page`
- `page_size`
- `keyword?`
- `category?`
- `liked?`

返回重点：

- `list`
- `total`
- `has_more / hasMore`
- 图片卡片中包含：
  - `id`
  - `file_url`
  - `thumbnail_url`
  - `prompt`
  - `model`
  - `ratio`
  - `resolution`
  - `is_liked / isLiked`
  - `metadata_json`

### 17.3 上传工作台图片

- `POST /api/projects/{project_id}/workbench/images/upload`
- `multipart/form-data`

表单字段：

- `file`

返回重点：

- `asset_id`
- `file_id / fileId`
- `uploaded_url / uploadedUrl`
- `image`

### 17.4 查询图片生成任务状态

- `GET /api/projects/{project_id}/workbench/tasks/{task_id}`

返回重点：

- `status`
- `raw_status`
- `progress`
- `completed_count`
- `total_count`
- `images`
- `partial`
- `error`

状态说明：

- `pending`
- `generating`
- `completed`
- `failed`

### 17.5 批量删除工作台图片

- `POST /api/projects/{project_id}/workbench/images/batch-delete`

请求体：

```json
{
  "asset_ids": ["uuid1", "uuid2"]
}
```

### 17.6 批量下载工作台图片

- `POST /api/projects/{project_id}/workbench/images/batch-download`

请求体：

```json
{
  "asset_ids": ["uuid1", "uuid2"]
}
```

### 17.7 收藏 / 取消收藏工作台图片

- `POST /api/projects/{project_id}/workbench/images/{image_id}/favorite`
- `POST /api/projects/{project_id}/workbench/images/{image_id}/like`

两个接口作用相同，都是兼容不同前端命名。

请求体：

```json
{
  "liked": true
}
```

### 17.8 获取工作台图片详情

- `GET /api/projects/{project_id}/workbench/images/{image_id}`

### 17.9 下载工作台图片

- `GET /api/projects/{project_id}/workbench/images/{image_id}/download`

### 17.10 删除工作台图片

- `DELETE /api/projects/{project_id}/workbench/images/{image_id}`

### 17.11 获取工作台聚合结果

- `GET /api/projects/{project_id}/workbench/results`

用途：

- 聚合返回项目内图片 / 音频 / 视频结果
- 适合工作台总览页

## 18. 音色模块 `voices`

路由前缀：`/api/voices`

### 18.1 获取音色列表

- `GET /api/voices`

说明：

- 当前接口仍以 `voices` 表为主，主要承接历史系统音色、自定义音色、收藏与管理能力。

返回重点：

- `id`
- `voice_id`
- `name`
- `gender`
- `age_group`
- `language`
- `style`
- `emotions`
- `preview_url`
- `provider`
- `is_custom`
- `is_favorite`
- `source_label`
- `supports_favorite`
- `language_boost`

### 18.2 获取 MiniMax 官方系统音色列表

- `GET /api/voices/official`

说明：

- 当前后端会固定抓取 `https://platform.minimax.io/docs/faq/system-voice-id.md`，解析 MiniMax 官方公开的系统音色清单，并在服务端做 1 小时缓存。
- 该接口当前返回的是“官方系统音色”，不包含用户账号下的 `voice_cloning / voice_generation` 私有音色。
- 创作页在模型为 `MiniMax-Speech-2.8-hd` 时，音色弹窗会优先使用该接口返回结果，而不是继续依赖本地 `voices` 表里的旧预置音色。
- 因官方公开清单未提供收藏主键与试听地址，当前这批官方音色会返回 `supports_favorite=false`、`preview_url=null`。
- 粤语音色会额外返回 `language_boost=Chinese,Yue`，前端提交配音时可直接透传。

### 18.3 收藏音色

- `POST /api/voices/{voice_id}/favorite`

说明：

- 路径参数 `voice_id` 实际传的是 `voices.id`（数据库主键 UUID），不是 `voice_id` 文本字段

### 18.4 新建自定义音色

- `POST /api/voices/custom`

请求方式：

- `multipart/form-data`
- 字段：
  - `name`
  - `file`
  - 可选：`gender / age_group / language / style / emotions`

说明：

- 上传后会真实写入 `voices` 表，`is_custom=true`
- 预览音频会托管保存到上传目录
- 当前这一步只解决“音色落库 / 收藏 / 展示 / 管理”，不代表已经接通真实声纹克隆 TTS

### 18.5 更新自定义音色

- `PATCH /api/voices/{voice_id}`

说明：

- 仅允许当前用户更新自己创建的自定义音色
- 当前主要用于重命名及补充基础标签字段

### 18.6 删除自定义音色

- `DELETE /api/voices/{voice_id}`

说明：

- 仅允许当前用户删除自己创建的自定义音色
- 删除后会同时清理关联收藏记录与托管预览音频

### 18.7 取消收藏音色

- `DELETE /api/voices/{voice_id}/favorite`

## 19. 配音片段模块 `audio_clips`

路由前缀：`/api/projects/{project_id}/audio-clips`

### 19.1 获取音频片段列表

- `GET /api/projects/{project_id}/audio-clips`

### 19.2 生成音频片段

- `POST /api/projects/{project_id}/audio-clips`

请求体示例：

```json
{
  "text": "这是旁白内容",
  "voice_id": "uuid",
  "storyboard_id": "uuid",
  "speed": 1.0,
  "emotion": "calm",
  "model": "MiniMax-Speech-2.8-hd"
}
```

补充说明：

- `model` 可选；未传时会优先使用当前用户已启用的默认 `voice` 分类模型。
- 配音链路会按 `voice` 分类模型反查所属 provider，不再固定写死 OneLinkAI。
- 当前已兼容 AI Ping 这类使用 `/api/v1/audio/speech` 且返回 base64 音频数据的 TTS 供应商。
- 保持当前中转供应商路由不变，不直接切到 MiniMax 官方地址；若底层 provider 是 AI Ping，则仍走现有代理地址。
- 现已额外支持对齐 `MiniMax-Speech-2.8-hd` 官方文档的可选字段：
  - `voice_setting`：可覆盖 `voice_id / speed / vol / pitch / emotion / text_normalization / latex_read`
  - `audio_setting`：可传 `sample_rate / bitrate / format / channel / force_cbr`
  - `pronunciation_dict`、`timbre_weights`、`language_boost`、`voice_modify`
  - `subtitle_enable`、`subtitle_type`、`output_format`、`aigc_watermark`
- 当前这组项目内配音接口仍是“同步非流式”语义；若传 `stream=true`，后端会直接报错提示暂不支持流式输出。

### 19.3 删除音频片段

- `DELETE /api/projects/{project_id}/audio-clips/{clip_id}`

## 20. 视频片段模块 `video_clips`

路由前缀：`/api/projects/{project_id}/video-clips`

### 20.1 获取视频片段列表

- `GET /api/projects/{project_id}/video-clips`

### 20.2 生成视频片段

- `POST /api/projects/{project_id}/video-clips`

请求体重点：

- `storyboard_id`
- `model`
- `duration`
- `first_frame_url`
- `last_frame_url`
- `reference_video_url`
- `reference_audio_url`
- `ratio`
- `generate_audio`
- `watermark`

### 20.3 删除视频片段

- `DELETE /api/projects/{project_id}/video-clips/{clip_id}`

## 21. 合成成片模块 `compositions`

路由前缀：`/api/projects/{project_id}/compositions`

### 21.1 获取合成工程列表

- `GET /api/projects/{project_id}/compositions`

### 21.2 新建合成工程

- `POST /api/projects/{project_id}/compositions`

请求体示例：

```json
{
  "name": "第一版剪辑",
  "timeline": [],
  "resolution": "1080p",
  "aspect_ratio": "16:9"
}
```

### 21.3 更新合成工程

- `PATCH /api/projects/{project_id}/compositions/{comp_id}`

可更新字段：

- `name`
- `timeline`
- `subtitle_style`
- `resolution`
- `aspect_ratio`

### 21.4 渲染成片

- `POST /api/projects/{project_id}/compositions/{comp_id}/render`

### 21.5 删除合成工程

- `DELETE /api/projects/{project_id}/compositions/{comp_id}`

## 22. 通知模块 `notifications`

路由前缀：`/api/notifications`

### 22.1 获取通知列表

- `GET /api/notifications`

常用参数：

- `is_read?`
- `limit?`

### 22.2 获取未读数量

- `GET /api/notifications/unread-count`

### 22.3 标记单条为已读

- `PATCH /api/notifications/{notification_id}/read`

### 22.4 全部标记已读

- `POST /api/notifications/read-all`

### 22.5 删除通知

- `DELETE /api/notifications/{notification_id}`

## 23. 导出模块 `exports`

路由前缀：`/api/exports`

### 23.1 准备导出

- `POST /api/exports/prepare`

请求体支持两种方式：

1. 指定 `asset_ids`
2. 用 `filters` 过滤

示例：

```json
{
  "asset_ids": ["uuid1", "uuid2"]
}
```

或：

```json
{
  "filters": {
    "project_id": "uuid",
    "category": "storyboard",
    "only_primary": true
  }
}
```

返回重点：

- `files`
- `total_count`

## 24. LLM 中转模块 `llm`

路由前缀：`/api/llm`

### 24.1 聊天补全

- `POST /api/llm/chat`

请求体：

```json
{
  "messages": [
    {
      "role": "system",
      "content": "你是编剧助手"
    },
    {
      "role": "user",
      "content": "帮我写一个短剧开头"
    }
  ],
  "model": "gpt-4.1",
  "temperature": 0.7,
  "max_tokens": 2000
}
```

### 24.2 流式聊天补全

- `POST /api/llm/chat/stream`

说明：

- SSE / 流式返回
- 适合流式文本展示

### 24.3 获取可用模型

- `GET /api/llm/models`

## 25. 图片上传模块 `images`

路由前缀：`/api/images`

### 25.1 上传图片

- `POST /api/images/upload`
- 鉴权：否
- `multipart/form-data`

表单字段：

- `file`

返回：

```json
{
  "url": "/uploads/images/xxxx.png"
}
```

适用场景：

- 项目封面上传
- 通用图片上传

## 26. 用户风格模块 `user_styles`

路由前缀：`/api/user-styles`

### 26.1 获取视觉风格选项

- `GET /api/user-styles/options`

返回重点：

- 内置风格 + 当前用户自定义风格的聚合列表
- `value`：创建/更新项目时写入 `visual_style` 的真实值
- `label`：前端展示文案
- `prompt`：对应风格提示词
- `is_builtin`
- `is_custom`

### 26.2 获取用户风格列表

- `GET /api/user-styles`

### 26.3 新建用户风格

- `POST /api/user-styles`

请求体：

```json
{
  "name": "暗黑电影风",
  "prompt": "dark cinematic, dramatic light",
  "color": "#111111"
}
```

### 26.4 更新用户风格

- `PATCH /api/user-styles/{style_id}`

### 26.5 删除用户风格

- `DELETE /api/user-styles/{style_id}`

## 27. 通用任务模块 `tasks`

路由前缀：`/api/tasks`

该模块偏“任务中心”，而不是某一个具体业务页面。

### 27.1 获取任务列表

- `GET /api/tasks`

常用参数：

- `project_id?`
- `status?`
- `limit?`

### 27.2 获取任务详情

- `GET /api/tasks/{task_id}`

返回重点：

- `task_type`
- `status`
- `total_count`
- `success_count`
- `fail_count`
- `model`
- `size`
- `params`
- `results`

### 27.3 创建任务

- `POST /api/tasks`

请求体示例：

```json
{
  "project_id": "uuid",
  "task_type": "storyboard",
  "storyboard_ids": ["uuid1", "uuid2"],
  "model": "gpt-image-2",
  "size": "1792x1024",
  "params": {
    "watermark": false
  }
}
```

### 27.4 取消任务

- `POST /api/tasks/{task_id}/cancel`

### 27.5 重试任务

- `POST /api/tasks/{task_id}/retry`

### 27.6 查询视频任务状态

- `GET /api/tasks/video/{task_id}`

返回重点：

- `status`
- `progress`
- `video_url`
- `thumbnail_url`
- `error`

## 28. 全局创作模块 `creation`

路由前缀：`/api/creation`

这是当前最复杂的一组接口，覆盖：

- 创作会话
- 创作镜头
- 全局图片创作
- 镜头级图片/配音/视频生成
- 独立视频创作
- 独立音频创作
- 批量收藏、删除、下载

---

### 28.1 创作会话

#### 28.1.1 获取会话列表

- `GET /api/creation/sessions`

常用参数：

- `project_id?`
- `keyword?`

#### 28.1.2 新建会话

- `POST /api/creation/sessions`

请求体通常包含：

- `title`
- `description`
- `project_id?`
- `aspect_ratio?`
- `resolution?`

#### 28.1.3 获取会话详情

- `GET /api/creation/sessions/{session_id}`

#### 28.1.4 更新会话

- `PATCH /api/creation/sessions/{session_id}`

#### 28.1.5 删除会话

- `DELETE /api/creation/sessions/{session_id}`

---

### 28.2 创作镜头

#### 28.2.1 获取会话下镜头列表

- `GET /api/creation/sessions/{session_id}/shots`

#### 28.2.2 新建镜头

- `POST /api/creation/sessions/{session_id}/shots`

常用字段：

- `title`
- `description`
- `shot_number`
- `sort_order`
- `camera_movement`
- `duration`
- `project_id?`

#### 28.2.3 获取镜头详情

- `GET /api/creation/shots/{shot_id}`

#### 28.2.4 更新镜头

- `PATCH /api/creation/shots/{shot_id}`

#### 28.2.5 重排镜头

- `POST /api/creation/sessions/{session_id}/shots/reorder`

#### 28.2.6 删除镜头

- `DELETE /api/creation/shots/{shot_id}`

---

### 28.3 创作图片库

#### 28.3.1 获取图片列表

- `GET /api/creation/images`

常用参数：

- `page`
- `page_size`
- `session_id?`
- `shot_id?`
- `project_id?`
- `keyword?`
- `category?`
- `liked?`

#### 28.3.2 上传创作图片

- `POST /api/creation/images/upload`
- `multipart/form-data`

#### 28.3.3 生成创作图片

- `POST /api/creation/images/generate`

请求体示例：

```json
{
  "prompt": "未来城市清晨天台镜头",
  "model": "gpt-image-2",
  "size": "1792x1024",
  "aspect_ratio": "16:9",
  "resolution": "2K",
  "reference_images": [
    "/uploads/images/ref1.png"
  ],
  "count": 4,
  "asset_name": "未来城市组图",
  "category": "scene",
  "save_to_assets": true,
  "inherit_project_style": true,
  "session_id": "uuid",
  "shot_id": "uuid",
  "project_id": "uuid"
}
```

说明：

- 可独立生成，也可关联 `session_id / shot_id / project_id`
- 返回任务对象，需要轮询

#### 28.3.4 获取创作任务列表

- `GET /api/creation/tasks`

#### 28.3.5 轮询创作图片任务

- `GET /api/creation/tasks/{task_id}`

#### 28.3.6 批量删除创作图片

- `POST /api/creation/images/batch-delete`

#### 28.3.7 批量下载创作图片

- `POST /api/creation/images/batch-download`

#### 28.3.8 批量收藏创作图片

- `POST /api/creation/images/batch-favorite`

#### 28.3.9 收藏 / 取消收藏单张图片

- `POST /api/creation/images/{image_id}/favorite`
- `POST /api/creation/images/{image_id}/like`

请求体：

```json
{
  "liked": true
}
```

#### 28.3.10 获取图片详情

- `GET /api/creation/images/{image_id}`

#### 28.3.11 下载图片

- `GET /api/creation/images/{image_id}/download`

#### 28.3.12 删除图片

- `DELETE /api/creation/images/{image_id}`

---

### 28.4 镜头级图片、音频、视频生成

#### 28.4.1 为镜头生成图片

- `POST /api/creation/shots/{shot_id}/generate-image`

#### 28.4.2 为镜头生成配音

- `POST /api/creation/shots/{shot_id}/generate-audio`

请求体示例：

```json
{
  "text": "镜头旁白内容",
  "voice_id": "uuid",
  "speed": 1.0,
  "emotion": "calm",
  "model": "MiniMax-Speech-2.8-hd"
}
```

#### 28.4.3 为镜头生成视频

- `POST /api/creation/shots/{shot_id}/generate-video`

请求体重点：

- `prompt`
- `model`
- `duration`
- `first_frame_url`
- `last_frame_url`
- `resolution`
- `sound_effect`
- `reference_video_url`
- `reference_audio_url`
- `ratio`
- `generate_mode`
- `generate_audio`
- `watermark`

---

### 28.5 独立视频创作

#### 28.5.1 获取视频列表

- `GET /api/creation/videos`

常用参数：

- `page?`
- `page_size?`
- `keyword?`
- `liked?`

#### 28.5.2 生成独立视频

- `POST /api/creation/videos/generate`

请求体示例：

```json
{
  "prompt": "以@女主海报作为首帧，镜头运动参考@骑行第一视角视频，背景音乐使用@海风BGM",
  "model": "doubao-seedance-2.0",
  "reference_mode": "full",
  "ratio": "16:9",
  "resolution": "720P",
  "duration": 5,
  "with_audio": true,
  "mentions": [
    {
      "asset_id": "ast_img_001",
      "asset_type": "image",
      "asset_name": "女主海报",
      "display_text": "@女主海报",
      "intended_role": "first_frame"
    },
    {
      "asset_id": "ast_vid_001",
      "asset_type": "video",
      "asset_name": "骑行第一视角视频",
      "display_text": "@骑行第一视角视频",
      "intended_role": "reference_video"
    }
  ],
  "attachments": [
    {
      "asset_id": "ast_img_001",
      "asset_type": "image",
      "asset_name": "女主海报",
      "url": "https://example.com/uploads/ref-image.png",
      "role": "first_frame",
      "source": "user_upload"
    },
    {
      "asset_id": "ast_vid_001",
      "asset_type": "video",
      "asset_name": "骑行第一视角视频",
      "url": "https://example.com/uploads/ref-video.mp4",
      "role": "reference_video",
      "source": "project_asset"
    },
    {
      "asset_id": "ast_aud_001",
      "asset_type": "audio",
      "asset_name": "海风BGM",
      "url": "https://example.com/uploads/ref-audio.mp3",
      "role": "reference_audio",
      "source": "project_asset"
    }
  ],
  "first_frame_asset_id": "ast_img_001",
  "reference_video_asset_id": "ast_vid_001",
  "reference_audio_asset_id": "ast_aud_001",
  "reference_image_asset_ids": ["ast_img_002"],
  "first_frame_url": "https://example.com/uploads/ref-image.png",
  "last_frame_url": null,
  "reference_video_url": "https://example.com/uploads/ref-video.mp4",
  "reference_audio_url": "https://example.com/uploads/ref-audio.mp3"
}
```

说明：

- 返回任务对象
- 通过视频任务状态接口轮询
- `mentions` 用于记录产品层 `@素材` 引用关系
- `attachments` 用于声明本次请求实际入模的素材池，后端会结合既有 URL 字段统一编排
- `first_frame_asset_id / reference_*_asset_id / reference_image_asset_ids` 为强语义绑定字段，优先级高于自然语言推断
- `asset_id` 不会直接发给豆包模型，后端会根据最终入模顺序把提示词重写为 `图片1 / 视频1 / 音频1`

#### 28.5.3 轮询视频任务

- `GET /api/creation/videos/tasks/{task_id}`

#### 28.5.4 收藏 / 取消收藏视频

- `POST /api/creation/videos/{video_id}/favorite`

请求体：

```json
{
  "liked": true
}
```

#### 28.5.5 删除视频

- `DELETE /api/creation/videos/{video_id}`

#### 28.5.6 批量删除视频

- `POST /api/creation/videos/batch-delete`

---

### 28.6 独立音频创作

#### 28.6.1 生成独立音频

- `POST /api/creation/audios/generate`

请求体示例：

```json
{
  "text": "一段独立旁白",
  "voice_id": "uuid",
  "speed": 1.0,
  "emotion": "warm",
  "model": "MiniMax-Speech-2.8-hd",
  "project_id": "uuid"
}
```

补充说明：

- 若底层命中 `AI Ping` + `MiniMax-Speech-2.8-hd`，可额外传与官方文档一致的 `voice_setting / audio_setting / pronunciation_dict / timbre_weights / language_boost / voice_modify / subtitle_* / output_format / aigc_watermark`
- 现已支持附带 `project_id`，创作页在选中项目后生成的独立配音会同时写入 `audio_clips.project_id` 与 `assets.project_id`，从而进入项目资产域
- 路由内部也预留了 `session_id / shot_id` 口径，用于后续继续对齐创作会话/镜头级上下文
- 路由地址保持当前项目的创作接口与供应商代理地址不变，不直接暴露或切换为 MiniMax 官方 URL
- 当前创作音频接口同样只支持同步非流式输出
- 若上游返回的是 `data:` / base64 内联音频，后端会先落为托管文件再写入创作音频记录与资产，前端最终拿到的是可稳定回显和下载的媒体 URL

#### 28.6.2 获取音频列表

- `GET /api/creation/audios`

#### 28.6.3 获取音频详情

- `GET /api/creation/audios/{audio_id}`

#### 28.6.4 下载音频

- `GET /api/creation/audios/{audio_id}/download`

#### 28.6.5 删除音频

- `DELETE /api/creation/audios/{audio_id}`

#### 28.6.6 收藏 / 取消收藏音频

- `POST /api/creation/audios/{audio_id}/favorite`

请求体：

```json
{
  "liked": true
}
```

#### 28.6.7 批量删除音频

- `POST /api/creation/audios/batch-delete`

#### 28.6.8 批量下载音频

- `POST /api/creation/audios/batch-download`

## 29. 前端接入建议

### 29.1 推荐先接入的最小闭环

如果你要快速完成另一版本前端接入，建议优先按下面顺序联调：

1. `auth`：登录、刷新、获取当前用户
2. `providers` + `models`：确认用户已有模型配置
3. `projects`：项目列表、创建、详情
4. `episodes`：分集 CRUD、剧本生成/上传
5. `subjects`：主体提取、主体详情、主体图片
6. `storyboards`：分镜列表、生成图片/视频
7. `assets`：统一资产列表与详情
8. `creation` / `workbench`：新版本前端的创作页与项目工作台
9. `tasks` + `notifications`：轮询与消息中心

### 29.2 前端数据层建议

- 封装统一 `request()`，自动注入 `Authorization`
- 统一处理 `401`：
  - 先尝试 `refresh`
  - 失败后跳登录
- 对 `/uploads/...` 做统一媒体 URL 拼接
- 对任务接口做通用 poller
- 对 `liked`、`page_size/pageSize` 这类兼容字段做一层 adapter

### 29.3 媒体访问建议

- 图片展示：直接用返回的 `file_url` / `thumbnail_url`
- 下载动作：优先调用后端 download 接口，不直接猜测原始资源地址
- 带鉴权的下载：使用 `fetch -> blob -> download`

## 30. 常用联调示例

### 30.1 登录

```bash
curl -X POST http://localhost:8000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "phone": "13800000000",
    "password": "123456"
  }'
```

### 30.2 获取当前用户

```bash
curl http://localhost:8000/api/auth/me \
  -H "Authorization: Bearer <access_token>"
```

### 30.3 创建项目

```bash
curl -X POST http://localhost:8000/api/projects \
  -H "Authorization: Bearer <access_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "新项目",
    "description": "测试项目",
    "aspect_ratio": "16:9",
    "visual_style": "电影感"
  }'
```

### 30.4 创作页生成图片

```bash
curl -X POST http://localhost:8000/api/creation/images/generate \
  -H "Authorization: Bearer <access_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "prompt": "未来城市夜景",
    "aspect_ratio": "16:9",
    "resolution": "2K",
    "count": 4,
    "category": "scene",
    "save_to_assets": true
  }'
```

### 30.5 轮询创作图片任务

```bash
curl http://localhost:8000/api/creation/tasks/<task_id> \
  -H "Authorization: Bearer <access_token>"
```

### 30.6 工作台生成图片并轮询

```bash
curl -X POST http://localhost:8000/api/projects/<project_id>/workbench/images/generate \
  -H "Authorization: Bearer <access_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "prompt": "电影感角色海报",
    "category": "character",
    "count": 2
  }'
```

```bash
curl http://localhost:8000/api/projects/<project_id>/workbench/tasks/<task_id> \
  -H "Authorization: Bearer <access_token>"
```

## 31. 备注

- 本文档基于当前代码实现整理，不是产品需求稿
- 某些接口的实际返回字段会比本文档列出的“重点字段”更多
- 若你准备做前端类型定义，建议再结合 `/openapi.json` 自动生成一份 TS 类型
- 若你愿意，我下一步可以继续帮你输出一份“给另一版本前端直接用的 TypeScript API 类型定义 + 请求封装示例”
