#!/usr/bin/env bash
set -euo pipefail

if [[ -z "${POSTGRES_PASSWORD:-}" ]]; then
  echo "POSTGRES_PASSWORD must be set before validating Compose."
  exit 1
fi

rendered_config="$(mktemp)"
trap 'rm -f "$rendered_config"' EXIT

docker compose \
  -f infra/docker-compose.yml \
  -f infra/docker-compose.instabox.yml \
  config --format json >"$rendered_config"

python3 - "$rendered_config" <<'PY'
import json
from pathlib import Path
import sys

with open(sys.argv[1], encoding="utf-8") as source:
    config = json.load(source)

example_values = {}
for line in Path(".env.example").read_text(encoding="utf-8").splitlines():
    if line and not line.lstrip().startswith("#") and "=" in line:
        key, value = line.split("=", 1)
        example_values[key.strip()] = value.strip()
if example_values.get("GEOAPIFY_API_KEY") != "":
    raise SystemExit("GEOAPIFY_API_KEY must be empty in .env.example")

compose_source = Path("infra/docker-compose.yml").read_text(encoding="utf-8")
if "travelverse_local" in compose_source:
    raise SystemExit("the default PostgreSQL password must not be present")
if "${POSTGRES_PASSWORD:?" not in compose_source:
    raise SystemExit("Compose must require an explicit POSTGRES_PASSWORD")

services = config["services"]
expected_ports = {
    "postgres": ("5432", "5432"),
    "redis": ("6379", "6379"),
}
for service_name, (target_port, published_port) in expected_ports.items():
    service = services[service_name]
    ports = service.get("ports", [])
    if not any(
        str(port.get("target")) == target_port
        and str(port.get("published")) == published_port
        and port.get("host_ip") == "127.0.0.1"
        for port in ports
    ):
        raise SystemExit(
            f"{service_name} must publish {published_port} on 127.0.0.1 only"
        )

expected_mounts = {
    "postgres": (
        "/data/workspace/travelverse-data/postgres",
        "/var/lib/postgresql/data",
    ),
    "redis": (
        "/data/workspace/travelverse-data/redis",
        "/data",
    ),
}
for service_name, (expected_source, expected_target) in expected_mounts.items():
    mounts = services[service_name].get("volumes", [])
    if not any(
        mount.get("type") == "bind"
        and mount.get("source") == expected_source
        and mount.get("target") == expected_target
        for mount in mounts
    ):
        raise SystemExit(
            f"{service_name} must bind {expected_source} to {expected_target}"
        )

print("InstaBox Compose configuration is valid.")
print("PostgreSQL and Redis ports are loopback-only.")
print("PostgreSQL and Redis data use the expected persistent bind mounts.")
PY
