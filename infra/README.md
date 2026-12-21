# Local infrastructure

This compose file provides the first database boundary for the agreed stack.

```powershell
docker compose -f infra/docker-compose.yml up -d
```

PostgreSQL starts with PostGIS enabled and creates the first destination, POI, trip, and trip item tables. Redis is reserved for cache, rate limits, and short-lived state. The current Go API still uses its fixture memory store until the repository layer is migrated and tested against this schema.
