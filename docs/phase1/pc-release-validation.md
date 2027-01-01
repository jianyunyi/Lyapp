# PC 端上线前验收记录

更新时间为 2027-01-01 UTC。

本记录覆盖浏览器形态的桌面工作台、Tauri Windows 应用、随应用启动的本地 API 侧车，以及桌面端使用到的共享 API。测试使用样本目录和隔离访客会话，未修改用户已有的未提交改动。

## 发布门禁

| 检查 | 结果 | 说明 |
|---|---|---|
| `pnpm --dir apps/desktop run typecheck` | PASS | 桌面端 TypeScript 无错误 |
| `pnpm --dir apps/desktop run test` | PASS | 8 个桌面测试通过 |
| `pnpm --dir apps/desktop run build` | PASS | Vite 生产构建完成 |
| `pnpm --dir apps/desktop run native:test` | PASS | Tauri Rust 测试 3 个通过，侧车会话和清理通过 |
| `pnpm test` | PASS | API、移动、后台和桌面测试全部通过 |
| `pnpm typecheck` | PASS | contracts、mobile、admin、desktop、web 全部通过 |
| `pnpm build` | PASS | API、后台、桌面、Web 和 Android bundle 全部完成 |
| `python scripts/verify-pc.py --quick` | PASS | PC 快速验收和本地服务故障恢复通过 |
| `python scripts/verify-pc.py` | PASS | 桌面、Web、后台和跨页面回归通过 |
| `python scripts/verify-desktop-routes.py` | PASS | 桌面全部导航屏幕和主要交互控件通过 |
| `python scripts/verify-place-search.py` | PASS | Geoapify 桩、无供应商降级和窄屏地图通过 |
| `python scripts/verify-windows.py` | PASS | 打包 EXE 启动、服务生命周期、访客行程、预算和重启恢复通过 |
| `python scripts/verify-windows.py --installer` | PASS | NSIS 当前用户安装、启动、卸载和注册清理通过 |
| `cargo fmt --check` | PASS | Tauri Rust 代码格式通过 |
| `cargo clippy --locked --release -- -D warnings` | PASS | Tauri Rust 静态检查无警告 |
| `go vet ./...` | PASS | API Go 静态检查通过 |

## 已覆盖的 PC 场景

- 目的地和景点搜索、来源时效展示、详情加载失败回退
- 目的地收藏、景点服务端收藏、取消收藏和刷新回读
- 创建空白行程和带景点行程，金额精度和表单字段错误
- 路线添加、移除、同日调序、跨天移动、刷新回读和版本冲突
- 预算新增、编辑、删除、预计与实际分类、保存失败重试和版本冲突
- 访客隔离、trace ID 关联、本机保存和损坏本地存储恢复
- 1024、1280、1440、1920 宽度以及 390、320 窄窗口无横向溢出
- Geoapify 地点检索、地图瓦片失败回退、无密钥示意图和署名
- Windows WebView2 启动、单一回环侧车、主窗口退出清理和 NSIS 卸载清理
- 欢迎页、首页、规划、地图、社区、随机旅行、图鉴、消息、个人、收藏、行程列表、创建、路线和预算页面

## 产物

- 前端产物位于 `apps/desktop/dist`
- Windows 可执行文件位于 `apps/desktop/src-tauri/target/release/travelverse.exe`
- NSIS 安装包位于 `apps/desktop/src-tauri/target/release/bundle/nsis/行迹 TRAVELVERSE_0.1.0_x64-setup.exe`
- PC 回归截图和 API 日志位于 `.superpowers/pc-qa/production` 与 `.superpowers/pc-qa/windows`

## 发布边界

- 真实 Geoapify 额度和真实地图供应商仍需在目标部署环境确认，本轮使用本地 Geoapify 桩覆盖协议和失败路径。
- Windows 原生验收使用当前机器上的 WebView2 和 Chrome CDP。其他 Windows 版本仍需按发布矩阵补测。
- 移动端真实设备不属于本次 PC 发布门禁，移动端只执行了共享全量测试和 Android JavaScript bundle 导出。
