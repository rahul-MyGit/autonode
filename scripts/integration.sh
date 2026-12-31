#!/usr/bin/env bash
set -euo pipefail
: "${DATABASE_URL:?Use a disposable test database}"
: "${REDIS_URL:?Use a dedicated test Redis instance}"
: "${CREDENTIAL_KEY:?Set a test credential key}"
export PORT="${PORT:-3003}"
export WEB_URL="${WEB_URL:-http://localhost:${WEB_PORT:-3001}}"

TRUST_PROXY=1 bun apps/backend/src/index.ts & api=$!
bun apps/engine/src/index.ts & engine=$!
node node_modules/next/dist/bin/next start apps/web -p "${WEB_PORT:-3001}" & web=$!
trap 'kill "$api" "$engine" "$web" 2>/dev/null || true' EXIT

curl -fsS --retry 15 --retry-connrefused --retry-delay 1 "http://localhost:$PORT/health"
curl -fsS --retry 15 --retry-connrefused --retry-delay 1 "$WEB_URL" >/dev/null
for check in accounts run triggers events actions providers preview publish browser forms public webhooks hook-editor mapping limits; do
  bun "scripts/check-$check.ts"
done
