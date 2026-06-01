# miioo 项目进度管理文档

> 最后更新：2026-06-01（补充官方 Vidu API 配置卡片与一 key 多模型复用）

---

## 一、项目背景

**产品名称**：miioo

**产品定位**：AIGC 影视化工作流产品，面向影视创作者，通过 AI 辅助完成从剧本创作到成片剪辑的全流程工作。

**当前阶段**：前端页面开发期（Design System 建设完成，业务页面开发中）

**协作模式**：设计师 + AI 前端（Suzy）负责前端页面，后端同学负责接口开发，完成后双方对接联调。

**仓库地址**：https://github.com/wangchengxv/miioo.git

---

## 二、一级功能模块

| 模块 | 核心功能 | 开发状态 |
|------|----------|----------|
| 首页 | 开始创作主按钮、登录/个人中心、设置、消息、社群二维码、创作手册、API 配置、Logo | ✅ 已完成 |
| 项目 | 新建项目、项目列表（卡片式）、工作流（全局设定/剧本/主体/分镜/剪辑成片） | 开发中 |
| 创作 | AI 生图、AI 生视频（参考即梦 AI 交互模式） | 待开发 |
| 资产库 | 项目资产、创作资产，可编辑 | 待开发 |

### 项目工作流详细说明

```
项目工作流
├── 全局设定
│   ├── 项目概况（角色/场景/道具/剧情结构数量统计）
│   └── 模型配置（LLM / 图片 / 视频 / 音频模型）
├── 剧本        ← LLM 对话创作剧本、分集管理
├── 主体        ← AI 制作角色 / 场景 / 道具
├── 分镜        ← AI 生成可编辑分镜
└── 剪辑成片    ← 接入第三方开源剪辑工具
```

---

## 三、技术栈

| 技术 | 版本 | 说明 |
|------|------|------|
| React | ^19.2.5 | UI 框架 |
| Tailwind CSS | ^4.2.4 | 样式，通过 `@theme` 注册 token |
| Vite | ^8.x | 构建工具 |
| @tailwindcss/vite | ^4.2.4 | Tailwind v4 Vite 插件 |

**主题**：仅深色主题，无浅色皮肤切换。

---

## 四、启动方式

```bash
# 克隆仓库
git clone https://github.com/wangchengxv/miioo.git
cd miioo

# 安装依赖
npm install

# 启动开发服务器（默认 http://localhost:5173）
npm run dev

# 构建生产包
npm run build

# 预览生产包
npm run preview
```

---

## 五、文件结构

```
miioo/
├── public/                    # 静态资源
├── src/
│   ├── assets/                # 图片、SVG 等资源
│   │   ├── hero.png
│   │   ├── home-bg.png
│   │   └── project-default-cover.png
│   ├── components/            # 通用组件
│   │   ├── PrimaryNav.jsx         # 左侧一级导航（expanded / compact / vertical）
│   │   ├── ApiConfigModal.jsx     # API 配置弹窗（多服务商，最多 9 张卡片）
│   │   ├── LoginModal.jsx         # 登录弹窗（手机号 / 微信扫码 / 绑定手机）
│   │   ├── AccountMenu.jsx        # 账户菜单 popup
│   │   ├── NewProjectModal.jsx    # 新建项目弹窗
│   │   ├── ProfileModal.jsx       # 个人资料弹窗
│   │   ├── BatchDownloadModal.jsx # 分镜批量下载弹窗
│   │   ├── ShotViewerModal.jsx    # 分镜镜头全屏查看弹窗
│   │   ├── Toggle.jsx             # 开关组件（分镜页使用）
│   │   └── LiquidGlassDefs.jsx    # 液态玻璃 SVG filter 定义
│   ├── layouts/               # 页面框架（侧边栏、顶栏）← 待建立
│   ├── pages/                 # 业务页面
│   │   ├── Home.jsx               # 首页 + 项目工作流 shell（导航、页面切换）
│   │   ├── ProjectList.jsx        # 项目列表页（卡片网格）
│   │   ├── GlobalSettings.jsx     # 工作流 — 全局设定
│   │   ├── ScriptPage.jsx         # 工作流 — 剧本（LLM 对话式创作）
│   │   ├── SubjectPage.jsx        # 工作流 — 主体（角色/场景/道具）
│   │   ├── StoryboardPage.jsx     # 工作流 — 分镜（分镜卡片、批量下载、镜头查看）
│   │   ├── ButtonShowcase.jsx     # 按钮组件展示页
│   │   └── InputShowcase.jsx      # 输入框组件展示页
│   ├── api/                   # 接口函数（按模块命名）
│   │   ├── auth.js                # 登录/注册/登出
│   │   ├── user.js                # 用户信息/头像/注销
│   │   ├── project.js             # 项目增删改查
│   │   ├── config.js              # API 配置读写（apiGetApiConfig / apiSaveApiConfig / apiTestConnection）
│   │   ├── storyboard.js          # 分镜/镜头增删改生成
│   │   ├── subject.js             # 主体（角色/场景/道具）增删改生成
│   │   └── assets.js              # 资产库（项目资产/创作资产/详情）
│   ├── ref/                   # 设计稿参考代码（只读，不引入业务）
│   ├── App.jsx                # 根组件
│   ├── main.jsx               # 入口文件
│   └── index.css              # 全局样式 + Design Token 定义
├── design-system/             # 设计系统文档（AI 开发必读）
│   ├── tokens.md              # Token 完整说明 ← 开发前必读
│   ├── spacing.md             # 间距规范 ← 随写随更新
│   ├── motion.md              # 动效规范（待完成）
│   ├── patterns.md            # 交互模式（待完成）
│   └── components/            # 组件文档
│       ├── button.md
│       ├── input.md
│       ├── tag.md
│       ├── form.md
│       ├── modal.md
│       ├── select.md
│       ├── toast-notification.md
│       ├── tooltip.md
│       ├── checkbox-radio.md
│       └── tab.md
├── PROJECT.md                 # 本文档
├── package.json
└── vite.config.js
```

---

## 六、当前进度

### Design System 文档
- [x] tokens.md — Token 完整定义
- [ ] motion.md — 动效规范
- [ ] patterns.md — 交互模式

### 组件文档（design-system/components/）
- [x] Button 按钮
- [x] Input 输入框
- [x] Tag 标签
- [x] Form 表单布局
- [x] Modal 弹窗
- [x] Select 选择器
- [x] Toast & Notification 提示
- [x] Tooltip 提示气泡
- [x] Checkbox & Radio
- [x] Tab 标签页
- [x] Navigation 导航（PrimaryNav 组件，expanded / compact / vertical 三种变体）
- [x] Switch Button 开关按钮（API 配置 / 模型卡片开关场景）

### 业务页面（src/pages/）
- [x] 首页 — 顶部栏（Logo、创作手册按钮、登录按钮）
- [x] 首页 — 左侧一级导航（4个主导航按钮，vertical 变体，56×56，液态玻璃激活态）
- [x] 首页 — 左侧底部工具栏（4个图标按钮，compact 变体，32×32）
- [x] 首页 — 开始创作按钮（200×52，PulsingBorder 动效）
- [x] 首页 — 底部工具交互（社群二维码、消息中心、更多菜单 popup；API 按钮打开配置弹窗）
- [x] 首页 — 登录弹窗原型（手机号登录 / 微信扫码 / 绑定手机号）
- [x] 首页 — API 配置弹窗（推荐配置 / 多服务商卡片，最多 9 张，支持新增与编辑自定义服务商）
- [x] 首页 — 交互验收（API 配置多服务商新增与编辑已手动验证通过）
- [x] 首页 — 细节收尾（通知详情弹窗、更多菜单补充选项、浮窗点击外部收起等）
- [x] 项目列表页 — 架构调整（ProjectList 作为纯内容组件，Home.jsx 统一管理导航与页面切换）
- [x] 项目列表页 — 内容区（卡片网格、搜索、新建、重命名、删除）
- [x] 项目列表页 — 导航栏细节（gap、indicator radius、padding 收窄动画）
- [x] 项目列表页 — 卡片交互（悬停边框高亮、hover 遮罩、点击缩放动效、点击进入工作流）
- [x] 项目工作流 — 顶部工作流导航栏（进入项目后 headbar 替换为工作流专属布局：Logo + 右侧操作区 + 5步骤条绝对居中）
- [x] 项目工作流 — 步骤条交互（全局设定/剧本始终可点击；主体/分镜/剪辑无内容时禁用；激活步骤 PulsingBorder 高亮；高度统一 32px）
- [x] 项目工作流 — 步骤解锁逻辑（主体/分镜/剪辑步骤一旦有内容即永久解锁，不因内容清空而重新禁用）
- [x] 项目工作流 — 全局设定页面（项目概况统计卡片、模型配置区含对话/图片/视频/配音模型 tab 与模型卡片）
- [x] 项目工作流 — 剧本页面（单剧本工作区模型；InputCard 固定底部 700px；AI 思考动画 + 流式输出；左侧剧集目录（首发后常驻）；右侧剧本查看/编辑双态；编辑态富文本（Tiptap）+ 工具栏；左右联动滚动定位；定稿后解锁主体步骤）
- [x] 项目工作流 — 主体页面（角色/场景/道具卡片列表；有内容时触发步骤解锁回调）
- [x] 项目工作流 — 分镜页面（分镜卡片网格；集数切换；批量下载 BatchDownloadModal；镜头全屏查看 ShotViewerModal；Toggle 开关组件；从 Home 接收 chars/scenes/props 资产数据）
- [x] 项目工作流 — 全局设定细节修正（StatCard 标题/数值移至顶部渐变遮罩；跳转按钮移至右下角）
- [x] 项目工作流 — 全局设定资产概况卡片完善（2026-05-19）：
  - 剧集结构卡片：pending 状态数字颜色改为 `#FFFFFF99`（60% 白），集数标签字号 10px → 12px，容器始终可见，无数据时显示空状态图标
  - 角色/场景/道具卡片：有素材时展示 3×3 宫格（取 SubjectPage 定稿图 imageUrl，最多 9 张，均分父容器，gap 4px，圆角 4px，无图格子保留 `#FFFFFF08` 背景）；无素材时显示空状态图标
  - 标题和数量统计移至卡片内顶部（position: relative + zIndex: 1，grid 用 flex: 1 + minHeight: 0 填充剩余空间）
  - 点击场景/道具卡片直接跳转到主体页对应 Tab 激活态（onGoToSubject 接收 tab 参数）
  - 修复角色数量显示为 0 的 BUG：SubjectPage 挂载时通过 useEffect 将 INITIAL_CHARS 同步到 Home.jsx 的 sharedChars（仅当 externalChars 为 null 时触发）
- [x] 项目工作流 — 剧本流式动画 BUG 修复（离开页面再返回不再重播动画；streamingIndex 提升至 Home.jsx 持久化，通过 GlobalSettings → ScriptPage → ScriptPanel → AiStreamingContent 受控传递）
- [x] 前端 API 接入审查（2026-05-18）— 扫描全部页面和组件，找出所有硬编码数据和缺失接口调用，逐一补全参数传递逻辑并用 mock 函数占位；详见 `API_AUDIT.md`
- [x] 项目工作流 — 分镜页面 BUG 修复（2026-05-19）：
  - 黑屏修复：`AssetPickerModal` 组件被多处引用但从未定义，导致 React 渲染崩溃；添加占位实现解除黑屏（待后续接入真实资产选择逻辑）
  - 提示词输入框 `@` 标签颜色污染问题：同名但不同类型的标签（如场景和道具同名）会互相覆盖颜色；确认业务上保证 chars/scenes/props 之间不重名，原逻辑可正常工作，回滚至稳定版本
- [x] 项目工作流 — 剧本页面响应式修复（2026-05-19）：屏幕宽度 < 1240px 时 InputCard 宽度跟随剧本框收缩（`width: min(700px, 100%)`，移除 `flexShrink: 0`）
- [x] 项目工作流 — 剧本页分集删除闭环（2026-05-26）：
  - `ScriptPage.jsx` 左侧分集列表补充删除入口，接入已有 `apiDeleteEpisode(projectId, episodeId)`
  - 删除当前选中分集后，自动回退到相邻分集；若已删空，则页面状态回退到初始态
  - 删除入口在剧本生成中 / 主体提取中禁用，避免和进行中的异步流程冲突
- [x] 项目工作流 — 剧本页整稿自动拆分分集闭环（2026-05-29）：
  - 新增 `src/api/projectScript.js`，接入后端 `script-workspace` 的主剧本保存、拆分预览与 finalize 能力，页面层不直接处理后端字段
  - `ScriptPage.jsx` 现支持把当前富文本框内容作为整稿源：点击“定稿”后先保存整稿，再自动触发拆分预览；若已有旧分集，则先预览、确认后再覆盖左侧正式分集
  - 后端 `project_script_service.py` 已补“规则优先拆分”能力，可识别 `第1集 / 第 1 集 / 第一集` 等显式标题；未识别到明确集标题时，再回退原有 AI 拆分
  - finalize 确认后会自动批量提取各分集主体，并把成功提取的分集状态推进到 `extracted`；若部分分集提取失败，页面会给出失败集数反馈，但不回滚已拆分成功的正式分集
- [x] 项目工作流 — 分镜页面优化（2026-05-19）：
  - 工具栏批量生成按钮合并：原「批量生成分镜图」+「批量生成分镜视频」两个按钮合并为单个「批量生成」按钮，点击打开 BatchImageModal
  - 分镜卡片媒体列空状态悬停按钮优化：移除「本地上传」按钮，仅保留单个蓝色 AI 生成按钮（图片列显示「创作图片」，视频列显示「创作视频」），带 slideUpBounce 弹入动画
  - 集数切换器宽度稳定：新增 `measureRef` 隐藏 span 动态测量最长集数文本宽度，切换开/关状态时容器宽度不再跳变
- [x] 通用组件 — AssetPickerModal 项目切换下拉（2026-05-19）：
  - 原「这是项目名称」静态 UI 改为真实可交互下拉菜单
  - 新增 `projects`（项目名数组）、`activeProject`（当前选中）、`onProjectChange`（切换回调）三个 prop
  - 下拉列表通过 `createPortal` 渲染到 `document.body`，`position: fixed` 锚定触发按钮下方，点击外部自动关闭
  - 当前选中项右侧显示蓝色勾（`#2DC3E1`），悬停行背景 `#FFFFFF0F`，触发按钮打开时背景加深至 `#FFFFFF1A`，箭头图标旋转 180°
- [x] 项目工作流 — 生成分镜视频弹窗定稿（2026-05-19）：
  - 删除原「首尾帧生视频」/「多参生视频」Tab 分页，改为 radio 单选器「生成方式」（全能参考 / 首尾帧 / 多图参考）
  - 全能参考字段：选择模型、参考主体、参考图、参考视频、参考音频、时长、分辨率、音效
  - 首尾帧字段：选择模型、首帧图（含「使用当前分镜图」快捷块）、尾帧图可选（含「使用下一分镜图」快捷块）、时长、分辨率、音效
  - 多图参考字段：选择模型、参考主体、参考图、时长、分辨率、音效
  - 新增 `FrameUploadSlot` 组件：在标准双通道上传容器旁增加快捷块，有分镜图时显示缩略图（72×40，默认 60% 透明度，hover 100%）+ 文字，点击直接填入；无分镜图时显示灰色占位图标（不可点击）
  - `setVideoPanel` 调用时同步传入 `nextShot`，`GenerateVideoPanel` 接收 `nextShot` prop 用于尾帧快捷块
- [x] 通用组件 — AssetPickerModal 音频支持（2026-05-19）：
  - 新增 `PROJECT_SUB_TABS_AUDIO = ['音频']`、`CREATIVE_SUB_TABS_AUDIO = ['配音']` 常量
  - `accept === 'audio'` 时仅显示音频相关分页，屏蔽图片/视频分页
  - mock 数据补充 `audio` / `dubbing` 数组；`SUB_TAB_KEY_MAP` 新增 `'音频': 'audio'`、`'配音': 'dubbing'`
  - `AssetCard` 音频类型显示音符 SVG 占位图标
  - `PanelUploadSlot` accept 映射修复：`audio/*` 正确传递 `accept='audio'` 给 AssetPickerModal（原先漏判导致音频 tab 不显示）
- [x] API 层重构（2026-05-20）— 将各页面/组件顶部内联的 API stub 函数统一迁移至 `src/api/` 模块：
  - 新建 `src/api/auth.js`：`sendVerificationCode`、`loginWithPhone`、`bindPhone`（来自 LoginModal）、`apiLogout`（来自 AccountMenu）
  - 新建 `src/api/user.js`：`apiUpdateUser`、`apiUploadAvatar`、`apiDeleteAccount`（来自 ProfileModal）
  - 新建 `src/api/project.js`：`apiUpdateProject`（来自 GlobalSettings）
  - 新建 `src/api/storyboard.js`：`apiUpdateShotFinalized`（来自 ShotViewerModal）+ `apiUploadFile`、`apiGenerateImage`、`apiGenerateVideo`、`apiCreateShot`、`apiUpdateShot`、`apiDeleteShot`、`apiReorderShots`（来自 StoryboardPage）
  - 新建 `src/api/subject.js`：`apiCreateSubject`、`apiUpdateSubject`、`apiDeleteSubject`、`apiGenerateSubjectImage`、`apiBatchGenerate`、`apiGetEpisodes`、`apiGetModels`（来自 SubjectPage，含 MOCK_EPISODES 常量迁移）
  - 7 个原文件改为 import 引用，stub 函数块已删除
- [x] API 接口补全（2026-05-20）— 在 `src/api/` 各模块补充缺失的读取类接口，并将页面硬编码数据替换为 API 调用：
  - `src/api/project.js` 新增 `apiCreateProject`、`apiGetProjects`；Home.jsx 新建项目改为调用 `apiCreateProject`，项目列表初始化改为 `apiGetProjects`
  - `src/api/user.js` 新增 `apiGetCurrentUser`、`apiGetNotifications`；Home.jsx AccountMenu 的用户信息改为从 `apiGetCurrentUser` 加载
  - 新建 `src/api/config.js`：`apiTestConnection`、`apiSaveApiConfig`；ApiConfigModal.jsx 测试连接和保存配置改为调用真实 stub，移除 `Math.random()` mock
  - `src/api/storyboard.js` 新增 `apiGetShots`；StoryboardPage 镜头列表改为 `useEffect` + `apiGetShots(episode)` 加载，初始值从 `INITIAL_SHOTS` 改为 `[]`
  - SubjectPage 生成图片按钮 `onClick` 解注释，正式调用 `apiGenerateSubjectImage`
  - StoryboardPage `EPISODES` 常量回退为 `[]`；BatchImageModal / BatchVideoModal 模型选项改为 `useEffect` + `apiGetModels()` 动态加载
  - 新建 `src/api/assets.js`：`apiGetAssetDetail`、`apiGetShotDetail`、`apiGetShotVideoDetail`、`apiGetCreativeDays`、`apiGetProjectAssets`；AssetsPage.jsx 全部 MOCK_* 常量替换为 API 调用（ProjectAssetsPanel、CreativeAssetsPanel、AssetCard 详情弹窗均改为按需加载）
  - 修复 AssetsPage.jsx 编辑过程中 `handleStar` 函数声明被误删导致的 parse error
- [x] 通用组件 — ProfileModal 交互补全（2026-05-20）：
  - 输入框（用户名/手机号/微信）补全 hover 状态：鼠标悬停时描边从 `rgba(255,255,255,0.1)` 变为 `rgba(255,255,255,0.2)`，hover 事件挂在外层 wrapper 上（含 label 区域）
  - 头像可编辑：点击头像弹出系统文件选择窗口，限制格式为 jpg/jpeg/png/gif/webp
  - 头像上传接入 `apiUploadAvatar`（`src/api/user.js`），上传成功后弹窗内实时更新头像显示；mock 返回 `{ avatarUrl: null }` 时保持默认 SVG 头像
  - `Avatar` 组件支持 `src` prop：有 URL 时渲染 `<img>`，无 URL 时渲染默认 SVG
  - `ProfileModal` 内部维护 `avatarUrl` state（初始 null），AccountMenu 头像同步待真实接口就绪后处理
- [x] 通用组件 — ApiConfigModal 模型列表接入 API 规范（2026-05-20）：
  - `createDefaultState()` 中 `onelinkModelsByTab` 不再依赖本地假数据，初始化完全由 `src/api/config.js` 的真实聚合返回驱动
  - `src/api/config.js` 已改为真实编排 `GET/POST/PATCH/DELETE /api/providers`、`GET/POST/PATCH/DELETE /api/models`、`POST /api/providers/oneclick-setup`
  - `ApiConfigModal` 打开时调用 `apiGetApiConfig()` 初始化 state，并在保存/测试时通过 `apiSaveApiConfig()` / `apiTestConnection()` 与后端同步
  - 已移除写死模型数、写死日期和连接测试 mock，页面不再依赖 `/api-config` 伪接口
- [x] 创作页 / 资产库 — 视频资产封面与下载修复（2026-05-26）：
  - `backend/app/routers/creation.py` 新增创作视频单个下载与批量 ZIP 下载接口，前端不再绕过后端直连原始视频 URL
  - `src/api/creation.js`、`src/api/assets.js` 统一创作视频下载链路，去掉资产库创作视频下载对 `/api/creation/videos?page_size=100` 的隐式依赖
  - 视频封面兜底改为“仅缩略图可作为图片预览”，无缩略图时在创作页和资产库显示视频占位图标，不再把 `mp4` 地址直接塞进 `<img>`
- [x] 创作页 / 分镜页 — Seedance 生视频分辨率参数透传修复（2026-05-26）：
  - 排查确认前端创作页参数按钮会正确更新本地 `ratio / resolution / duration` 选择，问题出在后端 `video_gen.py` 的 Seedance 上游调用漏传 `resolution`
  - `backend/app/services/video_gen.py` 已补上 Seedance 请求的 `resolution` 透传，创作页 `POST /api/creation/videos/generate` 与分镜页 `POST /api/projects/{project_id}/storyboards/{storyboard_id}/generate-video` 共用链路同时生效
  - 修复后，界面选中的分辨率不再只写进任务记录和资产元数据，而会真正带到上游视频模型请求中
- [x] 项目工作流 — 主体页开始智能分镜闭环打通（2026-05-26）：
  - `SubjectPage.jsx` 的 `开始智能分镜` 不再只是切换步骤，改为先按当前选中分集调用真实分镜生成接口
  - `src/api/storyboard.js` 新增 `apiGenerateStoryboardsFromEpisode(projectId, episodeId, model?)`，对接 `POST /api/projects/{projectId}/storyboards/generate`
  - `Home.jsx` 接收当前 `episodeId` 后再进入分镜页，分镜页沿用已有读取逻辑直接展示新生成结果
  - 当前仅打通“按当前分集生成分镜”，全项目基于正式主剧本批量生成分镜入口留待后续独立补充
- [x] 项目工作流 — 剧本页发送按钮补充中断生成（2026-05-26）：
  - `ScriptPage.jsx` 发送按钮在 `thinking / streaming` 阶段切换为可点击的中断按钮，不再只有发送能力
  - 沿用现有 `AbortController` 中断流式生成，页面层补最小必要状态承接，不改原有布局与样式结构
  - 中断时若已收到部分流式内容，会以 `draft` 状态落回当前分集，避免界面退出生成态后内容丢失
- [x] 项目工作流 — 分镜生成提取逻辑优化（2026-05-26）：
  - `backend/app/services/storyboard_gen.py` 参考 `BigBanana-AI-Director-feature_prompttemplate` 的思路，新增“剧本节拍提取 -> 目标镜头数规划 -> 二次纠偏”的生成流程
  - 不再只把整段分集剧本直接交给模型自由拆分，而是先抽取关键剧情节拍并强约束返回精确镜头数量，降低漏提取和跳剧情的概率
  - 生成结果新增后处理补齐：角色/场景/道具名称缺失时会结合主体库原名回填，镜头数量不足时按剧情节拍补足，避免返回过少镜头
  - `backend/app/routers/storyboards.py` 会把分集标题、集数透传给生成服务，并将镜头对应的 `beat_refs` 落到 `gen_params` 便于后续排查
- [x] 项目工作流 — 剪辑成片首版迁移（2026-05-26）：
  - 参考 `frontendcankao` 项目级导出页，新增 `src/pages/EditPage.jsx` 和 `src/components/edit/` 局部组件，将 `Home.jsx` 的 `edit` 步骤从占位态替换为真实剪辑页
  - 新增 `src/api/composition.js` 对接 `audio_clips`、`video_clips`、`compositions`，并通过 `src/lib/composition.js` 统一自动时间线、草稿恢复、字幕轨拆分与保存载荷
  - 首版闭环范围：自动按分镜视频/分镜图生成时间线、补挂配音与字幕、支持素材池追加、保存草稿、提交渲染、轮询结果回显
  - 补齐 `StoryboardPage.jsx` 顶部「开始剪辑」真实跳转：仅当当前分镜存在已生成视频时解锁并进入 `EditPage.jsx`，从分镜视频资产自然承接到剪辑成片
  - 当前未纳入复杂拖拽剪辑库与重型时间线编辑，只保留顺序调整、删除片段、字幕文本修改等最小必要能力
- [x] API 配置 / 配音链路 — 新增 AI Ping 语音供应商适配（2026-05-27）：
  - `ApiConfigModal.jsx` 自定义服务商下拉新增 `AI Ping`，选择后会自动预填 `https://aiping.cn/api`
  - 后端 `user_api_key.py` 新增按 `voice` 分类模型反查 provider 的能力，配音链路不再固定写死 OneLinkAI
  - 后端 `tts.py` 新增 AI Ping TTS payload 适配：支持 `/api/v1/audio/speech`、`text + voice_setting` 请求体，以及 base64 音频响应落盘
  - 创作页独立配音、创作镜头配音、项目 `audio-clips` 三条语音生成链路已共用这套 provider 解析与 AI Ping 适配
  - 当前遗留：页面音色列表仍主要来自 `voices` 表，若后续要在 UI 中直接展示更多 AI Ping 专属音色，还需补音色数据同步
- [x] 创作页 — 配音区 1:1 交互迁移（2026-05-27）：
  - `src/components/creation/CreationPromptBars.jsx` 的音频栏已从简化版 `select + input` 升级为参考 `frontendcankao` 的完整交互结构，补齐音色弹层、试听、收藏、语速/情绪弹层与自定义音色入口
  - `src/pages/CreationPage.jsx` 已补齐创作页音色状态、收藏切换、音色筛选拉取、系统音色选择，以及自定义音色的真实上传落库、重命名、删除闭环
  - `src/api/creation.js` 继续作为创作页音色适配层，并新增自定义音色创建、更新、删除接口封装；页面层不直接处理后端字段
  - `miioo/backend/app/routers/voices.py` 已新增自定义音色创建 / 更新 / 删除接口，并将 `全部音色 / 自定义音色 / 收藏` 三个 Tab 的查询口径对齐到页面交互
  - 当前遗留：自定义音色虽然已真实落库并可跨刷新保留，但配音生成链路仍未接入第三方音色克隆能力，暂时不能直接用于真实 TTS 生成
- [x] API 配置 / 创作页视频 — OneLinkAI Vidu 接入方案梳理（2026-05-27）：
  - 目标口径定为“用户只输入一次 OneLinkAI API Key”，通过 `POST /api/providers/oneclick-setup` 自动同步 Vidu 相关视频/图片模型到模型基座，页面侧继续只消费 `src/api/config.js` 聚合结果
  - `onelink_presets.py` 后续需按 `/大模型官方文档/vidu文档/onelinkai vidu.md` 使用真实 API 模型名同步 Vidu 模型清单，本轮已收敛为图片 `image-vidu-q2`，视频 `video-vidu-q2 / vidu-q2-turbo / video-viduq3-pro`
  - `model_capabilities.py` 需围绕真实模型名维护能力事实源，不能再继续扩散上一轮的临时占位模型口径；当前创作页能力已围绕文生视频、首帧参考、首尾帧、智能多帧与图片参考生图收口
  - 创作页视频打通顺序定为：先补模型基座与能力约束，再补 `video_gen.py` 的 Vidu 路由分发与 payload 映射，最后补 `CreationPage.jsx` / `CreationPromptBars.jsx` 的最小参数承接，避免页面先改但后端协议未定
  - 分镜功能迁移不建议直接并行做；应在创作页视频完整打通并沉淀统一 `src/api/creation.js` / `video_gen.py` 能力后，再让 `storyboard` 侧复用同一套模型能力、任务轮询和参数映射，减少双处维护
- [x] API 配置 / 创作页图片视频 — OneLinkAI Vidu 最新模型接入完成（2026-05-27）：
  - `miioo/backend/app/services/onelink_presets.py` 已切换为 OneLinkAI Vidu 真实模型名：图片 `image-vidu-q2`，视频 `video-vidu-q2 / vidu-q2-turbo / video-viduq3-pro`，并移除了旧占位模型清单
  - `miioo/backend/app/services/model_capabilities.py` 已成为统一能力事实源，创作页与后端会按真实模型名收敛文生视频、首帧参考、首尾帧、智能多帧与图片参考生图
  - `miioo/backend/app/services/video_gen.py` 已按 `generation_mode` 分流到 OneLinkAI Vidu 的 `text2video / img2video / start-end2video / reference2video / multiframe`
  - `miioo/frontend/src/api/creation.js`、`src/pages/CreationPage.jsx`、`src/components/creation/CreationPromptBars.jsx` 已完成最小承接：用户先选模型，再按模型能力选择生成方式，且 `start_end`、`multiframe` 等模式不会再被旧 `reference_mode` 错误裁掉关键参数
  - 本次打通页面闭环为“创作页图片 + 视频”，主要改动层落在模型基座、能力表、创作页 API 适配层与页面最小状态承接；当前遗留是“分镜页尚未迁移复用这套能力”，下一步最适合继续推进分镜页视频链路复用
- [x] 创作页 / 资产库 — 创作视频结果卡片点击查看详情对齐（2026-05-28）：
  - `src/components/creation/CreationWorkspaceChrome.jsx` 的创作结果卡片已补齐整卡点击预览，行为对齐资产库创作视频卡片，不再只有封面区域可点开详情
  - 卡片内“收藏 / 下载 / 删除 / 选中”按钮已阻止事件冒泡，避免点击操作按钮时误触发详情弹层
  - 本次改动只补页面最小必要交互承接，未调整既有样式结构
- [x] 创作页 — 视频生成方式下拉改为上翻展示（2026-05-28）：
  - `src/components/creation/CreationPromptBars.jsx` 的“方式”选择器弹层由按钮下方改为按钮上方展示，避免底部工具区场景下被遮挡或超出可点区域
  - 改动仅调整弹层定位方向，从 `top` 改为 `bottom`，保留原有尺寸、阴影、圆角和交互，不扩散修改其他选择器
  - 本次打通页面闭环为“创作页生视频参数选择”，主要改动层落在页面组件最小承接；当前未统一处理其它下拉方向策略，若后续同类入口也临近底边，可再抽公共定位规则
- [x] 资产库 — 卡片空态占位图标响应式缩放修复（2026-05-28）：
  - `src/pages/AssetsPage.jsx` 中项目资产/创作资产卡片的图片、视频、音频空态占位由固定像素改为随卡片尺寸自适应缩放，并保留原视觉上限
  - 修复页面缩小时占位图标不随卡片同比缩小的问题，仅调整占位内容尺寸策略，不改卡片布局、圆角、边框和交互样式
  - 当前变更覆盖资产卡片空态；若后续发现其它面板存在同类固定尺寸占位，再按同一策略局部复用
- [x] API 配置 / OneLinkAI — 默认 AI 水印开关接入（2026-05-28）：
  - `ApiConfigModal.jsx` 的 OneLinkAI 子配置弹层新增“图片 AI 水印”与“视频 AI 水印”两个默认开关，默认均为关闭，仅补最小必要状态承接，不改现有样式结构
  - `src/api/config.js` 已将 provider 返回的 `default_image_watermark / default_video_watermark` 归一为前端口径 `onelinkImageWatermarkEnabled / onelinkVideoWatermarkEnabled`，并在一键配置后通过 provider PATCH 持久化
  - 后端 `api_providers` 已新增两个默认水印字段，创作页、主体页、分镜视频、视频片段等链路在未显式传 `watermark` 时会自动继承 provider 默认值，生成资产元数据会回写最终生效值
  - 当前遗留：部分 OneLinkAI 模型上游尚未真实支持 `watermark` 参数；本轮仅做 API 配置页默认值入口，未额外新增单次生成覆盖开关
  - 本次打通页面闭环为“API 配置页 / OneLinkAI 默认 AI 水印配置”，主要改动层落在 backend provider 配置、`frontend/src/api/config.js` 与 `ApiConfigModal.jsx`；下一步更适合继续推进创作页/分镜页对默认水印策略的 UI 回显与提示
- [x] 登录链路 / API 配置 — `api_providers` 默认水印字段缺列兼容修复（2026-05-28）：
  - 问题表现：本地旧数据库未执行新增默认水印字段的 Alembic 后，`GET /api/auth/me` 在查询已启用 provider 时会因 `api_providers.default_image_watermark` / `default_video_watermark` 缺失直接返回 500
  - `backend/app/database.py` 已扩展运行时 schema 兼容逻辑：检测到 `api_providers` 表存在但缺少默认水印字段时，自动补齐两个布尔列并回收默认值
  - `backend/app/main.py` 已在应用启动阶段执行该兼容逻辑，避免本地开发库漏迁移时先打挂登录态与 API 配置读取
  - 当前遗留：该兜底主要服务本地联调旧库；正式环境仍应按标准流程执行 Alembic 迁移，避免长期依赖运行时补列
- [x] 创作页 — 视频结果弹窗提取首尾帧闭环（2026-05-28）：
  - `src/components/creation/CreationWorkspaceChrome.jsx` 的视频结果 `PreviewModal` 已新增“提取首帧”“提取尾帧”两个最小动作入口，沿用现有按钮样式和 `busy` 禁用态，不改既有视觉结构
  - `src/api/assets.js` 已新增统一资产接口封装 `POST /api/assets/{asset_id}/extract-frame`，`src/api/creation.js` 已补创作页轻封装，页面层不直接处理提帧请求细节
  - `src/pages/CreationPage.jsx` 已接入弹窗 handler、成功/失败提示与图片列表刷新；创作视频的 `assetId` 现可映射到统一资产提帧接口，并将提取结果回流到创作图片列表
  - 继续完善后，创作页视频弹窗提帧成功会自动切到图片态并打开新提取图片的预览弹窗，减少用户二次查找成本
  - 本次打通页面闭环为“创作页视频结果弹窗 -> 提取首帧/尾帧 -> 创作图片列表回显”，主要改动层落在 `src/api/` 适配层与创作页最小状态承接
- [x] 资产库 / 分镜页 — 视频查看弹窗复用提取首尾帧（2026-05-28）：
  - `src/pages/AssetsPage.jsx` 的 `AssetDetailModal` 已在视频详情弹窗中补齐“提取首帧”“提取尾帧”入口，沿用现有详情动作区结构和 `busyAssetId` 互斥态，不改原有样式体系
  - `src/components/ShotViewerModal.jsx` 已复用统一资产提帧接口，补齐分镜视频查看弹窗内的提取首帧/尾帧动作与轻提示；`src/pages/StoryboardPage.jsx` 同步补传 `assetId`，确保真实视频资产可定位
  - 继续完善后，资产库视频详情弹窗提帧成功会直接切到新图片的详情预览；分镜查看弹窗当前仍保持轻提示，不额外新增预览层
  - 本次打通页面闭环为“资产库视频详情弹窗 / 分镜查看弹窗 -> 提取首帧/尾帧 -> 图片资产沉淀”，主要改动层落在统一 `src/api/assets.js` 复用与页面最小必要状态承接
- [x] 分镜页 — 生成面板视频资产 ID 回传补齐（2026-05-28）：
  - `src/pages/StoryboardPage.jsx` 中 `GenerateVideoPanel` 的右侧视频列表现已在真实生成完成后保留 `storyboardVideo.assetId` 和文件名，查看弹窗可直接复用提取首帧/尾帧能力
  - 通过资产选择器加入的已有视频也会继续保留 `assetId`，避免右侧视频列表只剩 `url` 而无法定位真实资产
  - 当前遗留进一步收敛为：仅本地临时视频预览、尚未上传/未落成真实资产的视频不会显示提帧入口；一旦变成真实资产即可复用同一链路
- [x] 创作页 / 分镜页 — 模型能力说明 tooltip 化（2026-05-28）：
  - `backend/app/services/model_capabilities.py` 中图片/视频模型的 `notes` 文案已统一润色，修正原有错别字与口径不一致问题，继续作为前端模型说明事实源
  - 新增 `src/components/CapabilityInfoButton.jsx`，将原本占据排版的长说明收敛为小型 `?` 入口，鼠标悬停时展示多行细节说明
  - `src/components/creation/CreationPromptBars.jsx` 与 `src/pages/StoryboardPage.jsx` 已接入该能力说明按钮：创作页图片/视频模型、分镜页图片/视频生成面板均可查看模型限制与路由说明
  - 本次改动仅优化提示承接与排版，不改既有参数选择逻辑、模型能力校验规则和页面主结构
- [x] 分镜页 — 图片生成面板 JSX 语法错误修复（2026-05-28）：
  - `src/pages/StoryboardPage.jsx` 的图片生成面板“模型说明”条件渲染补回缺失的 `</div>`，与视频生成面板结构保持一致
  - 修复 `imageCapabilitySummary.lines?.length ? (...) : null` 分支闭合不完整导致的 `[plugin:vite:oxc] Unexpected token` 构建报错
  - 本次仅修复 JSX 结构配对问题，未改动样式、交互和接口逻辑
- [x] API 配置 / AI Ping — 独立占位展示模块接入（2026-05-28）：
  - `src/components/ApiConfigModal.jsx` 已将 `AI Ping` 从“自定义服务商”下拉提升为 API 配置页推荐区的独立卡片，交互形态对齐 `OneLinkAI`，但保持最小样式改动
  - `src/api/config.js` 已新增 `AI Ping` 独立 provider 识别与聚合字段，前端会单独承接 `provider + models`，不再混入普通 `customProviders`
  - `AI Ping` 子配置弹层当前聚焦“API Key + 配音模型”占位承接，并明确标注后续仍需后端补齐 `oneclick-setup` 才能实现类似 `OneLinkAI` 的自动同步
  - 本次打通页面闭环为“API 配置页 -> AI Ping 独立入口 -> 占位配置保存/测试 -> 主卡回显”，主要改动层落在前端聚合适配层与弹窗最小状态承接
  - 当前遗留：后端尚无 `AI Ping` 专属一键预置模型同步与更贴合 TTS-only 的测试连通性逻辑，后续若补后端能力，再把占位模块升级为真实一键配置
- [x] 创作页 — 图片/视频生成栏“模型说明”DOM 顺序回写（2026-05-28）：
  - `src/components/creation/CreationPromptBars.jsx` 中图片生成栏与视频生成栏的 `CapabilityHintRow` 已从输入内容区移动到各自工具栏控件组末尾，与浏览器预览中的最新 DOM 顺序保持一致
  - 本次仅调整 JSX 节点位置，完整保留原有 `paddingTop / display / alignItems / gap` 样式、子节点内容与交互，不扩散修改其它元素
- [x] 创作页 — 配音音色按钮弹层闪动修复（2026-05-28）：
  - 问题定位为 `CreationPage.jsx` 里的 `fetchAudioVoices` 在每次渲染都会重建，导致 `CreationPromptBars.jsx` 的音色弹层打开后反复触发 `useEffect` 拉取和 loading 切换，表现为弹窗持续闪动
  - 已将 `fetchAudioVoices` 收敛为稳定的 `useCallback` 回调，只修复弹层副作用依赖，不调整现有配音栏样式、按钮尺寸和弹层布局
  - 本次打通页面闭环为“创作页配音栏 -> 音色按钮 -> 音色弹层稳定展开”，主要改动层落在 `CreationPage.jsx` 页面状态与回调稳定性处理
- [x] 创作页 — 配音模型切换接入（2026-05-28）：
  - `src/api/creation.js` 的创作页初始化聚合已新增 `voice` 分类模型拉取，和图片/视频模型一样统一走 `GET /api/models?category=voice`
  - `CreationPage.jsx` 已补齐 `audioModels / audioModel` 状态，并在配音生成时把选中的 `model` 一并传给 `POST /api/creation/audios/generate`
  - `CreationPromptBars.jsx` 的配音栏已复用现有视频模型 pill 选择器样式，在“1.0X / 中性”参数按钮旁新增可随时切换的“配音”模型入口
  - 本次改动只补创作页配音模型的最小必要状态承接，不调整既有音色弹层、参数弹层和提交按钮样式结构
- [x] API 配置 / AI Ping — MiniMax-Speech-2.8-hd 自动预置与激活（2026-05-28）：
  - 后端新增 `aiping_presets.py`，将 `MiniMax-Speech-2.8-hd` 收敛为 AI Ping 当前预置配音模型；用户在 API 配置页输入 API Key 保存后，会自动创建/更新 AI Ping provider 并同步该模型
  - `backend/app/routers/providers.py` 新增 `POST /api/providers/aiping-setup`，保存时会自动启用 provider、同步预置模型，并按 AI Ping `/api/v1/audio/speech` 真实协议执行连通性测试
  - `backend/app/routers/models.py` 已补 AI Ping 预置模型兜底同步；旧账号若已有 AI Ping provider 但还没模型，重新打开 API 配置也能自动回补 `MiniMax-Speech-2.8-hd`
  - `frontend/src/api/config.js` 已改为优先走 `aiping-setup`，并在首次保存且本地模型列表为空时保留后端预置模型，不再被前端空列表反删
  - `src/components/ApiConfigModal.jsx` 的 AI Ping 配置说明已同步更新为真实自动配置口径；当前遗留是页面音色列表仍主要来自 `voices` 表，若后续要展示更多 AI Ping 官方音色，还需继续补音色数据源
- [x] API 配置 / Vidu 官方 — 独立卡片与一 key 多模型复用打通（2026-06-01）：
  - `src/components/ApiConfigModal.jsx` 已把 `Vidu` 提升为 API 配置页推荐区第三张固定卡片，交互对标 `OneLinkAI / AI Ping`，仅补最小必要状态与子弹层逻辑，不改现有样式结构
  - `src/api/config.js` 已新增 `Vidu` 独立 provider 识别、聚合和保存逻辑；保存时优先走 `POST /api/providers/vidu-setup`，并承接后端同步返回的官方图片/视频模型
  - `ApiConfigModal` 的 `Vidu` 子配置弹层现支持 API Key 保存、连接测试、图片/视频模型查看，以及对模型做启用、禁用、设为默认、手动补充等最小必要管理
  - 本次闭环口径为“一个官方 `Vidu API Key` 对多个官方 Vidu 图片/视频模型复用”，页面层继续只消费聚合后的 `providers + models` 结果，不直接感知后端字段细节
  - 当前遗留：实际前后端联调验收由人工继续执行；若后续还要补更细的官方参数说明或模型能力文案，可继续在 `model_capabilities` 与页面 `?` 提示中扩展
- [x] 配音链路 / AI Ping — MiniMax-Speech-2.8-hd 官方参数补齐（2026-05-28）：
  - 参考 `MiniMax-Speech-2.8-hd-api.md` 官方文档，后端同步配音链路已补充 `voice_setting / audio_setting / pronunciation_dict / timbre_weights / language_boost / voice_modify / subtitle_* / output_format / aigc_watermark` 等可选字段承接
  - 保持现有中转供应商路由不变，仍通过当前 `AI Ping` 供应商代理地址发起请求，只扩展请求体和响应解析，不改页面调用地址
  - `backend/app/services/tts.py` 已兼容 AI Ping 返回的 `hex / base64 / url` 三种音频结果格式，并将字幕链接、trace_id、extra_info 等附加信息回写到资产元数据
  - 当前仍明确限制为“同步非流式配音”闭环；若请求 `stream=true`，后端会直接拦截提示当前中转同步接口暂不支持流式输出，避免假支持
- [x] 创作页 — AI Ping 配音请求体兼容归一化（2026-05-28）：
  - `src/api/creation.js` 的 `apiGenerateCreationAudio()` 现会在提交前按 AI Ping 官方口径补齐 `stream=false + voice_setting.voice_id/speed/vol/pitch`
  - 当创作页当前模型为 `MiniMax-Speech-2.8-hd` 且页面仍选中了旧 `voices` 表中的 Azure/OneLinkAI 风格音色 ID（如 `zh-CN-*-Neural`）时，适配层会自动回退到可用默认音色 `male-qn-qingse`，避免因音色 ID 不兼容直接生成失败
  - 配音栏当前使用的中文情绪值（如 `中性 / 开心 / 悲伤 / 愤怒`）也会在提交前归一为 `neutral / happy / sad / angry` 等更贴近 AI Ping / MiniMax 的参数口径
  - 本次打通页面闭环为“创作页配音栏输入文案 -> 提交生成 -> AI Ping 请求参数兼容”；当前遗留仍是页面音色列表尚未切成 AI Ping 官方音色源，后续若要完全消除默认回退，应继续补音色数据同步
- [x] 创作页 — MiniMax `voice_id` 能力表接入音色弹窗（2026-05-28）：
  - 新增 `src/api/aipingVoiceCapabilities.js`，将 `MiniMax-Speech-2.8-hd-api.md` 中已梳理的官方示例 `voice_id` 与当前 AI Ping 兼容默认音色 `male-qn-qingse` 收敛为前端能力表事实源
  - `CreationPage.jsx` 在当前已选音色不在后端 `voices` 列表时，会回退到这份能力表继续承接显示和提交，避免“选中了官方 voice_id 但按钮回显丢失”
  - `CreationPromptBars.jsx` 的音色按钮弹窗现已新增 `MiniMax voice_id 能力表` 面板，按兼容默认 / 中文 / 英文 / 日文 / 粤语分组展示，支持直接点击选择
  - 粤语组额外提示 `language_boost=Chinese,Yue` 要求，便于前端后续继续补齐更完整的 MiniMax 配音参数承接
- [x] API 配置 — 模型卡片“设为默认”真实打通（2026-05-28）：
  - `src/components/ApiConfigModal.jsx` 已在模型卡片上补充“设为默认 / 默认中”按钮状态，尽量不改原有卡片结构，只增加最小必要交互承接
  - `frontend/src/api/config.js` 已把模型默认态纳入 `providers + models` 聚合保存逻辑；切换默认模型时会同步保存 `is_default`，新建模型若被设为默认也能一并落库
  - `backend/app/routers/models.py` 与 `backend/app/schemas/model_config.py` 已补齐默认模型一致性：设为默认会自动启用该模型，关闭当前默认模型时会同步清掉默认标记，避免默认态失真
  - 本次打通页面闭环为“API 配置页 -> 模型卡片设为默认 -> 保存配置 -> 后端默认模型真实生效”；当前默认模型已可被后端创作/生成链路按 `is_default` 真实选择
- [x] 项目模块 / 创作模块 — 页面打开时默认选中已配置厂商默认模型（2026-05-28）：
  - `src/api/subject.js` 当前会按 `is_default` 优先返回已启用模型；本次补齐各页面打开时的本地默认选中承接，统一回退到当前分类默认模型
  - `CreationPage.jsx` 现会在图片 / 视频 / 配音模型未选中或原值失效时，自动回退到当前可用默认模型，避免打开页面后仍残留旧模型值
  - `SubjectPage.jsx` 的主体生成面板与 `components/BatchGenerateModal.jsx` 的批量生成弹层，现会默认选中当前已配置的默认图片模型
  - `StoryboardPage.jsx` 的单镜头生图、批量生图、批量生视频弹层，现会在打开或模型列表刷新后自动选中对应分类的默认模型
  - 本次打通页面闭环为“API 配置页设默认模型 -> 打开项目模块 / 创作模块 -> 模型选择器默认落到已配置默认模型”
- [x] 创作页 — MiniMax 官方系统音色列表真实接入（2026-05-28）：
  - 后端新增 `GET /api/voices/official`，固定抓取并解析 MiniMax 官方 `system-voice-id.md`，将真实官方系统音色列表以当前前端可消费的音色结构返回，并做 1 小时缓存
  - `src/api/subject.js` / `src/api/creation.js` 已补 `official` 音色源；当创作页当前模型为 `MiniMax-Speech-2.8-hd` 时，音色弹窗“全部”列表会优先切到官方系统音色，而不是继续显示本地 `voices` 表中的旧预置音色
  - 官方系统音色当前不带收藏主键和试听地址，因此弹窗里会禁用收藏与试听按钮；粤语音色会透传 `language_boost=Chinese,Yue`，生成配音时可直接命中正确参数口径
  - 本次打通页面闭环为“创作页音色按钮弹窗 -> 真实官方系统音色列表展示与选择 -> 配音生成时透传官方 `voice_id` / 粤语 `language_boost`”；当前遗留是若后续要接 MiniMax 账号私有音色，还需继续补 `get_voice` 私有接口接入
- [x] 创作页 — MiniMax 中文 `voice_id` 能力说明与默认透传（2026-05-28）：
  - `src/api/aipingVoiceCapabilities.js` 新增中文 `voice_id` 能力说明生成函数，统一维护 `MiniMax-Speech-2.8-hd` 当前前端显式承接的中文音色 ID
  - `CreationPromptBars.jsx` 现已在配音模型入口与音色弹窗顶部增加能力说明 `?` 提示，直接展示“当前支持并会透传给后端 AI Ping 的中文 `voice_id`”
  - `CreationPage.jsx` 在模型为 `MiniMax-Speech-2.8-hd` 时，会默认拉取 `language=zh` 的官方中文音色列表，并在生成配音时继续透传所选 `voice_id`
  - 本次目标是把“前端能力说明、前端可选中文音色、后端 AI Ping 实际请求体”三者收敛为同一口径；当前仍未接通官方试听地址，故中文官方音色依旧只支持选择和提交，不支持在线试听
- [x] 创作页 — 配音音色按钮弹层等比例缩小（2026-05-28）：
  - `src/components/creation/CreationPromptBars.jsx` 的音色选择弹层根容器已增加统一 `scale(0.5)` 缩放，整体尺寸收敛为原来的 1/2，内部卡片、筛选项、说明区与自定义音色区同步等比例缩小
  - 改动仅落在弹层容器，不调整配音按钮本体、音色数据源、生成逻辑与其它弹层样式结构
- [x] 创作页 / 创作镜头配音 — MiniMax 音频结果落盘修复（2026-05-28）：
  - 问题定位为 `AI Ping + MiniMax-Speech-2.8-hd` 返回的音频结果可能是 `data:` URI，创作页与创作镜头配音路由此前只在 `http/https` 场景落盘，导致生成成功后前端拿到的音频地址不稳定，表现为“请求发出但结果不可直接播放/回显”
  - `backend/app/routers/creation.py` 已将独立配音与创作镜头配音统一切到 `persist_if_external()`，和项目 `audio-clips` 保持一致，`data:` / 远程 URL 都会先落为托管文件再写入资产与配音记录
  - `frontend/src/api/assets.js` 已补 `data:` / `blob:` 媒体地址直通，避免前端把这类本地/内联媒体误拼成 `http://localhost:8000/data:...`
  - 本次打通页面闭环为“创作页配音提交 / 创作镜头配音提交 -> AI Ping 返回音频 -> 落盘托管 -> 创作结果列表可播放可回显”；当前遗留仍主要集中在官方音色试听与私有音色能力
- [x] API 配置 / 配音链路 — `TTS-1` 语音模型下线兼容（2026-05-28）：
  - `backend/app/services/onelink_presets.py` 已移除 OneLinkAI 预置语音模型 `TTS-1`，后端不再自动同步或重新暴露该模型给前端
  - 旧数据库中已存在的 `tts-1` 模型记录会在预置同步时自动转为非启用、非默认，历史资产/配音记录仍保留原始 `model` 字段，不做破坏性清理
  - `backend/app/services/user_api_key.py` 已补兼容回退：若旧前端或本地缓存仍提交 `model=tts-1`，后端会自动回退到当前已启用的语音模型继续执行，不要求页面额外感知旧模型下线
  - 本次打通页面闭环为“API 配置页 / 创作页 / 项目配音链路不再展示 `TTS-1`，同时兼容旧库与旧请求”；主要改动层落在后端模型预置与 TTS 凭证解析，前端样式与交互结构未改动
- [x] 创作页视频 / OneLinkAI — HappyHorse 三模型接入完成（2026-05-28）：
  - `backend/app/services/video_gen.py` 已把 HappyHorse 创作页闭环固定到 OneLinkAI 公共路由：创建任务走 `/happyhorse/v1/services/aigc/video-generation/video-synthesis`，轮询固定走 `/happyhorse/v1/tasks/{task_id}`，并补齐必需请求头 `X-DashScope-Async: enable`
  - `backend/app/services/model_capabilities.py` 已将 HappyHorse 当前前端承接范围收敛为三模型：`happyhorse-1.0-t2v` 仅支持纯文生，`happyhorse-1.0-i2v` 仅支持单首帧图，`happyhorse-1.0-r2v` 支持 1-9 张参考图；同时修正了 `validate_video_request()` 的模式推断依赖顺序
  - `frontend/src/api/modelCapabilities.js`、`frontend/src/api/creation.js` 与 `src/pages/CreationPage.jsx` 已补齐最小前端承接：模型切换后会按能力自动收窄生成方式与参数，HappyHorse 文生视频不再允许误带参考素材，图生/参考生视频会按真实字段裁剪请求体
  - `frontend/src/api/creation.js` 当前会在创作页初始化时隐藏 `happyhorse-1.0-video-edit`，避免本轮未接通的视频编辑模型提前暴露；本次范围只覆盖 `t2v / i2v / r2v`
  - 本次打通页面闭环为“创作页视频模型切换 -> HappyHorse 三模型真实提交 -> 后端异步轮询 -> 创作结果回流”；当前遗留是 `happyhorse-1.0-video-edit` 与分镜页复用尚未纳入本轮
- [x] 创作页 / 资产库 — 配音落项目资产与详情弹窗增强（2026-05-28）：
  - `frontend/src/pages/CreationPage.jsx` 在独立配音生成时已透传当前 `selectedProjectId` 到 `POST /api/creation/audios/generate`，不再只做“全局创作资产”落库
  - `backend/app/routers/creation.py` 已为创作配音补齐 `project_id / session_id / shot_id` 承接；生成成功后 `audio_clips.project_id` 与 `assets.project_id` 会同步写入，`Asset.prompt / metadata_json` 也会沉淀完整文案、音色、语速、情绪、模型等详情字段
  - 继续完善后，创作页选择项目生成的配音会自然进入项目资产域；资产库不再只依赖轻列表字段，可拿到真实配音详情
  - `frontend/src/api/assets.js` 新增创作配音详情聚合适配；`src/pages/AssetsPage.jsx` 的音频详情弹窗已补齐音色、时长、语速、情绪、模型、创建时间等字段展示，交互形态保持现有视频详情弹窗风格
  - 本次打通页面闭环为“创作页配音生成 -> 音频/资产双写入库 -> 资产库音频卡片打开详情查看真实字段”；当前遗留是历史未绑定项目的旧创作配音不会自动补挂项目，如需批量回填需后续补迁移脚本
- [x] 创作页 / 官方音色 — 英文名称中文占位显示（2026-05-28）：
  - `src/api/aipingVoiceCapabilities.js` 新增 MiniMax 官方音色展示名映射，将 `Reliable Executive` 等英文名在前端翻译为中文占位显示，减少音色按钮与列表中的英文直出
  - `src/api/creation.js` 与 `src/api/subject.js` 已统一复用该映射，只改前端展示名，保留 `voiceId / language_boost` 等真实提交字段不变
  - 本次改动主要落在前端语音适配层，不调整现有样式结构，也不要求后端改官方音色返回口径
- [x] 前端部署准备 — 默认后端地址切换为云端（2026-05-28）：
  - `src/api/http.js` 的全局默认 API 基地址已从本地 `localhost:8000` 切换为 `http://api.chengxvblog.top`
  - 继续保留 `VITE_API_BASE_URL` 环境变量覆盖能力；若后续区分测试 / 正式环境，可直接用构建环境变量覆盖默认值
  - 本次改动仅落在前端 API 适配层，不调整页面样式和业务交互；当前需额外关注的是若前端部署在 HTTPS 域名下，浏览器可能拦截对 HTTP 后端的混合内容请求
- [x] 前端部署准备 — 开发 / 生产环境变量分离（2026-05-28）：
  - 新增 `.env.development`、`.env.production`、`.env.example` 三个环境文件，统一用 `VITE_API_BASE_URL` 管理后端地址，便于版本管理与多人协作
  - `src/api/http.js` 已改回“代码只保留本地 `localhost:8000` 兜底值”，开发环境与生产构建分别由 Vite 自动读取对应 env 文件，不再把生产地址硬编码在业务代码里
  - `README.md` 已补充环境变量使用说明；若后续需要单机临时覆盖，可直接使用 `.env.local` / `.env.production.local`，不会污染仓库默认配置
- [x] 前端部署文档 — 宝塔 Node 部署说明补充（2026-05-28）：
  - 新增 `.trae/documents/宝塔-Node-部署说明.md`，针对当前 `Vite + React` 前端项目整理“宝塔 Node 面板部署”步骤
  - 明确当前项目的正式部署本质是“`npm run build` 输出 `dist/` 后再托管静态资源”，不建议长期使用 `vite preview` 充当生产服务
  - 补充了生产环境变量、Node 版本要求、SPA 刷新回退、HTTPS/跨域等易踩坑说明，便于后续重复部署时直接复用
- [x] 前端部署排查 — `dist` 直开与 HTTP-only 后端风险确认（2026-05-28）：
  - 已确认 `.env.production` 生产接口地址是 `http://api.chengxvblog.top`，不是前端漏配接口地址
  - 实测 `http://api.chengxvblog.top/docs` 可访问，但 `https://api.chengxvblog.top/docs` 当前不可访问，说明后端域名暂未提供 HTTPS
  - 实测后端允许 `http://localhost:4173` 这类本地静态服务来源跨域，但对 `Origin: null` 会返回 `Disallowed CORS origin`
  - 当前结论：`dist/` 不能通过直接双击 `index.html` 做联调；若前端挂在 HTTPS 域名下，请求 `http://api.chengxvblog.top` 还会遇到混合内容拦截
- [x] 创作页 / 项目工作流 — 图片多张生成口径收敛（2026-05-29）：
  - 排查确认：创作页独立生图链路本身已支持 `count`；真正缺口集中在项目模块主体页、主体批量生成、分镜单镜头生图和分镜批量生图仍按单张口径实现
  - `backend/app/routers/subjects.py` 与 `backend/app/routers/storyboards.py` 已补齐 `count / image_count / imageCount` 承接，多图请求不再被后端强制压成 1 张
  - `frontend/src/api/subject.js`、`src/api/storyboard.js` 已补数量透传；主体编辑侧栏、分镜生图侧栏、分镜批量生图弹窗、主体批量生成弹窗已补最小必要数量入口
  - 主体页生成完成后会刷新候选图列表，分镜页会把本次多张结果沉淀到本地生成历史；当前分镜主图仍保持“第一张作为当前分镜主图”，其余图片作为候选生成结果保留
- [x] 创作页 — 视频参考图本地多选上传（2026-05-29）：
  - `src/components/creation/CreationPromptBars.jsx` 的视频栏“上传图片”已放开为一次可选择多张本地图片，不改既有按钮样式和素材池布局
  - `src/pages/CreationPage.jsx` 已将视频素材本地上传处理补为图片多张串行上传，成功后统一追加到 `videoAssetPool`，继续复用既有 `attachments / reference_image_asset_ids` 提交口径
  - 上传前会继续按当前视频模型能力校验图片数与素材总数；若超限则直接提示，若部分上传失败则给出成功/失败数量反馈
  - 本次打通页面闭环为“创作页视频栏 -> 本地上传图片 -> 多张参考图回显并参与生成”；当前遗留是分镜页同类图片上传入口尚未同步，若要统一体验可后续单独推进
- [x] 创作页 — 视频素材选择顺序优化（2026-05-29）：
  - 问题定位为 `src/pages/CreationPage.jsx` 的 `appendVideoAssets()` 仅把新选素材追加到 `videoAssetPool` 尾部，导致素材 chip 展示顺序与用户认知不一致，提交生成时的 `attachments` 顺序也会一起受影响
  - 现已把视频素材池合并逻辑调整为“本次新选素材整体前置、同批次顺序保持稳定、重复选择的已有素材提升到前面”，同时保留既有 `assignedRole` 绑定信息，不改原有样式结构
  - 本次打通页面闭环为“创作页视频统一素材入口/本地上传 -> 素材池顺序回显 -> 视频生成请求顺序一致”；当前范围仅覆盖创作页视频素材池，分镜页若后续有同类诉求再单独收敛
- [x] 首页 / 登录弹窗 — 未勾选协议时补充抖动提醒与轻提示（2026-05-29）：
  - `src/components/LoginModal.jsx` 的手机号登录在点击“登录”但未勾选协议时，除了原有底部错误文案外，新增协议区局部抖动反馈
  - 同时复用 `FloatingToast` 轻提示样式，在顶部弹出“请先勾选《用户协议》与《隐私政策》”的小提示，体验对齐 API 配置页的连接成功反馈
  - 微信扫码入口也补了同样的协议前置校验，避免扫码登录链路绕过勾选提醒
  - 本次改动只补登录弹窗最小必要交互承接，未调整原有布局、协议文案和按钮样式结构
- [x] 工程基础设施 — CI/CD 自动化首版（2026-06-01）：
  - 新增 `.github/workflows/ci.yml`，在 `pull_request` 与 `main` 推送时自动执行前端 `npm run lint`、`npm run build`，并对后端执行依赖安装、`compileall` 与 FastAPI 应用级 smoke check
  - 新增 `.github/workflows/deploy-frontend-vercel.yml`，约定前端 PR 走 Vercel Preview，`main` 与手动触发走 Vercel 生产部署
  - 新增 `.github/workflows/deploy-backend.yml`，采用 `workflow_dispatch + SSH` 的受控发布方式，统一后端拉代码、安装依赖、执行 `alembic upgrade head` 与重启命令
  - 新增 `docs/CI-CD-自动化方案.md`，沉淀当前设计思路、Secrets 配置项、推荐发布策略与后续增强方向
  - 本次打通页面/模块闭环为“仓库级自动化构建、校验、部署流程”，主要改动层落在 GitHub Actions 与工程文档；当前遗留是后端尚无完整 `pytest` 测试与容器化部署，下一步更适合继续补后端测试与 staging 环境
- [x] 创作页 — 异常/未落库结果卡片删除兜底（2026-06-01）：
  - `src/pages/CreationPage.jsx` 的单卡删除与批量删除现会优先解析真实后端资源 ID；图片/视频异常卡片若未拿到可删的资产 UUID，不再硬调删除接口
  - 对应“模型未成功返回、卡片仍展示但删除失败”的场景，前端会直接把该异常卡片从当前列表移除；若后端已不存在该资源，也会按本地移除兜底并刷新列表
  - 本次改动只补创作结果区删除逻辑，不调整原有卡片样式、布局和按钮结构
- [x] 创作模块 / 项目模块 — 图片多张生成实际只返回 1 张修复（2026-06-01）：
  - 排查确认：前端创作页、项目主体页、分镜页与项目工作台的 `count` / `image_count` 参数链路本身都已透传到后端路由，真正缺口落在公共后端图片生成服务 `backend/app/services/image_gen.py`
  - 问题根因：`doubao-*` 图片模型调用 OneLinkAI 图片生成接口时，payload 漏传上游数量字段 `n`，导致页面即使选择 2-4 张，上游仍按默认 1 张执行
  - 已修复：统一在图片生成服务内按 `request_count` 归一化数量，并补齐 `doubao` 文生图 / 参考图生图分支的 `n` 透传；创作模块、主体、分镜、项目工作台共用该服务后同步生效
  - 本次打通闭环为“前端选择多张生成 -> 后端真实向上游请求多张 -> 页面/任务结果回流多张图片”；当前遗留是若某些特定图片模型能力表本身声明 `max_output_images=1`，页面仍会继续按模型能力限制为单张，这属于模型真实能力而非本次 bug
- [x] 创作页（生图/生视频）
- [ ] 资产库

---

## 七、开发规范

### 7.0 核心开发原则

1. **设计稿优先**：有设计稿代码时，完全按设计稿代码复刻，不自行发挥布局和间距。
2. **Token 关联**：设计稿代码中的颜色、间距，凡是能在 `index.css` 中找到对应 token 的，必须替换为 token 类名；找不到对应 token 的，保留原始值。
3. **间距文档**：每开发一个页面/区块，将实际使用的间距数据补充到 `design-system/spacing.md`，随写随更新。
4. **设计规范靠后**：`design-system/` 下的组件规范是参考，设计稿代码与规范冲突时，以设计稿为准。
5. **frontend-design 插件介入时机**：仅当没有设计稿代码示例、且需求以自然语言描述时，启用 `frontend-design` 插件辅助生成页面。插件与设计 skill 文件协作，优先级从高到低依次为：**Token（颜色/圆角/字号）> 组件文档规范 > frontend-design 插件风格 > 间距**。需求不清晰时，必须先向 Suzy 确认再动手。

**Token 替换规则（颜色）：**

```jsx
// 设计稿原始值 → token 类名
bg-[#00000033]   → bg-black-20        // Black Alpha 20%
bg-[#FFFFFF1A]   → bg-white-10        // White Alpha 10%
bg-[#161616]     → bg-neutral-200     // Neutral 200
bg-[#111111]     → bg-neutral-400     // Neutral 400（页面底色）
bg-[#090909]     → bg-neutral-500     // Neutral 500（工具栏）
text-white       → 保留（white-100 无对应语义 token）
```

**Token 替换规则（间距）：**

间距 token 在 `@theme` 中定义为 `--spacing-*`，Tailwind v4 中直接用数字类名（如 `p-4` = 16px）。设计稿导出的 Tailwind 类名本身已是正确值，无需替换，直接使用即可。

### 7.1 CSS / 样式规范

**颜色必须使用 Token 类名，禁止硬编码色值（无对应 token 时除外）。**

```jsx
// ✅ 正确
<div className="bg-neutral-400 text-text-primary rounded-medium">
<div className="bg-black-20">   {/* 有 token 时用 token */}

// ❌ 错误
<div className="bg-[#111111]">  {/* 有对应 token 时不允许硬编码 */}
<div style={{ background: '#131313' }}>
```

Token 定义在 `src/index.css` 的 `@theme {}` 中，Tailwind v4 自动将其转换为可用类名：
- 颜色：`bg-surface-card`、`text-text-primary`、`border-stroke-normal`、`bg-black-20`、`bg-white-10`
- 间距：直接用 Tailwind 数字类（`p-4`=16px、`gap-2`=8px）
- 圆角：`rounded-medium`
- 字号：`text-font-size-14`

开发前必读 `design-system/tokens.md`，了解所有可用类名。
间距参考 `design-system/spacing.md`。

### 7.2 字体规范

```css
font-family: 'AlibabaPuHuiTi 2_55 Regular', 'Alibaba PuHuiTi 2.0', system-ui, sans-serif;
```

### 7.3 组件规范

- 通用组件放 `src/components/`，按功能命名（如 `Button.jsx`、`InputField.jsx`）
- 页面文件放 `src/pages/`，按模块命名（如 `Home.jsx`、`ProjectList.jsx`）
- 布局框架放 `src/layouts/`（如侧边栏、顶栏）
- 组件文件名使用大驼峰：`ProjectCard.jsx`
- 每个组件只做一件事，复杂组件拆分为子组件

### 7.4 命名规范

| 类型 | 规范 | 示例 |
|------|------|------|
| 组件文件 | 大驼峰 | `ProjectCard.jsx` |
| 页面文件 | 大驼峰 | `ProjectList.jsx` |
| 普通函数/变量 | 小驼峰 | `handleSubmit` |
| CSS 类名 | 使用 Token，不自定义 | `bg-surface-card` |

---

## 八、Git 协作流程

### 分支结构

```
main              ← 稳定版本，只接受合并，不直接提交
  └── feat/home           ← 首页开发
  └── feat/project        ← 项目模块开发
  └── feat/creation       ← 创作模块开发
  └── feat/assets         ← 资产库开发
  └── feat/api-xxx        ← 后端接口联调（后端同学）
```

### 日常开发流程

```bash
# 1. 从 main 新建功能分支
git checkout main
git pull origin main
git checkout -b feat/home

# 2. 开发、提交
git add src/pages/Home.jsx src/components/xxx.jsx
git commit -m "feat: 完成首页布局和导航入口"

# 3. 推送分支
git push origin feat/home

# 4. 在 GitHub 上发起 Pull Request，合并进 main
```

### Commit 信息规范

```
feat: 新增功能
fix: 修复问题
style: 样式调整（不影响逻辑）
refactor: 代码重构
docs: 文档更新
```

### 什么时候发 PR？

以下情况适合发 PR 合并进 main：

- 一个完整页面开发完成（布局、交互、样式都到位）
- 一组相关组件开发完成（如完成了所有表单相关组件）
- 联调前：将前端分支合并进 main，后端同学基于 main 拉取最新代码
- 联调后：接口对接完成、功能验证通过

**不建议**把半成品合并进 main，分支上可以随时提交，但 PR 要等功能完整。

---

## 九、后端对接说明

- 前端页面开发完成后，与后端同学对接接口
- 对接时机：后端接口就绪后，双方在各自分支开发完成，发 PR 合并后联调
- 接口文档：待后端同学提供（补充链接）
- 对接时间节点：待定

### 前端 API 占位说明

前端已完成 API 接入审查（2026-05-18），所有缺失接口均已用 mock 函数占位，参数传递逻辑已补全。
后端接口就绪后，搜索以下关键词即可快速定位所有占位点：

```
[mock]                  — console.log 占位的 mock 函数
TODO: 替换为真实接口    — 需要替换为真实 fetch 调用的位置
```

详细清单见 `API_AUDIT.md`，按 P0 → P1 → P2 → P3 优先级排列。

---

## 十、快速上手（新成员）

1. 克隆仓库，`npm install`，`npm run dev`
2. 读 `design-system/tokens.md`，了解所有可用的样式类名
3. 读 `design-system/components/` 下对应组件文档，了解组件写法规范
4. 从 main 新建功能分支，开始开发
5. 有疑问看本文档，或查看已有页面 `src/pages/` 作为参考
