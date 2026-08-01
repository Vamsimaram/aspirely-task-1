#!/usr/bin/env bash
#
# Block until the Postgres container accepts connections, or give up.
#
# Used by `make dev-host` and `make db-reset`. Postgres reports "started"
# noticeably before it is ready to answer queries, so anything that connects
# immediately after `docker compose up -d db` will otherwise race it.
#
# Usage:  bash infra/scripts/wait-for-db.sh [max_attempts]

set -euo pipefail

MAX_ATTEMPTS="${1:-30}"
SLEEP_SECONDS=1

# Load .env if present so we use the configured credentials, not just defaults.
if [ -f .env ]; then
  # shellcheck disable=SC1091
  set -a && . ./.env && set +a
fi

DB_USER="${POSTGRES_USER:-northwind}"
DB_NAME="${POSTGRES_DB:-northwind_dev}"
PROJECT="${COMPOSE_PROJECT_NAME:-northwind}"

if docker compose version >/dev/null 2>&1; then
  COMPOSE="docker compose"
elif command -v docker-compose >/dev/null 2>&1; then
  COMPOSE="docker-compose"
else
  echo "ERROR: Docker Compose is not available. Install Docker Desktop." >&2
  exit 1
fi

echo "    waiting for postgres (${PROJECT}) — up to $((MAX_ATTEMPTS * SLEEP_SECONDS))s"

for attempt in $(seq 1 "${MAX_ATTEMPTS}"); do
  if ${COMPOSE} exec -T db pg_isready -U "${DB_USER}" -d "${DB_NAME}" >/dev/null 2>&1; then
    echo "    postgres is ready (after ${attempt}s)"
    exit 0
  fi
  sleep "${SLEEP_SECONDS}"
done

echo "" >&2
echo "ERROR: postgres did not become ready within $((MAX_ATTEMPTS * SLEEP_SECONDS))s." >&2
echo "Check the container logs with:  make logs" >&2
exit 1
