# 行迹 TRAVELVERSE

第一阶段采用 Expo/React Native、TypeScript、Go 模块化单体、PostgreSQL/PostGIS、Redis 和 OpenTelemetry。

地图与地点数据使用免费方案：

- 底图：OpenFreeMap（MapLibre 样式，无 API key，允许商业使用，需署名 OpenFreeMap / OpenMapTiles / OpenStreetMap）
- 地名与 POI 检索：Geoapify 免费计划（每日 3000 credits，需署名 Geoapify / OpenStreetMap）
- 移动端渲染：`@maplibre/maplibre-react-native`，需要开发构建，不能运行在 Expo Go 中

## 当前状态

P0 生产准备与 MVP 垂直切片，进行中。

## 工作区

- `apps/mobile`，移动端 Expo 骨架
- `apps/admin`，运营后台 React/Vite 骨架
- `services/api`，Go API 骨架，当前使用内存仓储和 P0 fixture
- `packages/contracts`，跨端共享 TypeScript 契约
- `docs/phase1`，第一阶段契约、样本、状态和测试资料

## 本地启动

后端：

```powershell
cd services/api
go run ./cmd/api
```

后台和移动端依赖安装后，使用 pnpm 脚本启动。
后端按环境变量降级运行：未设置 `DATABASE_URL` 使用内存 fixture，未设置 `REDIS_URL` 使用进程内缓存，未设置 `GEOAPIFY_API_KEY` 时地点检索返回 `503 PROVIDER_NOT_CONFIGURED`。地图底图不依赖密钥。认证与生产部署尚未接入。

根目录快捷命令：

```powershell
pnpm dev:api
pnpm dev:admin
pnpm test
pnpm typecheck
pnpm build:admin
pnpm check:expo
```

后台开发服务器把 `/api` 转发到 `http://localhost:8080`。移动端真机调试时，将 `.env` 中的 `EXPO_PUBLIC_API_URL` 设置为开发电脑的局域网地址；Android 模拟器可使用 `http://10.0.2.2:8080`，iOS 模拟器通常可访问 `http://localhost:8080`。
