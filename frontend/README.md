# miioo

AIGC 影视化工作流产品，面向影视创作者，通过 AI 辅助完成从剧本创作到成片剪辑的全流程工作。

## 快速上手

```bash
git clone https://github.com/wangchengxv/miioo.git
cd miioo
npm install
npm run dev   # http://localhost:5173
```

## 环境变量

项目已内置按 Vite 模式区分的环境变量文件：

- `.env.development`：本地开发，默认指向 `http://localhost:8000`
- `.env.production`：生产构建，默认指向 `http://api.chengxvblog.top`
- `.env.example`：环境变量示例，可作为新增环境时的复制模板

如果需要临时覆盖本机配置，可自行新建 `.env.local` 或 `.env.production.local`，仓库当前会忽略这类 `*.local` 文件。

## 文档

- [PROJECT.md](./PROJECT.md) — 项目背景、技术栈、开发规范、Git 流程、完整进度
- [design-system/tokens.md](./design-system/tokens.md) — Design Token 完整说明（开发前必读）
- [design-system/components/](./design-system/components/) — 各组件文档

## 技术栈

React 19 · Tailwind CSS v4 · Vite · 仅深色主题
