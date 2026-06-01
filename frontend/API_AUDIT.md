# 前端 API 接入审查报告

> 生成日期：2026-05-18（更新：2026-05-20）
> 审查范围：`src/pages/` + `src/components/`  
> 目的：找出所有"数据写死"或"应调接口但未调"的位置，逐一修复

---

## P0 — 核心业务流程（直接影响功能可用性）

### 1. 新建项目 — `NewProjectModal.jsx` + `Home.jsx`

**问题：**
- `NewProjectModal.jsx` `handleConfirm` 只通过回调传数据，无 `POST /projects`
- `Home.jsx` `onConfirm` 只取 `name`，丢弃 `style / ratio / desc / coverFile`
- `handleProjectCreated` 用 `Date.now()` 生成本地 ID，无持久化

**缺失接口：** `POST /projects`  
**涉及字段：** `name`, `desc`, `ratio`, `style`, `customStyleDesc`, `coverFile`  
**状态：** ✅ `apiCreateProject(data)` 已封装至 `src/api/project.js`，Home.jsx 改为 import 引用

---

### 2. 登录 / 注册 — `LoginModal.jsx`

**问题：**
- 发送验证码：无 `POST /auth/send-code`
- 手机号登录：无 `POST /auth/login`
- 微信扫码：直接调 `onScanSuccess`，跳过真实 OAuth 流程
- 绑定手机：无 `POST /auth/bind-phone`

**缺失接口：** `POST /auth/send-code`、`POST /auth/login`、`POST /auth/bind-phone`  
**状态：** ✅ 登录主链路已接通真实接口
- `src/api/auth.js` 已对接 `POST /api/auth/send-code`、`POST /api/auth/verify-code-login`、`POST /api/auth/login`
- `LoginModal.jsx` 已补齐 11 位手机号校验、60 秒验证码重发倒计时与禁用重发
- 后端 `POST /api/auth/send-code` 已切换为腾讯云真实短信发送；`debug_code` 仅开发态联调使用

---

### 3. 主体页面（角色/场景/道具）— `SubjectPage.jsx`

**问题：**
- `INITIAL_CHARS`：6 条角色数据硬编码，无 `GET /subjects/chars`
- `MOCK_EPISODES`：12 条集数硬编码，无 `GET /episodes`
- `MOCK_PROPS = []`：道具为空数组占位
- 生成按钮：只创建本地占位对象，无 `POST /generate`
- 批量生成：`console.log('batch generate', params)` stub
- 增删改角色/场景/道具：只更新本地 state，无 `POST/PATCH/DELETE /subjects/*`
- 模型选项：`['Doubao-Seed-2.0-Pro', ...]` 硬编码，无 `GET /models`

**缺失接口：** `GET /subjects/*`、`POST/PATCH/DELETE /subjects/*`、`POST /generate`、`GET /models`  
**状态：** ✅ API stub 函数已迁移至 `src/api/subject.js`，SubjectPage 改为 import 引用

---

### 4. 分镜页面 — `StoryboardPage.jsx`

**问题：**
- 图片/视频上传：`URL.createObjectURL` 仅本地预览，无 `POST /upload`
- 生成图片/视频：只创建本地占位对象，无 `POST /generate`
- 镜头增删改排序：只更新本地 state，无 `PATCH/DELETE /shots/:id`
- 模型选项（`BatchImageModal` / `BatchVideoModal`）：硬编码
- `PARAM_OPTIONS`（镜头类型/运镜/角度/构图/时长）：硬编码

**缺失接口：** `POST /upload`、`POST /generate`、`PATCH/DELETE /shots/:id`  
**状态：** ✅ API stub 函数已迁移至 `src/api/storyboard.js`，StoryboardPage 改为 import 引用

---

### 5. 分镜页面 — 初始镜头数据写死 `StoryboardPage.jsx`

**问题：**
- `INITIAL_SHOTS`（第 4028 行）：3 条硬编码镜头对象，页面加载时直接 `useState(INITIAL_SHOTS)` 而非调接口
- `makeShot` 工厂函数（第 4014 行）用 `Date.now() + Math.random()` 生成 ID，新建镜头无法对应后端主键

**缺失接口：** `GET /shots?episodeId=...`  
**状态：** ⬜ 待修复

---

### 6. 主体页面 — 生成按钮未接通 `SubjectPage.jsx`

**问题：**
- `EditSubjectPanel` 生成按钮 `onClick`（第 1506–1510 行）只创建本地 placeholder，实际调用 `apiGenerateSubjectImage` 的代码被注释，逻辑未接通

**缺失接口：** `POST /generate`  
**状态：** ⬜ 待修复

---

### 6.1 主体页面 — 开始智能分镜未接通 `SubjectPage.jsx` + `Home.jsx`

**问题：**
- 主体页工具栏 `开始智能分镜` 按钮原先只执行步骤切换到分镜页
- 当前页已维护 `activeEpisode`，但点击时没有调用 `POST /projects/{projectId}/storyboards/generate`
- 导致用户以为会“从当前分集剧本自动生成分镜”，实际只是空跳转

**缺失接口：** `POST /projects/{projectId}/storyboards/generate`  
**状态：** ✅ 已修复（2026-05-26）
- `src/api/storyboard.js` 新增 `apiGenerateStoryboardsFromEpisode(projectId, episodeId, model?)`
- `SubjectPage.jsx` 点击 `开始智能分镜` 时会校验当前分集并先生成分镜，成功后再跳转
- `Home.jsx` 改为接收当前 `episodeId` 并切换到对应分镜页上下文
- `backend/app/services/storyboard_gen.py` 已补充“剧本节拍提取 + 目标镜头数规划 + 结果纠偏”，改善长段剧本下的漏提取问题
- 后端现在会强约束返回精确镜头数，并把每个镜头对应的 `beat_refs` 落入 `gen_params`，便于后续排查某段剧本是否被覆盖

---

### 6.2 项目工作流 — 剪辑成片 `Home.jsx` + `EditPage.jsx`

**问题：**
- `Home.jsx` 的 `edit` 步骤原先仅渲染 `EditStepPlaceholder`，用户进入剪辑步骤后没有真实功能闭环
- 虽然后端已提供 `audio_clips`、`video_clips`、`compositions`、`exports` 能力，但前端没有统一适配层，也没有时间线草稿恢复与导出入口
- 导致项目工作流停在分镜，无法完成“分镜素材 -> 时间线 -> 保存草稿 -> 提交渲染 -> 结果回显”的最后一跳

**涉及接口：**
- `GET /api/projects/{projectId}/audio-clips`
- `GET /api/projects/{projectId}/video-clips`
- `GET/POST/PATCH /api/projects/{projectId}/compositions`
- `POST /api/projects/{projectId}/compositions/{compositionId}/render`

**状态：** ✅ 已修复（2026-05-26）
- 新增 `src/api/composition.js`，统一封装 `audio_clips / video_clips / compositions` 适配层
- 新增 `src/lib/composition.js`，负责自动时间线生成、已有草稿恢复、字幕轨拆分与保存载荷归一化
- 新增 `src/pages/EditPage.jsx` 与 `src/components/edit/` 局部组件，完成项目级轻剪辑闭环
- `Home.jsx` 已将 `edit` 步骤从占位组件切换为真实剪辑页面
- `StoryboardPage.jsx` 顶部「开始剪辑」现已接到真实步骤切换，并增加“至少存在一个分镜视频”校验，避免用户从分镜空跳转到剪辑页
- 当前首版范围聚焦自动时间线、素材池追加、保存草稿、提交渲染、轮询回显；复杂拖拽剪辑器留待后续

---

### 6.3 项目工作流 — 剧本页整稿自动拆分分集 `ScriptPage.jsx` + `src/api/projectScript.js`

**问题：**
- 当前剧本页原先只承接单分集保存，富文本“定稿”只会调用 `PATCH /episodes/{episode_id}`，无法把整稿内容按 `第1集 / 第一集` 等标题自动拆成正式分集
- 前端仓库原先没有 `script-workspace` 适配层，也没有“拆分预览 -> 确认覆盖 -> 应用正式分集”的最小交互承接
- 后端虽已有主剧本 `split-preview / finalize` 雏形能力，但原先主要依赖 AI 拆分，缺少显式集标题的规则优先识别，也缺少拆分后自动批量提取主体的编排

**涉及接口：**
- `PATCH /api/projects/{project_id}/script-workspace`
- `POST /api/projects/{project_id}/script-workspace/split-preview`
- `POST /api/projects/{project_id}/script-workspace/finalize`

**状态：** ✅ 已修复（2026-05-29）
- 新增 `src/api/projectScript.js`，统一封装主剧本工作区读写、拆分预览与 finalize 适配层
- `ScriptPage.jsx` 现会在“定稿”后先保存整稿，再自动请求拆分预览；若已有旧分集，会先弹出预览确认，再覆盖正式分集
- `backend/app/services/project_script_service.py` 已补“规则优先，AI 回退”的分集拆分能力，可识别 `第1集 / 第 1 集 / 第一集` 等显式标题
- `backend/app/routers/project_scripts.py` 与 `schemas/project_script.py` 已扩展 finalize 返回：拆分来源、批量主体提取数量、失败集数等汇总字段
- finalize 确认后会自动按拆分后的正式分集批量提取主体；成功提取的分集状态推进到 `extracted`，部分失败时不回滚已成功拆分的分集

---

## P1 — 用户数据（影响个人信息持久化）

### 7. 个人资料 — `ProfileModal.jsx`

**问题：**
- 保存编辑：无 `PATCH /users/me`
- 头像上传：空 stub，无 `POST /users/me/avatar`
- 注销账号：无 `DELETE /users/me`

**缺失接口：** `PATCH /users/me`、`POST /users/me/avatar`、`DELETE /users/me`  
**状态：** ✅ API stub 函数已迁移至 `src/api/user.js`，ProfileModal 改为 import 引用

---

### 8. 账户菜单 — `AccountMenu.jsx`

**问题：**
- 退出登录：无 `POST /auth/logout`
- 默认 props：`userName='user-name'`、`userId='miioo_user'` 硬编码

**缺失接口：** `POST /auth/logout`  
**状态：** ✅ apiLogout 已迁移至 `src/api/auth.js`，AccountMenu 改为 import 引用

---

### 9. 首页数据 — `Home.jsx`

**问题：**
- `projects` 初始化为 `[]`，无 `useEffect` 拉取项目列表
- 用户信息硬编码：`userName="Suzy"`、`userId="miioo_suzy"`、`phone="178 **** 0361"`、`wechat="suzylee"`
- `NOTIFICATION_ITEMS`：6 条通知硬编码

**缺失接口：** `GET /projects`、`GET /users/me`、`GET /notifications`  
**状态：** ✅ `apiGetProjects()`、`apiGetCurrentUser()`、`apiGetNotifications()` 已封装至 `src/api/project.js` / `src/api/user.js`，Home.jsx 改为 import 引用

---

### 10. 全局设定 — `GlobalSettings.jsx`

**问题：**
- 保存项目设置：无 `PATCH /projects/:id`
- 默认项目名硬编码

**缺失接口：** `PATCH /projects/:id`  
**状态：** ✅ apiUpdateProject 已迁移至 `src/api/project.js`，GlobalSettings 改为 import 引用

---

## P2 — 功能完整性

### 11. API 配置弹窗 — `ApiConfigModal.jsx`

**问题：**
- 原 `testConnection` 使用 `Math.random()` 模拟成功/失败
- 原 `apiGetApiConfig` / `apiSaveApiConfig` 假设存在 `/api-config` 单接口
- 原卡片信息写死日期 "2026-01-01"、模型数量 23

**真实后端接口：** `GET/POST/PATCH/DELETE /api/providers`、`POST /api/providers/{provider_id}/test`、`POST /api/providers/oneclick-setup`、`GET/POST/PATCH/DELETE /api/models`  
**状态：** ✅ 已完成真实聚合适配；`src/api/config.js` 负责把 `providers + models + oneclick-setup` 归一成弹窗 state，`ApiConfigModal.jsx` 已移除测试 mock 与写死展示数据

---

### 12. 镜头查看器 — `ShotViewerModal.jsx`

**问题：**
- 镜头"定稿"状态：无 `PATCH /shots/:id` 保存

**缺失接口：** `PATCH /shots/:id`  
**状态：** ✅ apiUpdateShotFinalized 已迁移至 `src/api/storyboard.js`，ShotViewerModal 改为 import 引用

---

### 13. SubjectPage — apiGetEpisodes / apiGetModels 未调用

**问题：**
- `apiGetEpisodes`、`apiGetModels` 已 import 但页面内无调用点
- 集数应在 `useEffect` 里调用 `apiGetEpisodes()` 初始化
- `EditSubjectPanel` 模型列表硬编码，应替换为 `apiGetModels()` 返回值

**缺失接口：** `GET /episodes`、`GET /models`  
**状态：** ⬜ 待修复

---

### 14. StoryboardPage — PARAM_OPTIONS 硬编码

**问题：**
- 第 2050 行：景别/运镜/拍摄角度/构图/时长五组选项全部写死

**缺失接口：** `GET /param-options`（需先与后端确认是否需要接口，或作为静态配置保留）  
**状态：** ⬜ 待修复

---

### 15. StoryboardPage — EPISODES 兜底假数据

**问题：**
- 第 4051 行：`const EPISODES = ['第一集','第二集',...]` 作为 props 默认值，父组件未传时回退到写死集数

**缺失接口：** `GET /episodes`  
**状态：** ⬜ 待修复

---

### 16. BatchVideoModal / BatchImageModal — 模型列表硬编码

**问题：**
- StoryboardPage 第 380、417 行：两个批量生成弹窗的模型选项数组仍是写死字符串

**缺失接口：** `GET /models`  
**状态：** ⬜ 待修复

---

### 17. 创作页 / 资产库 — 创作视频封面与下载链路

**问题：**
- 创作页和资产库会把视频 `url` 直接作为 `<img src>` 兜底，上传视频或无 `thumbnail_url` 时会出现黑色封面
- 创作视频下载原先直接走原始 URL，未复用后端托管下载；资产库批量下载还依赖 `/api/creation/videos?page=1&page_size=100` 本地筛选

**涉及文件：** `CreationPage.jsx`、`CreationWorkspaceChrome.jsx`、`AssetsPage.jsx`、`src/api/creation.js`、`src/api/assets.js`、`backend/app/routers/creation.py`  
**状态：** ✅ 已修复（2026-05-26）
- 后端新增 `GET /api/creation/videos/{video_id}/download` 与 `POST /api/creation/videos/batch-download`
- 前端创作页与资产库统一切到后端下载接口
- 视频预览图改为只接受真实图片缩略图；无缩略图时显示视频占位，不再把 `mp4` 当图片预览

---

### 17.1 创作页 — 配音区 1:1 迁移 `CreationPage.jsx` + `CreationPromptBars.jsx`

**问题：**
- 创作页底部配音栏原先只有简化版音色 `select`、语速输入框、情绪输入框，和参考工程 `frontendcankao` 的完整配音交互差距很大
- 页面缺少音色弹层、试听、收藏、自定义音色入口、语速/情绪弹层，导致配音体验明显弱于生图/生视频入口
- 原 `CreationPage.jsx` 只持有 `voices + audioVoiceId` 级别状态，无法驱动参考工程里的音色筛选、收藏切换和自定义音色前端 MVP

**涉及文件：** `CreationPage.jsx`、`CreationPromptBars.jsx`、`src/api/creation.js`  
**状态：** ✅ 已修复（2026-05-27）
- `src/api/creation.js` 已提供创作页音色适配层：`apiGetCreationVoices(filters)`、`apiToggleCreationVoiceFavorite(voiceId, nextFavorite)`
- `CreationPromptBars.jsx` 的 `AudioPromptBar` 已升级为参考交互：补齐音色弹层、收藏、试听、语速/情绪弹层、自定义音色入口
- `CreationPage.jsx` 已补齐服务端音色、已落库自定义音色、选择/收藏/上传/编辑/删除 handlers，并改为向新版 `AudioPromptBar` 传递完整 props
- 后端 `voices.py` 已新增自定义音色创建 / 更新 / 删除接口，自定义音色现已真实落库，可跨刷新继续出现在“自定义音色”Tab 和收藏集合中
- `creation.py` 的 `/api/creation/audios/generate` 已增加保护：若传入自定义音色，会明确返回“已落库但尚未接通真实克隆配音”，避免假成功或上游报错
- 当前遗留：自定义音色已不是前端本地 MVP，但仍未接入第三方音色克隆 / 声纹 TTS 上游，因此暂时不能直接用于真实配音生成

---

### 17.2 创作页 — OneLinkAI Vidu 最新模型与图片/视频闭环 `CreationPage.jsx` + `src/api/creation.js`

**问题：**
- OneLinkAI 虽已具备 `oneclick-setup` 单 Key 模式，但此前 Vidu 模型基座仍在使用临时占位名，和 OneLinkAI API 真实期望的模型名不一致
- 创作页视频原先仍偏旧 `reference_mode` 语义，`generation_mode === 'start_end'` 时 `last_frame_url` 会在 `src/api/creation.js` 被错误裁掉，导致首尾帧模式无法稳定命中真实后端契约
- Vidu 新代际图片/视频能力已经开始接入，但还缺少“模型基座 -> 能力表 -> 创作页提交参数 -> 后端路由分流”的最终收口说明

**涉及文件：** `backend/app/services/onelink_presets.py`、`backend/app/services/model_capabilities.py`、`backend/app/services/video_gen.py`、`backend/app/routers/creation.py`、`src/api/modelCapabilities.js`、`src/api/creation.js`、`CreationPage.jsx`、`CreationPromptBars.jsx`  
**状态：** ✅ 已修复（2026-05-27）
- `onelink_presets.py` 已改为 OneLinkAI API 真实模型名：图片 `image-vidu-q2`，视频 `video-vidu-q2 / vidu-q2-turbo / video-viduq3-pro`
- `model_capabilities.py` 已按真实模型名维护 Vidu 图片/视频能力事实源，创作页会按模型能力动态收敛 `text_to_video / first_frame / start_end / multiframe`
- `video_gen.py` 已按 `generation_mode` 分流到 `/vidu/ent/v2/text2video`、`/img2video`、`/start-end2video`、`/reference2video`、`/multiframe`，并修正异常分支避免二次报错掩盖上游错误
- `src/api/creation.js` 已按 `generation_mode` 而非旧 `reference_mode` 主导视频 payload 组装，`start_end` 的尾帧和 `multiframe` 的起始图/关键帧不再被错误丢失
- `CreationPage.jsx` 已把视频生成方式与 `reference_mode` 做最小兼容收口，保证创作页提交字段与后端 `validate_video_request()`、`video_gen_service.generate()` 对齐
- 当前遗留：分镜页尚未迁移复用这套能力表与 Vidu 路由分流；后续应优先复用创作页现有能力和参数映射，而不是再做一套独立实现

---

## P3 — 静态展示数据（低优先级）

### 18. 资产页面 — `AssetsPage.jsx`

**硬编码数据：**
- `MOCK_DETAIL`：资产详情（名称/描述/prompt/模型/比例/分辨率/生成时间/图片 URL）
- `MOCK_SHOT_DETAIL`：镜头详情
- `MOCK_SHOT_VIDEO_DETAIL`：视频详情（含外部 w3schools.com 视频 URL）
- `MOCK_PROJECTS`：4 个项目对象
- `CREATIVE_DAYS`：创作日历数据
- `MOCK_PROJECT_ASSETS`：按分类的资产映射

**状态：** ⬜ 待修复（等资产页面进入开发阶段）

---

## 修复顺序

按 P0 → P1 → P2 → P3 逐条推进，每条修复前找 Suzy 确认接口字段和行为预期。

| 顺序 | 优先级 | 条目 | 文件 | 状态 |
|------|--------|------|------|------|
| 1 | P0 | 新建项目 | `NewProjectModal.jsx` + `Home.jsx` | ✅ 函数已封装 |
| 2 | P0 | 登录/注册 | `LoginModal.jsx` | ✅ 占位完成 |
| 3 | P0 | 主体页面 | `SubjectPage.jsx` | ✅ 占位完成 |
| 4 | P0 | 分镜页面 | `StoryboardPage.jsx` | ✅ 占位完成 |
| 5 | P0 | 初始镜头数据写死 | `StoryboardPage.jsx` | ⬜ 待修复 |
| 6 | P0 | 生成按钮未接通 | `SubjectPage.jsx` | ⬜ 待修复 |
| 6.2 | P0 | 剪辑成片占位未接通 | `Home.jsx` + `EditPage.jsx` + `src/api/composition.js` | ✅ 已修复 |
| 7 | P1 | 个人资料 | `ProfileModal.jsx` | ✅ 占位完成 |
| 8 | P1 | 账户菜单 | `AccountMenu.jsx` | ✅ 占位完成 |
| 9 | P1 | 首页数据 | `Home.jsx` | ✅ 函数已封装 |
| 10 | P1 | 全局设定 | `GlobalSettings.jsx` | ✅ 占位完成 |
| 11 | P2 | API 配置弹窗 | `ApiConfigModal.jsx` | ✅ 函数已封装 |
| 12 | P2 | 镜头查看器 | `ShotViewerModal.jsx` | ✅ 占位完成 |
| 13 | P2 | apiGetEpisodes/apiGetModels 未调用 | `SubjectPage.jsx` | ⬜ 待修复 |
| 14 | P2 | PARAM_OPTIONS 硬编码 | `StoryboardPage.jsx` | ⬜ 待修复 |
| 15 | P2 | EPISODES 兜底假数据 | `StoryboardPage.jsx` | ⬜ 待修复 |
| 16 | P2 | 批量弹窗模型列表硬编码 | `StoryboardPage.jsx` | ⬜ 待修复 |
| 17 | P2 | 创作视频封面与下载链路 | `CreationPage.jsx` + `AssetsPage.jsx` + `src/api/creation.js` + `src/api/assets.js` | ✅ 已修复 |
| 17.1 | P2 | 创作页配音区 1:1 迁移 | `CreationPage.jsx` + `CreationPromptBars.jsx` + `src/api/creation.js` | ✅ 已修复 |
| 18 | P3 | 资产页面 | `AssetsPage.jsx` | ⬜ 待修复 |
