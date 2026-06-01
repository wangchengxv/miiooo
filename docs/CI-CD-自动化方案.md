# miioo CI/CD 自动化方案

## 1. 目标

当前仓库是一个前后端分离项目：

- 前端：`frontend`，React 19 + Vite
- 后端：`backend`，FastAPI + SQLAlchemy + Alembic

本轮先落地一套“可执行、低风险、可迭代”的 CI/CD 基础设施，优先解决三件事：

1. 每次提交后，自动检查前端是否还能正常 lint 和 build。
2. 每次提交后，自动检查后端依赖是否可安装、应用是否还能被正常加载。
3. 在不强绑服务器方案的前提下，先把前端自动部署、后端受控部署搭起来。

## 2. 设计思路

### 2.1 CI 先做强校验

仓库现阶段前端已经有明确脚本：

- `npm run lint`
- `npm run build`

后端暂时没有完整测试套件，因此 CI 先采用“应用级 smoke check”：

- 安装 `backend/requirements.txt`
- 执行 `python -m compileall app`
- 导入 `app.main` 并校验关键路由存在

这样做的目标不是代替自动化测试，而是先把最容易挡住合并的问题拦在 PR 阶段：

- 依赖安装失败
- Python 语法错误
- FastAPI 应用加载失败
- 路由模块 import 时报错
- 前端 lint / build 失效

### 2.2 CD 分成前后端两层

#### 前端

前端是最适合先自动部署的部分，因为：

- 本身是 Vite 静态构建产物
- 仓库已有环境变量约定
- 自动部署到 Vercel 的门槛最低

所以前端采用：

- PR 自动预览部署
- `main` 自动生产部署
- 支持 `workflow_dispatch` 手动重发

#### 后端

后端当前没有统一的 Docker / PaaS 部署口径，也有数据库迁移、环境变量、进程托管等依赖。

因此后端不直接做“无脑自动上线”，而是先采用更稳妥的方式：

- 通过 `workflow_dispatch` 手动触发
- GitHub Actions SSH 到服务器
- 拉代码、装依赖、执行 `alembic upgrade head`
- 最后执行你自定义的重启命令

这种方式的优点是：

- 先把部署流程标准化
- 不强行假设你已经有 Docker / K8s / 云函数
- 能保留生产发布的人为确认环节

## 3. 已新增工作流

### 3.1 `ci.yml`

位置：`.github/workflows/ci.yml`

触发：

- `pull_request`
- `push` 到 `main`

行为：

- 前端：`npm ci` -> `npm run lint` -> `npm run build`
- 后端：`pip install -r requirements.txt` -> `compileall` -> FastAPI app smoke check

### 3.2 `deploy-frontend-vercel.yml`

位置：`.github/workflows/deploy-frontend-vercel.yml`

触发：

- `pull_request`：预览部署
- `push` 到 `main`：生产部署
- `workflow_dispatch`：手动触发生产部署

行为：

- 使用 Vercel CLI 拉取项目配置
- 构建预编译产物
- 部署 preview 或 production

### 3.3 `deploy-backend.yml`

位置：`.github/workflows/deploy-backend.yml`

触发：

- `workflow_dispatch`

行为：

- SSH 登录服务器
- 切换到目标目录
- `git fetch` / `git checkout` / `git pull`
- 创建或复用 `.venv`
- 安装 Python 依赖
- 执行 Alembic 迁移
- 调用自定义重启命令

## 4. 需要配置的 Secrets

### 4.1 前端 Vercel

在 GitHub 仓库 `Settings -> Secrets and variables -> Actions` 中配置：

- `VERCEL_TOKEN`
- `VERCEL_ORG_ID`
- `VERCEL_PROJECT_ID`

Vercel 项目里还需要单独配置前端运行时环境变量，例如：

- `VITE_API_BASE_URL`

### 4.2 后端服务器

在 GitHub Actions Secrets 中配置：

- `BACKEND_HOST`
- `BACKEND_USER`
- `BACKEND_SSH_KEY`
- `BACKEND_DEPLOY_PATH`
- `BACKEND_RESTART_COMMAND`

推荐把 `BACKEND_RESTART_COMMAND` 配成你线上真实的重启方式，例如：

```bash
sudo systemctl restart miioo-backend
```

如果你线上不是 systemd，而是 supervisor / pm2 / 自己的脚本，也可以直接填对应命令。

## 5. 推荐发布策略

建议把发布链路拆成三层：

1. 开发分支提交
   - 只跑 CI，不部署
2. PR 合并前
   - 必须通过 CI
   - 前端可看 Vercel Preview
3. 合并到 `main`
   - 前端自动部署到生产
   - 后端按需手动触发 `Deploy Backend`

这样既有自动化效率，也能避免后端在数据库、短信、第三方模型等依赖尚未完全标准化前被误发布。

## 6. 下一步增强建议

当前这套只是首版基础设施，后续建议继续补齐：

1. 后端自动化测试
   - 增加 `pytest`
   - 拆出无数据库依赖的 service/unit tests
2. 前端自动化测试
   - 补 `vitest` 或关键页面 smoke tests
3. 后端容器化
   - 增加 `Dockerfile`
   - 把部署流程从 SSH 脚本升级为镜像发布
4. 环境分层
   - 增加 `staging` 环境
   - 让前端 preview 对应测试后端
5. 发布审计
   - 在 workflow 中输出 release notes
   - 接入飞书/企业微信通知

## 7. 结论

这次不是一步到位追求“最重的企业级平台”，而是先根据 `miioo` 当前项目形态，搭一套最小但真实可用的 CI/CD：

- CI：前端强校验 + 后端 smoke check
- CD：前端自动部署 + 后端手动受控部署

这样可以先把“提交即校验、主干可发布、上线有标准流程”三件核心事情落下来，后面再逐步增强测试、容器化和环境治理。
