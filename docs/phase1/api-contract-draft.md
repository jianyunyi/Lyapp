# P0 API 契约草案

> 版本：REST v1 草案
> 目标：支撑第一阶段垂直切片，不代表已冻结生产接口
> 共用约定：JSON、UTC 时间、金额使用整数最小货币单位并携带 currency、所有写请求支持 Idempotency-Key

## 1. 共用响应

成功响应可以直接返回资源或分页对象。失败响应统一为：

```json
{
  "error": {
    "code": "TRIP_VERSION_CONFLICT",
    "message": "行程已被更新，请刷新后重试",
    "trace_id": "trace-...",
    "details": { "current_version": 3 }
  }
}
```

## 2. 目的地与 POI

### GET /api/v1/destinations?query=京都&limit=20

返回 `id`、`name`、`country_name`、`cover_image`、`budget_range`、`recommendation_reason`、`freshness_status`。

### GET /api/v1/destinations/{destination_id}

返回目的地概览、季节建议、预算区间、交通摘要、关联 POI、攻略摘要、避雷摘要和 `source_meta`。

### GET /api/v1/pois/{poi_id}

返回 `id`、`destination_id`、`name`、`category`、`coordinates`、`opening_hours`、`price`、`facilities`、`trust_meta`。

地点与价格字段必须支持：

- `source_type`：official、provider、user_submitted、estimated
- `source_url`：可为空，但缺失时必须说明原因
- `captured_at`：数据采集时间
- `freshness_status`：fresh、stale、unknown
- `is_estimate`：布尔值

## 3. 行程

### POST /api/v1/trips

请求：

```json
{
  "title": "京都周末",
  "start_date": "2027-04-10",
  "end_date": "2027-04-12",
  "member_count": 2,
  "currency": "CNY",
  "budget_total_minor": 300000
}
```

返回 `trip`、`version`、`created_at`。

### GET /api/v1/trips/{trip_id}

返回行程基础信息、成员、日期分组、项目、预算摘要和 `version`。响应头建议返回 `ETag`。

### POST /api/v1/trips/{trip_id}/items

请求头必须带 `If-Match` 或 `version`，请求体：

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

### POST /api/v1/trips/{trip_id}/save

用于显式保存草稿和产生版本事件。要求 `Idempotency-Key`，返回 `version` 与 `saved_at`。

## 4. 预算与收藏

### GET /api/v1/trips/{trip_id}/budget

返回分类汇总、总预算、已录入费用、剩余预算、估算来源和货币。

### POST /api/v1/users/me/favorites

请求：`{ "resource_type": "destination|poi|guide", "resource_id": "..." }`

重复请求返回当前状态，不创建重复记录。

### DELETE /api/v1/users/me/favorites/{favorite_id}

删除操作必须幂等，资源不存在时返回成功状态或明确的已删除状态。

## 5. 地图与地点

底图使用 OpenFreeMap 公开瓦片服务，无需注册、无需 API key，允许商业嵌入。地图渲染配置由服务端下发，客户端不得内置供应商密钥。

### GET /api/v1/config/map

```json
{
  "provider": "openfreemap",
  "style_url": "https://tiles.openfreemap.org/styles/liberty",
  "attribution": "OpenFreeMap © OpenMapTiles · Data from OpenStreetMap",
  "search_provider": "geoapify"
}
```

该响应不包含任何密钥。客户端渲染地图时必须保留 attribution 或等价的署名入口。

### GET /api/v1/places/search?query=京都

地点检索由 Geoapify 适配器提供服务端归一化结果，返回 `items`、`provider`、`attribution`。`query` 少于 2 个字符返回 `400 VALIDATION_ERROR`。

未配置密钥返回 `503 PROVIDER_NOT_CONFIGURED`；额度耗尽返回 `429 RATE_LIMITED`；上游异常返回 `502 PROVIDER_UNAVAILABLE`。客户端在以上任意情况下回退到 `GET /destinations` 的手动选城路径。

### GET /api/v1/places/nearby?lat=34.9949&lng=135.785&radius=3000&limit=20&destination_id=dest_kyoto

返回视口或半径内的标准化 POI。坐标非法返回 `400 VALIDATION_ERROR`。业务层不得暴露供应商专有字段。

### 供应商替换约定

`places.Provider` 接口只暴露 `Search` 与 `Nearby`，返回 `domain.POI`。替换供应商时只新增适配器实现，业务 handler、契约和客户端不需要改动。

### 免费额度与署名

- OpenFreeMap：公开实例无请求量上限，商业使用允许；离线下载需按每次 3000 瓦片、50MB、最多 4 并发并携带唯一 User-Agent。
- Geoapify：免费计划每日 3000 credits，POI 检索按分类计费，需保留 “© Geoapify, © OpenStreetMap contributors” 署名。
- 服务端对检索结果做 Redis 缓存（地名 24 小时，附近地点 6 小时），降低额度消耗。

## 6. 错误码最小集合

`AUTH_REQUIRED`、`FORBIDDEN`、`NOT_FOUND`、`VALIDATION_ERROR`、`RATE_LIMITED`、`TRIP_VERSION_CONFLICT`、`IDEMPOTENCY_REPLAY`、`PROVIDER_UNAVAILABLE`、`OFFLINE_RETRY_REQUIRED`、`INTERNAL_ERROR`。

## 7. 权限边界

- 未登录：搜索、目的地详情、POI 详情、地图基础浏览
- 已登录：创建行程、保存行程、预算、收藏
- 资源成员：读取和修改自己的行程
- 管理权限：第一阶段不开放客户端接口，留给后续运营后台
