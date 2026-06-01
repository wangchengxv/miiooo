# miioo 前端宝塔 Node 部署说明

## 1. 项目类型先说明

`miioo/frontend` 是一个典型的 `Vite + React` 前端项目，不是 SSR 项目，也不是传统 Koa/Express 后端服务。

这意味着生产部署的核心流程是：

1. 安装依赖
2. 执行 `npm run build`
3. 将构建产物 `dist/` 提供给浏览器访问

项目脚本见 `package.json`：

- `npm run build` -> `vite build`
- `npm run preview` -> `vite preview`

其中 `vite preview` 更适合预览，不建议作为长期正式生产服务。

## 2. 这个项目在宝塔里怎么理解

如果你一定要走宝塔的 Node 项目部署，也建议理解成：

- Node 只负责“启动一个静态文件服务”
- 真正上线给用户访问的是 `dist/`

所以它和“部署一个 Node API 服务”不是一回事。

## 3. 部署前准备

建议宝塔服务器先准备：

- Node.js `20.19+` 或 `22.12+`
- npm
- Git
- 已解析好的前端域名
- 已可访问的后端域名

说明：

- 当前仓库使用的是 `Vite 8`
- `Vite 8` 对 Node 版本要求较高，低版本容易在安装或构建时直接报错

## 4. 生产环境变量

当前仓库已经区分了开发 / 生产环境：

- `.env.development`
- `.env.production`
- `.env.example`

当前 `.env.production` 默认内容为：

```bash
VITE_API_BASE_URL=http://api.chengxvblog.top
```

如果你的正式后端不是这个地址，部署前一定要改成你自己的正式后端域名，例如：

```bash
VITE_API_BASE_URL=https://api.yourdomain.com
```

注意：

- 这个项目当前要求 `VITE_API_BASE_URL` 为明确的完整地址
- 不能留空指望走相对路径
- 因为 `src/api/http.js` 里空值会回退到 `http://localhost:8000`

## 5. 推荐的宝塔 Node 部署方式

### 方案 A：源码放服务器，服务器内构建，再用 Node 托管 `dist`

这是最贴近“宝塔 Node 部署”的方式。

### 第一步：上传或拉取代码

把前端项目放到类似目录：

```bash
/www/wwwroot/miioo-frontend
```

### 第二步：安装依赖

在项目目录执行：

```bash
npm install
```

### 第三步：配置生产环境变量

修改：

```bash
.env.production
```

或者新建：

```bash
.env.production.local
```

推荐用 `.env.production.local` 覆盖，这样不污染仓库默认值。

### 第四步：构建生产包

```bash
npm run build
```

构建成功后会生成：

```bash
dist/
```

### 第五步：增加一个最小 Node 静态服务

因为这是纯前端项目，建议在项目里加一个极简 `server.js`，专门托管 `dist`。

示例：

```js
import http from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const distDir = path.join(__dirname, 'dist')
const port = process.env.PORT || 3000

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.json': 'application/json; charset=utf-8',
}

const server = http.createServer(async (req, res) => {
  try {
    const urlPath = new URL(req.url, `http://${req.headers.host}`).pathname
    let filePath = path.join(distDir, urlPath === '/' ? 'index.html' : urlPath)

    try {
      const info = await stat(filePath)
      if (info.isDirectory()) {
        filePath = path.join(filePath, 'index.html')
      }
    } catch {
      filePath = path.join(distDir, 'index.html')
    }

    const ext = path.extname(filePath)
    const content = await readFile(filePath)
    res.writeHead(200, {
      'Content-Type': mimeTypes[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
    })
    res.end(content)
  } catch {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('Server Error')
  }
})

server.listen(port, '0.0.0.0', () => {
  console.log(`miioo frontend server running at http://0.0.0.0:${port}`)
})
```

### 第六步：宝塔 Node 项目配置

在宝塔 Node 项目管理里，大致这样填：

- 项目目录：`/www/wwwroot/miioo-frontend`
- 启动文件：`server.js`
- 运行端口：`3000`
- Node 版本：`20.19+` 或更高

如果宝塔面板支持“安装依赖后启动”，则按这个顺序执行：

1. `npm install`
2. `npm run build`
3. 启动 Node 项目

### 第七步：域名反代

再用宝塔网站或 Nginx 反向代理，把你的域名转发到：

```bash
http://127.0.0.1:3000
```

这样外部用户访问的就是正式域名，而不是端口号。

## 6. 更推荐但更简单的方式

严格来说，这个项目更适合：

1. 宝塔网站站点
2. Nginx 直接托管 `dist/`

也就是不走 Node 常驻服务，而是直接把 `dist` 当静态站点发布。

原因：

- 更省资源
- 更稳定
- 更符合 Vite 前端项目特性
- 不需要额外维护 Node 常驻进程

如果你只是想把前端上线，静态站点方案通常比“宝塔 Node 项目”更合适。

## 7. 部署时最容易踩的坑

### 1）后端地址没改

如果你忘了改 `.env.production`，前端会继续请求：

```bash
http://api.chengxvblog.top
```

这通常会直接导致线上接口打错地址。

### 2）前端是 HTTPS，后端却还是 HTTP

如果前端正式域名是 `https://`，但 `VITE_API_BASE_URL` 还是 `http://...`，浏览器可能拦截混合内容请求。

正式环境建议前后端都上 HTTPS。

针对当前项目，还要特别注意：

- 实测 `http://api.chengxvblog.top/docs` 可访问
- 实测 `https://api.chengxvblog.top/docs` 当前不可访问，说明后端域名暂未提供 `443/HTTPS`
- 所以前端如果挂在 `https://` 域名下，而接口仍指向 `http://api.chengxvblog.top`，浏览器大概率会直接拦截请求，还没到业务接口阶段

### 3）跨域没放开

当前前端请求里带了：

- `Authorization: Bearer ...`
- `credentials: 'include'`

如果前后端不是同域，后端必须正确配置：

- 允许前端域名跨域
- 允许携带凭证
- Cookie 策略正确

否则登录态、刷新 token、用户信息读取都可能出问题。

补充一个当前已经确认的现象：

- 后端对本地静态服务来源（如 `http://localhost:4173`）已允许跨域
- 但如果你是直接双击打开 `dist/index.html`，浏览器来源会变成 `Origin: null`
- 当前后端对 `Origin: null` 预检会返回 `Disallowed CORS origin`

这意味着：

- `dist/` 不能靠“直接打开本地 html 文件”来验证联调
- 必须通过真正的 HTTP 静态服务访问，例如本地起一个静态服务，或放到 Nginx / 宝塔站点里访问

### 4）刷新页面 404

这是 SPA 常见问题。

如果你不是用上面这种“找不到文件就回退 `index.html`”的 Node 静态服务，而是直接用普通静态服务器，刷新子路由可能 404。

所以要保证：

- 任意前端路由都回退到 `dist/index.html`

## 8. 一套最实用的上线顺序

建议你实际操作时按这套来：

1. 宝塔安装 Node `20.19+`
2. 上传 `miioo/frontend` 代码
3. 配置 `.env.production.local`
4. 执行 `npm install`
5. 执行 `npm run build`
6. 用 Node 项目启动 `server.js`
7. 用宝塔网站反代到 Node 端口
8. 你自己再做真实联调验收

## 9. 我对这个项目的实际建议

对于 `miioo/frontend`，我更建议你这样选：

- 如果你只是要把前端站点上线：优先用“静态站点 / Nginx 托管 dist”
- 如果你明确要走宝塔 Node 面板：就采用“先 build，再用 `server.js` 托管 dist”的模式

不建议直接把 `npm run dev` 或 `npm run preview` 当正式生产方案长期跑。
