# P0 API 契约草案

本页记录第一阶段已接通的 REST v1 接口。尚未实现的能力单独标记。时间使用 UTC，金额使用整数最小货币单位，币种来自资源的 `currency`。

## 1. 共用响应

成功响应可以直接返回资源或分页对象。失败响应统一为：

```json
{
  "error": {
    "code": "TRIP_VERSION_CONFLICT",
    "message": "行程已被更新，请刷新后重试",
    "trace_id": "trace-..."
  }
}
```

## 2. 目的地与 POI

### GET /api/v1/destinations?query=京都

返回 `items`，包含 `id`、`name`、`country_name`、`budget_range`、`recommendation_reason` 和 `source_meta`。搜索按目录中的城市或景点名称匹配。

### GET /api/v1/destinations/{destination_id}

返回 `destination` 和 `pois`。目录景点包含 `id`、`destination_id`、`name`、`category`、`coordinates` 和 `source_meta`。来源元数据包含来源类型、采集时间和时效，并可包含来源链接和署名。独立景点详情、开放时间、门票、设施与在线攻略字段仍待实现。

## 3. 行程

### POST /api/v1/trips

请求：

```json
{
  "title": "京都周末",
  "destination_id": "dest_kyoto",
  "duration_days": 3,
  "member_count": 2,
  "currency": "CNY",
  "budget_total_minor": 300000,
  "initial_poi_ids": ["poi_kyoto_001"]
}
```

成功返回 `201`、行程对象和当前版本 `ETag`。首次创建行程会下发访客 Cookie。`GET /api/v1/trips` 返回该访客的 `{ "items": [...] }`。

### GET /api/v1/trips/{trip_id}

返回行程资料、人数、总预算、停靠点和 `version`。响应头包含路线的 `ETag`。

### POST /api/v1/trips/{trip_id}/items

请求头写入 `If-Match`，其值取自行程详情的 `ETag`。请求体示例：

```json
{
  "day_index": 1,
  "poi_id": "poi_kyoto_001",
  "planned_start": "10:00",
  "planned_end": "12:00",
  "transport_mode": "walk",
  "note": "上午参观"
}
```

版本不匹配返回 `409 TRIP_VERSION_CONFLICT`，不得静默覆盖。

### PUT /api/v1/trips/{trip_id}/route

当前已实现整份路线保存。请求头必须带 `If-Match`，其值使用行程当前版本，例如 `"3"`。

```json
{
  "items": [
    { "id": "现有停靠点 ID", "day_index": 2, "poi_id": "poi_kyoto_001" }
  ]
}
```

- `items` 必须是数组，最多包含 200 个停靠点。提交空数组会清空路线。
- `day_index` 从 `1` 开始，并且必须在行程天数范围内。同一天的顺序采用请求中的排列顺序。
- 传入现有停靠点的 `id` 会保留原有时间、交通方式和备注，且 `poi_id` 必须与原停靠点一致。不传 `id` 时新增停靠点。请求中省略的旧停靠点会被移除。
- 成功返回 `200`、更新后的行程和包含新版本的 `ETag` 响应头。
- 缺少 `If-Match` 返回 `428 VALIDATION_ERROR`，无效格式或路线返回 `400`，版本冲突返回 `409 TRIP_VERSION_CONFLICT`。行程不存在或不属于当前访问者时返回 `404 NOT_FOUND`。

写入路线时直接持久化。单独的 `/save` 接口、写入幂等键和版本事件仍待实现。

## 4. 预算与收藏

### GET /api/v1/trips/{trip_id}/budget

返回 `version`、`currency`、`limit_minor` 和 `expenses`。客户端根据费用明细计算分类合计、预计支出、实际支出和余额。响应头包含预算专用的 `ETag`，与路线版本独立。

### PUT /api/v1/trips/{trip_id}/budget

使用预算读取接口返回的 `ETag` 作为 `If-Match`，提交整份费用清单。

```json
{
  "expenses": [
    { "title": "清水寺门票", "category": "activities", "amount_minor": 2500, "is_estimate": true }
  ]
}
```

- 支持 `transport`、`lodging`、`food`、`activities`、`other`，最多 100 条。金额为正整数，`is_estimate` 必填。空数组清空费用，保留总预算。
- 成功返回更新后的预算对象和 `ETag`。旧版本返回 `409 BUDGET_VERSION_CONFLICT`，客户端应保留草稿并允许载入最新数据。无效费用返回 `400 INVALID_EXPENSES`。

### GET /api/v1/favorites/pois

返回当前访客已收藏的目录景点 `{ "items": [...] }`。无访客 Cookie 时返回空数组。

### PUT /api/v1/favorites/pois/{poi_id}

请求 `{ "saved": true }` 收藏，`{ "saved": false }` 取消，成功返回当前 `saved` 状态。重复提交保持同一状态。首次收藏会下发访客 Cookie。当前支持目录景点，目的地收藏由客户端保存。

## 5. 地图与地点

配置 `GEOAPIFY_API_KEY` 后，Go API 代理 Geoapify 底图、地名和附近地点请求。地图渲染配置由服务端下发，客户端不得内置供应商密钥。

### GET /api/v1/config/map

```json
{
  "provider": "geoapify",
  "tile_url": "/api/v1/map/tiles/{z}/{x}/{y}.png",
  "attribution": "Powered by Geoapify · © OpenMapTiles · © OpenStreetMap contributors",
  "search_provider": "geoapify"
}
```

`tile_url` 为相对于 Go API 的 XYZ 模板。客户端渲染地图时必须保留 Geoapify、OpenMapTiles 和 OpenStreetMap 的署名链接或等价入口。

未设置密钥时，`provider` 为 `openfreemap`，响应以 `style_url` 替代 `tile_url`，供移动端使用。Web 与桌面版显示巴黎示意图。关闭地点检索或未配置密钥时，`search_provider` 返回 `"off"`，客户端可以继续显示目的地目录并提供手动选城。

### GET /api/v1/map/tiles/{z}/{x}/{y}.png

服务端从 `https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png` 获取 256 × 256 的 PNG 瓦片。`z` 为 0 至 20 的整数，`x` 和 `y` 为非负整数且小于 `2^z`。成功响应支持缓存 1 小时。瓦片按客户端独立限流，同一时间窗口的上限为 `TRAVELVERSE_RATE_LIMIT` 的 5 倍。

坐标错误返回 `400 VALIDATION_ERROR`，未配置或密钥被拒绝返回 `503 PROVIDER_NOT_CONFIGURED`，限流返回 `429 RATE_LIMITED`，上游响应异常返回 `502 PROVIDER_UNAVAILABLE`。错误响应不缓存。

### GET /api/v1/places/search?query=京都

服务端将 `query` 作为 `text` 调用 `https://api.geoapify.com/v1/geocode/search`，使用 `format=json`、`lang=zh` 和 `limit=8`。接口返回归一化的 `items`、`provider`、`attribution`。`query` 少于 2 个字符返回 `400 VALIDATION_ERROR`。

未配置密钥返回 `503 PROVIDER_NOT_CONFIGURED`；额度耗尽返回 `429 RATE_LIMITED`；上游异常返回 `502 PROVIDER_UNAVAILABLE`。客户端在以上任意情况下回退到 `GET /destinations` 的手动选城路径。

### GET /api/v1/places/nearby?lat=34.9949&lng=135.785&radius=3000&limit=20&destination_id=dest_kyoto

返回视口或半径内的标准化 POI。坐标非法返回 `400 VALIDATION_ERROR`。业务层不得暴露供应商专有字段。

### 供应商替换约定

`places.Provider` 接口只暴露 `Search` 与 `Nearby`，返回 `domain.POI`。替换供应商时只新增适配器实现，业务 handler、契约和客户端不需要改动。

### 额度与署名

- Geoapify 额度以项目控制台为准。底图署名见 [Map Tiles 文档](https://apidocs.geoapify.com/docs/maps/map-tiles/)，地点检索结果保留 “© Geoapify, © OpenStreetMap contributors”。
- 备用底图保留 OpenFreeMap、OpenMapTiles 和 OpenStreetMap 署名。
- 服务端对检索结果做 Redis 缓存（地名 24 小时，附近地点 6 小时），降低额度消耗。

## 6. 错误码最小集合

常见错误码包括 `NOT_FOUND`、`VALIDATION_ERROR`、`RATE_LIMITED`、`DEPENDENCY_UNAVAILABLE`、`TRIP_VERSION_CONFLICT`、`BUDGET_VERSION_CONFLICT`、`INVALID_EXPENSES`、`PROVIDER_NOT_CONFIGURED`、`PROVIDER_UNAVAILABLE` 和 `INTERNAL_ERROR`。

超过请求限额时返回 `429 RATE_LIMITED`。Redis 暂不可用时，写入和地点供应商请求返回 `503 DEPENDENCY_UNAVAILABLE`。常规读取仍可进行。`GET /health` 在 PostgreSQL 或 Redis 不可用时返回 `503 DEPENDENCY_UNAVAILABLE`。

## 7. 权限边界

- 搜索、目的地详情和地图配置公开读取。
- 写入行程或景点收藏时建立访客身份，后续请求须自动携带同一访客 Cookie。其它访客访问私有行程或预算会收到 `404`。
- 生产 HTTPS 使用 `__Host-travelverse` 安全 Cookie，开发 HTTP 使用 `travelverse-dev`。清除 Cookie 后失去原访客身份。
- 正式账户、跨设备同步、多人协作与管理权限接口仍待实现。
