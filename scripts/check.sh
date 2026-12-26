#!/usr/bin/env bash
set -euo pipefail

bun test apps/engine packages/zod
node_modules/.bin/tsc --noEmit -p packages/zod
for app in backend engine web; do
  node_modules/.bin/tsc --noEmit -p "apps/$app"
done
(cd apps/web && ../../node_modules/.bin/eslint app --max-warnings 0)
bun --cwd apps/web build --webpack
