# Development

For native development, use Node.js 22, Bun 1.3.14, PostgreSQL 16, Redis 7 and Chrome.

- Export `DATABASE_URL`, `REDIS_URL`, `ACCESS_TOKEN_SECRET`, `REFRESH_TOKEN_SECRET` and `CREDENTIAL_KEY` in your shell.
- Set `WEB_URL=http://localhost:3001`. The API defaults to `http://localhost:3003`. For Google, use `http://localhost:3003/api/v1/auth/google/callback`.
- If the API address changes, set `NEXT_PUBLIC_API_URL` before building the web app.

```sh
bun install --frozen-lockfile
(cd packages/db && ../../node_modules/.bin/prisma generate && ../../node_modules/.bin/prisma migrate deploy)
```

Run each command in a separate terminal with the same environment.

```sh
bun --cwd apps/backend dev
bun --cwd apps/engine dev
bun --cwd apps/web dev
```

## Tests

Stop the development servers first. Use a disposable database and Redis instance with no other workers.

```sh
bash scripts/check.sh
bash scripts/integration.sh
```

The first script runs engine tests, type checks, web lint and the production build. The second starts the app and checks Chrome workflows, triggers, queues, WebSockets and account isolation. Provider calls use mocks. Live delivery and Google consent require sandbox accounts.

## How a run works

Nginx serves the [Next.js editor](../apps/web) through the web container and routes `/api` and `/events` to the [Express backend](../apps/backend). The [execution engine](../apps/engine) runs workflows in the background.

1. **Queue the run.** The API [creates a run](../packages/queue/src/enqueue.ts) in PostgreSQL with status `QUEUED`, then submits a snapshot of the workflow to BullMQ in Redis. The browser receives `202 Accepted` and a run ID.
2. **Execute the graph.** The [worker](../apps/engine/src/workers/workflow.ts) marks the run `RUNNING`, rejects cycles and broken connections, and runs reachable nodes in dependency order. A failed action stops downstream steps.
3. **Report progress.** Redis Pub/Sub carries status updates to the [WebSocket server](../apps/backend/src/service/events.ts), which forwards them to the workflow owner. PostgreSQL stores the node results, duration and final status, either `COMPLETED` or `FAILED`.
