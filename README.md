# 行迹 TRAVELVERSE

手机端和 PC 端统一以 [九屏设计图](design/gptimage-119014.png) 为唯一视觉基准。手机端使用底部导航，PC 端按宽屏调整为侧栏导航与分栏内容。页面摄影素材与插画坐标放在 `apps/mobile/assets/travelverse/`，网页与桌面端共用 `apps/desktop/src/App.tsx`。

第一阶段采用 Expo/React Native、TypeScript、Go 模块化单体、PostgreSQL/PostGIS、Redis 和 OpenTelemetry。

地图与地点数据由 Geoapify 提供。

- 在线底图使用 [Geoapify Map Tiles](https://apidocs.geoapify.com/docs/maps/map-tiles/) 的 `osm-bright` 样式。Web 与桌面浏览器版用 Leaflet 渲染，手机端用 MapLibre，需要 Expo 开发构建。
- 地名与地址检索调用 [Geoapify Forward Geocoding](https://apidocs.geoapify.com/docs/geocoding/forward-geocoding/) 的 `https://api.geoapify.com/v1/geocode/search`，附近地点使用 Geoapify Places API。Go API 负责向供应商发起请求，客户端无需保存密钥。

InstaBox Linux 持久化部署步骤见 [`docs/phase1/instabox-persistence.md`](docs/phase1/instabox-persistence.md)。该部署使用 `/data/workspace/travelverse-data/` bind mount，PostgreSQL 与 Redis 端口仅绑定 `127.0.0.1`。

Linux 测试回报与本地安全整改记录见 [`docs/phase1/linux-validation.md`](docs/phase1/linux-validation.md)。

## 当前状态

目的地与景点目录、访客行程、路线编辑、分类费用和景点收藏已接通 API。目录搜索同时匹配城市和景点名称。Web 与桌面浏览器版支持本机行程、目的地收藏与本机社区。后台当前用于浏览目录及数据来源。

服务端的行程、费用和景点收藏以访客 Cookie 隔离。清除 Cookie 后无法找回该访客的数据。账户、跨设备同步和在线社区仍待实现。验收范围见[回归记录](docs/phase1/smoke-tests.md)。

## 工作区

- `apps/mobile`，iOS 与 Android 的 Expo 客户端
- `apps/web`、`apps/desktop`，旅客 Web 和桌面浏览器入口
- `apps/admin`，运营后台 React/Vite 应用
- `services/api`，Go API，支持内存仓储和 PostgreSQL/PostGIS
- `packages/contracts`，跨端共享 TypeScript 契约
- `docs/phase1`，第一阶段契约、样本、状态和测试资料

## 本地启动

在项目根目录运行 `pnpm install --frozen-lockfile` 安装依赖。使用内存样本启动后端时无需设置环境变量。

```powershell
pnpm dev:api
```

桌面端和旅客 Web 端必须通过 Vite 启动，不能直接双击 `apps/desktop/index.html` 或 `apps/web/index.html`。直接打开会使用 `file://`，浏览器会阻止 `main.tsx`、React 模块和 CSS 的跨源加载。

```powershell
# 终端 1：桌面工作台
pnpm dev:desktop
# 浏览器打开 http://127.0.0.1:1420

# 终端 2：旅客 Web
pnpm dev:web
# 浏览器打开 http://127.0.0.1:4173
```

使用 `pnpm dev:admin` 启动运营后台，使用 `pnpm --dir apps/mobile start` 启动移动端 Metro。地图功能需要配套开发构建。

### Windows 桌面应用

桌面浏览器入口和可安装的 Windows 应用共用同一套 React 工作台。原生应用使用 Tauri，并在应用目录旁启动随包提供的 Go API 侧车。

```powershell
# 原生开发窗口
pnpm dev:desktop:native

# 运行桌面端 Rust 测试
pnpm --dir apps/desktop run native:test

# 生成 Windows NSIS 安装包
pnpm build:desktop:windows
```

安装包输出到 `apps/desktop/src-tauri/target/release/bundle/nsis/`。桌面端上线前验收记录见 [`docs/phase1/pc-release-validation.md`](docs/phase1/pc-release-validation.md)。

后端从进程环境读取配置。未设置 `DATABASE_URL` 时使用内存样本，重启后清空访客写入。设置后可使用 PostgreSQL/PostGIS 持久化行程、费用与景点收藏。为测试数据库设置 `TRAVELVERSE_SEED_CATALOG=true` 即可导入样本目录，重复启动不会覆盖已有记录。未设置 `REDIS_URL` 时使用进程内缓存。未配置 `GEOAPIFY_API_KEY` 时仍可搜索自带目录，外部地点检索返回 `503 PROVIDER_NOT_CONFIGURED`。`GET /api/v1/health` 检查已配置的 PostgreSQL 和 Redis。

### 启用 Geoapify 地图与地点搜索

在 [Geoapify 控制台](https://myprojects.geoapify.com/) 创建密钥。用 PowerShell 7 在启动 Go API 的终端中执行以下命令，输入密钥后启动服务。不要把密钥写入前端环境变量或提交到仓库。

```powershell
$env:GEOAPIFY_API_KEY = Read-Host -MaskInput "Geoapify API Key"
pnpm dev:api
```

打开 [地图配置](http://127.0.0.1:8080/api/v1/config/map)，确认 `provider` 和 `search_provider` 均为 `geoapify`。在「地图发现」中搜索「京都清水寺」并点击「定位」，或在手机地图中点击搜索结果，检查地图是否移到目标坐标。Web 和桌面首页保留轻量示意图，展开后加载在线地图。

未设置密钥时，手机使用 OpenFreeMap，Web 与桌面版显示巴黎示意图，内置目录仍可用。`TRAVELVERSE_PLACES_PROVIDER=off` 只关闭地名和附近地点搜索。`GEOAPIFY_BASE_URL` 和 `GEOAPIFY_MAPS_BASE_URL` 分别是检索和底图的服务地址，保留默认值即可。

安装 Python Playwright 和 Chrome 后，可在根目录运行 `python scripts/verify-place-search.py`。脚本使用本地模拟服务核对请求参数、定位坐标、底图重试和无密钥回退，无需真实密钥。

生产模式需要同时配置 `DATABASE_URL` 与 `REDIS_URL`，通过输入 `TRAVELVERSE_ENV=production` 启用。生产模式的访客 Cookie 需要 HTTPS。完整环境变量见 [.env.example](.env.example)。

根目录快捷命令：

```powershell
pnpm dev:api
pnpm dev:admin
pnpm build
pnpm test
pnpm typecheck
pnpm check:expo
```

`pnpm build` 编译 Go API、后台、Web 和桌面浏览器版，并导出 Android JavaScript 包。可使用 `pnpm --dir apps/mobile exec expo export --platform ios` 导出 iOS JavaScript 包。原生调试需要安装平台工具链，分别运行 `pnpm --dir apps/mobile android` 或在 macOS 运行 `pnpm --dir apps/mobile ios`。

浏览器开发服务默认将 `/api` 转发到本机 `8080`。移动端默认使用 `http://10.0.2.2:8080`（Android 模拟器）或 `http://localhost:8080`（iOS 模拟器）。真机调试时在 `apps/mobile/.env` 中将 `EXPO_PUBLIC_API_URL` 设为开发电脑的局域网地址，并在可信开发网络内将 API 的 `TRAVELVERSE_API_ADDR` 设为 `0.0.0.0:8080`。
