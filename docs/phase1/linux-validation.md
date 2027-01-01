# Linux 验证记录

2026-12-22 收到用户回报，Linux 盒子上的持久化测试已通过，接口结果符合预期。当前记录依据用户回传内容，原始命令输出未随消息提供。

随后已在仓库中落实以下整改：

- `.env.example` 中 `GEOAPIFY_API_KEY` 为空。由于旧 key 曾出现在模板文件中，仍须在 Geoapify 控制台撤销并轮换，清空文件不会清除 Git 历史。
- `infra/docker-compose.yml` 中 PostgreSQL 与 Redis 仅绑定 `127.0.0.1`。
- PostgreSQL 密码不再使用固定默认值，Compose 要求显式设置 `POSTGRES_PASSWORD`。
- 新增 `infra/docker-compose.instabox.yml`，将数据目录绑定到 `/data/workspace/travelverse-data/`。
- 新增 `docs/phase1/instabox-persistence.md`，记录目录初始化、启动、验证和网络边界。

2026-12-31 UTC 在 Windows 使用 Compose CLI 合并基础文件与 InstaBox override，确认 PostgreSQL 和 Redis 各自只发布在 `127.0.0.1`，数据目录均绑定到预期的 `/data/workspace/travelverse-data/` 子目录，PostgreSQL 的 `init.sql` 以只读方式挂载。Docker Desktop 的 Linux 引擎未启动，本轮未运行 Compose 容器。依赖断线测试使用 WSL 中独立启动的 PostgreSQL 和 Redis。
