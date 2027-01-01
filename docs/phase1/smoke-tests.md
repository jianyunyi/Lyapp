# P0 Smoke 测试清单

| 编号 | 前置条件 | 操作 | 预期结果 | 状态 |
|---|---|---|---|---|
| AC-001 | 有样本数据 | 搜索“京都”，打开结果 | 返回目的地，显示推荐理由和数据新鲜度 | PASS，PC 浏览器回归 |
| AC-002 | 目的地存在 | 打开目的地详情 | 季节、预算、POI、攻略和来源字段可见，缺失字段有解释 | PASS，PC 浏览器回归 |
| AC-003 | API 与样本目录可用 | 创建行程，添加、移动景点，保存并用同一访客身份重新进入 | 行程和项目持久化，版本号递增 | PASS，浏览器与 PostGIS |
| AC-004 | 行程存在 | 查看预算摘要，添加、编辑和删除费用 | 分类汇总、预计与实际金额正确，刷新后可回读 | PASS，浏览器、计算单测与 PostGIS |
| AC-005 | 地图服务可用 | 打开地图并定位、切换路线和重试瓦片 | 地图显示地点、路线和失败回退，不产生重复项目 | PASS，地图专项桩测试 |
| AC-006 | 用户拒绝定位 | 进入附近探索 | 提供手动选城，不阻断目的地浏览 | NOT RUN |
| AC-007 | 收藏接口可用 | 收藏和取消同一景点，发送重复状态请求 | 结果幂等，刷新后状态一致 | PASS，浏览器与 Go 测试 |
| AC-008 | 两个页面打开相同行程 | 用旧 ETag 保存路线和费用 | 返回 409，显示载入最新版本的操作 | PASS，浏览器与 Go 测试 |
| AC-009 | API 故障 | 模拟搜索断网和保存费用 500 | 搜索回退本机目录，费用保留草稿且可以重试 | PASS，浏览器 |
| AC-010 | 完整链路可走通 | 从搜索走到保存行程 | 所有核心请求带同一 trace_id 关联，埋点有 resource_id | PASS，PC 浏览器回归 |

## 证据要求

每条用例记录环境、fixture 版本、操作时间、请求 trace_id、截图或日志位置。未执行的项目保持 NOT RUN，不能以静态阅读替代 PASS。

## 本轮回归记录

2026-12-31 UTC 使用 Chrome 和 Playwright，连接由 Vite 代理的 Go API。API 使用临时 PostgreSQL 16/PostGIS 和 Redis，样本目录通过 `TRAVELVERSE_SEED_CATALOG=true` 导入。Web 和独立桌面浏览器入口使用不同端口及独立访客上下文完成回归。Go 集成测试使用内存仓储和临时 PostGIS，并在重新连接后检查持久化数据。

| 模块 | 已验证 | 待验收 |
|---|---|---|
| 搜索、目的地和来源 | 用清水寺搜索京都、查看来源标注与地图坐标外链。搜索断网后可打开本机数据。后台可切换目录城市并查看来源时效 | 季节、攻略和来源字段的完整性 |
| 行程和预算 | HTTP 创建和刷新行程、调序及跨天、费用增删改、金额校验和 409 草稿恢复。第二个访客无法读取或修改私有行程。PostGIS 重连后可读。浏览器也验证了空白行程、本机路线和费用 | 正式账户及移动真机操作 |
| 收藏 | 服务端景点收藏和取消可刷新回读，独立访客不可见。浏览器也可在本机收藏清迈并刷新打开 | 跨设备同步 |
| 地图与窄屏 | 样本景点的坐标外链正确，390px 和 320px 路线编辑无横向溢出。Go 测试验证无可用搜索供应商时配置返回 `off` | 真机底图、拒绝定位后的交互和真实 Geoapify 附近查询 |
| 本机社区与工具入口 | 浏览器验证发布、刷新回读、搜索和评论，也检查了随机旅行、图鉴及欢迎消息入口 | 在线社区、实时消息和跨设备同步 |
| 错误与追踪 | 验证路线及费用旧版本冲突、载入最新版、费用写入 500 后保留草稿并重试，以及搜索断网回退 | 实时供应商故障和其他写入流程的异常恢复、端到端 trace 与业务埋点 |

`pnpm typecheck`、`pnpm test` 和全仓构建均通过。API、Web、桌面浏览器版、Tauri Windows 应用和后台构建通过，Expo 完成 Android JavaScript 包导出。移动端真实设备仍未测试。

### 复现浏览器回归

在 API、Web 和后台开发服务启动后，使用安装了 Playwright 的 Python 环境运行以下命令。脚本默认连接 Web 的 `4173` 端口和后台的 `5173` 端口，并使用本机 Chrome。设置 `TRAVELVERSE_TEST_WEB_URL` 为独立桌面入口地址即可重复验收。后台地址可通过 `TRAVELVERSE_TEST_ADMIN_URL` 覆盖，设置 `TRAVELVERSE_TEST_SCREENSHOT` 可输出 390px 的路线编辑截图。

```text
python scripts/verify-browser-flow.py
```

要验证 PostGIS 持久化，将 `TRAVELVERSE_TEST_DATABASE_URL` 指向专用测试库，在 `services/api` 运行 `go test -count=1 -run TestPostgresCatalogAndGuestData -v ./cmd/api`。该用例会写入测试行程与费用并重新连接检查回读。仅对专用测试库使用该变量。

## 生产模式与原生配置补充验收

2026-12-31 UTC，在 Windows 运行生产模式 Go API，并连接 WSL 中的独立 PostgreSQL 16.16、PostGIS 3.4 和 Redis 7。数据由当前工作区的目录样本初始化。HTTPS 由本地反向代理提供，Chrome 使用独立访客会话和临时自签证书。API 验证请求使用 `prod-smoke` trace ID，该 ID 由测试传入。

| 场景 | 验收结果 |
|---|---|
| HTTPS 访客 | Chrome 接收并自动发送 `__Host-travelverse` Cookie，页面脚本无法读取该 Cookie。本人可回读行程，另一访客的读取和修改均返回 `404` |
| Redis 限流及断线 | 临时限额设为 6 秒内 5 次。第 6 次请求返回 `429 RATE_LIMITED`，窗口结束后恢复。Redis 停止时健康检查、写入和地点供应商请求返回 `503 DEPENDENCY_UNAVAILABLE`，目的地读取保持可用。Redis 启动后，API 无需重启即可恢复写入和地点查询 |
| PostgreSQL 断线及回读 | 停止后健康检查返回 `503`，重启后在轮询期间恢复为 `200`。原访客可读取原行程，另一访客仍收到 `404`。独立 PostGIS 集成测试也通过了行程、预算和收藏的重连回读 |
| 地点供应商适配 | 使用本地模拟 Geoapify 响应验证搜索、附近地点坐标、来源、真实 Redis 缓存和上游 `502` 映射。同一坐标通过缓存返回不同请求各自的目的地 ID |
| InstaBox 配置 | 合并配置确认端口仅绑定回环地址、数据目录持久化以及 PostgreSQL 初始化脚本只读挂载。容器未运行 |
| Expo 配置 | 依赖版本检查通过。临时目录成功生成 Android 工程，核对包名 `com.travelverse.app`、联网权限和 `travelverse` URL Scheme。iOS 配置解析出相同应用标识和 URL Scheme，Windows 上未生成 iOS 工程 |

本轮 `go test -count=1 ./...`、`go vet ./...`、Tauri 原生测试和 Windows NSIS 安装验收均通过。真实 Geoapify 额度、移动原生安装和真实定位仍待验收。桌面端现已提供可安装的 Tauri Windows 壳，完整证据见 [`pc-release-validation.md`](pc-release-validation.md)。
