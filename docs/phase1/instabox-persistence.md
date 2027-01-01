# InstaBox 持久化部署说明

InstaBox 部署使用仓库中的 `infra/docker-compose.instabox.yml`。数据库和 Redis 仅监听本机回环地址，数据文件保存在 `/data/workspace/travelverse-data/`。

## 初始化数据目录

先在 Linux 盒子上创建目录。PostgreSQL 官方容器会在启动时初始化并调整数据目录权限。Redis 容器以 redis 用户运行，因此需要给挂载目录写权限。

```bash
sudo mkdir -p /data/workspace/travelverse-data/postgres
sudo mkdir -p /data/workspace/travelverse-data/redis
sudo chown -R 999:999 /data/workspace/travelverse-data/redis
```

如果当前 PostgreSQL 镜像的容器内 postgres 用户 UID 不是 999，可通过下面命令查看，并按输出调整 postgres 目录属主。

```bash
docker run --rm postgis/postgis:17-3.5 id postgres
```

## 设置密码并启动服务

为数据库生成新的密码并保存在本机 `.env`，不要提交该文件。

```bash
cp .env.example .env
openssl rand -hex 24
```

把生成值填写到 `.env` 的 `POSTGRES_PASSWORD`。然后在当前 shell 中设置同一密码，用于 Go API 连接数据库。

```bash
export POSTGRES_PASSWORD='填入生成的密码'
export DATABASE_URL="postgres://travelverse:${POSTGRES_PASSWORD}@127.0.0.1:5432/travelverse?sslmode=disable"
export REDIS_URL='redis://127.0.0.1:6379/0'
export TRAVELVERSE_API_ADDR=':8080'
```

配置 `GEOAPIFY_API_KEY` 时使用 Geoapify 控制台当前有效的密钥。此前曾有 key 出现在 `.env.example`，因此即使模板已清空，旧 key 仍可能留在 Git 历史中。请先在 Geoapify 控制台撤销旧 key，再创建新 key。

```bash
export GEOAPIFY_API_KEY='当前有效密钥'
export TRAVELVERSE_PLACES_PROVIDER='geoapify'
```

检查最终 Compose 配置，再启动容器。

```bash
docker compose \
  -f infra/docker-compose.yml \
  -f infra/docker-compose.instabox.yml \
  config

bash scripts/verify-instabox-compose.sh

docker compose \
  -f infra/docker-compose.yml \
  -f infra/docker-compose.instabox.yml \
  up -d
```

配置中应显示端口绑定为 `127.0.0.1:5432` 和 `127.0.0.1:6379`，数据目录为 `/data/workspace/travelverse-data/postgres` 和 `/data/workspace/travelverse-data/redis`。不应在服务器公网接口上暴露数据库端口。

## 验证持久化

```bash
docker compose \
  -f infra/docker-compose.yml \
  -f infra/docker-compose.instabox.yml \
  ps

docker compose \
  -f infra/docker-compose.yml \
  -f infra/docker-compose.instabox.yml \
  exec postgres pg_isready -U travelverse -d travelverse

docker compose \
  -f infra/docker-compose.yml \
  -f infra/docker-compose.instabox.yml \
  exec redis redis-cli ping
```

启动 API 后创建行程，记录返回的行程 ID。重启 API 后再次读取该行程，并通过 PostgreSQL 查询确认记录仍在数据库中。

```bash
cd services/api
go run ./cmd/api
```

另一个终端可查询数据目录和数据库记录。

```bash
du -sh /data/workspace/travelverse-data/*

docker compose \
  -f infra/docker-compose.yml \
  -f infra/docker-compose.instabox.yml \
  exec postgres \
  psql -U travelverse -d travelverse \
  -c 'SELECT id, title, version FROM trips ORDER BY created_at DESC LIMIT 5;'
```

## 网络访问

API 默认监听所有网卡的 8080 端口。是否对公网开放由盒子防火墙或反向代理控制。PostgreSQL 和 Redis 仅绑定 `127.0.0.1`，远程管理需要通过 SSH 隧道。
