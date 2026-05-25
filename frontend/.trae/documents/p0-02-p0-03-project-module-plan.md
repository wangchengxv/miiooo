# P0-02 + P0-03 项目模块联调计划

## Summary

本次计划范围锁定为 `P0-02 项目列表` 与 `P0-03 新建项目`，目标是在不破坏现有页面视觉与交互的前提下，打通首页项目列表读取、项目卡片展示、点击进入项目，以及新建项目时的字段映射与封面上传。

本次实现遵循既定治理原则：

- 页面层不直接处理后端字段和上传细节
- `frontend/src/api/project.js` 作为唯一项目适配层
- 继续复用现有 `frontend/src/api/http.js`
- 只做最小必要的页面承接，不扩散到无关模块

## Current State Analysis

### 已确认的真实代码现状

- 前端首页在 [Home.jsx](file:///Users/xingyi/Desktop/打通前后端/miioo/frontend/src/pages/Home.jsx#L880-L1243) 中维护 `projects`、`activeProject`、`newProjectOpen`
- 首页已在 `useEffect` 中调用 `apiGetProjects().then(setProjects)`，但当前 [project.js](file:///Users/xingyi/Desktop/打通前后端/miioo/frontend/src/api/project.js#L1-L17) 仍全部是 mock
- 项目列表页 [ProjectList.jsx](file:///Users/xingyi/Desktop/打通前后端/miioo/frontend/src/pages/ProjectList.jsx#L635-L751) 已具备：
  - 搜索
  - 项目卡片渲染
  - 点击打开项目
  - 重命名 / 删除弹窗 UI
- 但 `Home.jsx` 当前只给 `ProjectList` 透传了：
  - `projects`
  - `onNewProject`
  - `onOpenProject`
- `Home.jsx` 还没有把 `onRenameProject`、`onDeleteProject` 接入到页面行为
- 新建项目弹窗 [NewProjectModal.jsx](file:///Users/xingyi/Desktop/打通前后端/miioo/frontend/src/components/NewProjectModal.jsx#L230-L520) 当前提交前端口径：
  - `name`
  - `desc`
  - `ratio`
  - `style`
  - `customStyleDesc`
  - `coverFile`
- 当前新建成功后，`Home.jsx` 只是把 mock 返回的 `id` 和本地字段手工拼成：
  - `{ id, name, desc, ratio, style, customStyleDesc, date: '刚刚' }`
- 后端项目接口已真实存在于 [projects.py](file:///Users/xingyi/Desktop/打通前后端/miioo/backend/app/routers/projects.py#L97-L230)：
  - `GET /api/projects`
  - `POST /api/projects`
  - `PATCH /api/projects/{project_id}`
  - `DELETE /api/projects/{project_id}`
- 后端项目 schema 已明确于 [project.py](file:///Users/xingyi/Desktop/打通前后端/miioo/backend/app/schemas/project.py#L4-L40)：
  - 请求字段：`name / description / aspect_ratio / visual_style / project_type / cover_url`
  - 响应字段：`id / name / description / cover_url / aspect_ratio / visual_style / project_type / language / notes / status / created_at / updated_at`
- 后端图片上传接口已真实存在于 [images.py](file:///Users/xingyi/Desktop/打通前后端/miioo/backend/app/routers/images.py#L16-L40)：
  - `POST /api/images/upload`
  - 返回 `{ url }`
  - 需要鉴权

### 当前核心差异

- 前端字段口径与后端字段口径不一致：
  - `desc -> description`
  - `ratio -> aspect_ratio`
  - `style -> visual_style`
  - `coverFile -> 先上传 -> cover_url`
- 项目卡片当前使用前端视图模型，后端响应必须先归一化才能直接渲染
- `ProjectList` UI 已具备重命名/删除入口，但 `Home.jsx` 还未把行为接通
- 新建项目当前依赖本地“刚刚”时间和本地字段拼装，刷新后无法验证与后端一致性

## Proposed Changes

### 1. `src/api/project.js`

#### 变更内容

- 将当前 mock API 改为真实接口适配层
- 新增项目视图模型归一化方法
- 接通：
  - `apiGetProjects()`
  - `apiCreateProject(data)`
  - `apiUpdateProject(projectId, data)`
  - `apiDeleteProject(projectId)`

#### 具体设计

- 新增 `normalizeProject(project)`，将后端 `ProjectResponse` 归一成前端卡片/工作流可直接消费的结构
- 统一返回前端项目对象，至少包含：
  - `id`
  - `name`
  - `desc`
  - `description`
  - `ratio`
  - `aspectRatio`
  - `style`
  - `visualStyle`
  - `cover`
  - `coverUrl`
  - `projectType`
  - `status`
  - `date`
  - `createdAt`
  - `updatedAt`
- `date` 作为项目卡片展示字段，优先根据 `updated_at` 归一成“刚刚 / X分钟前 / X小时前 / 日期”
- `apiGetProjects()`：
  - 调用 `GET /api/projects`
  - 返回归一化后的项目数组
- `apiCreateProject(data)`：
  - 若存在 `coverFile`，先调用 `POST /api/images/upload`
  - 将前端提交口径翻译为后端请求体：
    - `name`
    - `description`
    - `aspect_ratio`
    - `visual_style`
    - `project_type: 'video'`
    - `cover_url`
  - `visual_style` 规则：
    - 普通风格直接用 `style`
    - 若 `style === 'custom'` 且 `customStyleDesc` 非空，则优先使用 `customStyleDesc`
  - 返回归一化后的项目对象
- `apiUpdateProject(projectId, data)`：
  - 支持项目名重命名
  - 后续兼容基础字段更新
- `apiDeleteProject(projectId)`：
  - 调用 `DELETE /api/projects/{project_id}`

#### 变更原因

- 把所有字段映射、上传编排、响应归一化集中在适配层
- 避免 `Home.jsx` 和 `ProjectList.jsx` 直接感知后端字段

### 2. `src/pages/Home.jsx`

#### 变更内容

- 完整接通项目列表读取、新建项目、打开项目、重命名、删除

#### 具体设计

- 首屏项目读取保持在 `useEffect` 中，但增加错误兜底
- 新建项目成功后：
  - 直接使用 `apiCreateProject()` 返回的归一化项目对象
  - 追加到 `projects`
  - 切换到 `activeKey = 'project'`
  - 直接打开新项目：`setActiveProject(project)`，形成“创建后进入项目”的闭环
- 项目卡片打开：
  - 保持 `setActiveProject(project)` 现有逻辑
- 补上 `ProjectList` 的两个透传行为：
  - `onRenameProject`
  - `onDeleteProject`
- `onRenameProject(id, newName)`：
  - 调用 `apiUpdateProject(id, { name: newName })`
  - 成功后同步更新 `projects`
  - 如果当前打开的就是该项目，同步更新 `activeProject`
- `onDeleteProject(id)`：
  - 调用 `apiDeleteProject(id)`
  - 成功后从 `projects` 中移除
  - 若当前打开项目就是被删项目，则清空 `activeProject`
- 对 `apiGetProjects()`、`apiCreateProject()`、`apiUpdateProject()`、`apiDeleteProject()` 增加最小 `catch`
  - 暂时保持 `console.error` + UI 状态不崩
  - 不额外引入 toast 系统，避免本轮扩面

#### 变更原因

- `P0-02` 和 `P0-03` 的实际承接点都在 `Home.jsx`
- 若只接适配层不补状态流，页面仍无法形成真正闭环

### 3. `src/pages/ProjectList.jsx`

#### 变更内容

- 以最小改动方式增强列表态承接

#### 具体设计

- 保持现有视觉样式不变
- 若 `projects` 为空，仅显示“新建项目”卡片，作为空态承接
- 不改搜索与卡片 UI
- 不新增新的状态组件
- 如需要最小优化，可在无结果搜索时保留空列表展示，但不做额外交互改版

#### 变更原因

- 当前该页面已经具备足够的 P0 承接能力
- 本轮目标是数据打通，不是视觉重构

### 4. `src/components/NewProjectModal.jsx`

#### 变更内容

- 保持现有 UI，不改表单结构
- 如实现过程中需要，补最小提交态防重入

#### 具体设计

- 若当前代码改动较小，可先不加 loading 状态
- 若 `Home.jsx` 侧异步期间存在重复点击风险，则在弹窗内补 `submitting` 本地状态
- 不改变字段采集方式，不新增产品字段

#### 变更原因

- 该组件的字段结构已经符合 `P0-03` 所需输入
- 问题主要不在采集，而在适配与提交

### 5. 文档回写

#### 变更内容

- 完成实现后需要同步回写：
  - `HARNESS_P0_BACKLOG.md`
  - `HARNESS_PAGE_API_MAPPING.md`

#### 具体设计

- 将 `P0-02` 和 `P0-03` 状态从“待开始”更新为“已实现，待联调”或等价状态
- 在映射表里把：
  - 项目列表
  - 新建项目
  的“当前判断”更新为已接入前端代码

## Assumptions & Decisions

### 已锁定决策

- 本轮只规划 `P0-02 + P0-03`
- 不扩到 `P0-04`
- 不顺带处理 API 配置、资产页、剧本页
- 不在页面层散落上传和字段转换逻辑
- 统一在 `src/api/project.js` 做请求映射与响应归一化

### 明确假设

- 当前开发环境下，前端继续通过 `src/api/http.js` 默认访问 `http://localhost:8000`
- `POST /api/images/upload` 在真实联调时需要用户已登录，依赖 `P0-01` 已写入的 token 逻辑
- `visual_style` 在后端 schema 中是字符串，因此本轮允许把自定义风格描述直接映射到该字段
- 项目卡片继续使用前端 `project.cover` 和 `project.date` 视图字段，由适配层负责生成

### 暂不处理

- 项目 `overview`
- 项目专属 `settings`
- 项目删除后的全局确认文案优化
- toast/notification 级别的成功失败反馈
- 项目列表服务端搜索

## Verification Steps

### 代码级验证

- 检查以下文件无诊断错误：
  - `src/api/project.js`
  - `src/pages/Home.jsx`
  - 如有改动则包括 `src/components/NewProjectModal.jsx`
  - 如有改动则包括 `src/pages/ProjectList.jsx`

### 功能验收

1. 登录成功后进入首页，切到“项目”
2. 项目列表能够读取真实项目并展示卡片
3. 点击项目卡片可以进入项目工作流
4. 新建项目时：
   - 仅填名称也能创建
   - 填写描述、比例、风格可以正确落库
   - 上传封面后创建成功，项目卡片显示真实封面
5. 创建成功后：
   - 项目会出现在列表中
   - 会自动进入该项目
   - 刷新后仍能从真实接口读回
6. 重命名项目后：
   - 列表卡片名称更新
   - 若当前正在查看该项目，顶部项目名同步更新
7. 删除项目后：
   - 项目从列表消失
   - 若删除的是当前打开项目，页面回到项目列表态

### 联调观察点

- `GET /api/projects` 是否带上 `Authorization`
- `POST /api/images/upload` 是否成功返回 `{ url }`
- `POST /api/projects` 的请求体字段是否是：
  - `description`
  - `aspect_ratio`
  - `visual_style`
  - `project_type`
  - `cover_url`
- 项目响应是否被正确归一成页面当前使用字段
