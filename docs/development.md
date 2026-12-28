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

The first script runs schema and engine tests, type checks, web lint and a production build. The second starts the app and tests triggers, queues, WebSockets and account isolation. Chrome covers private previews and signed-out submissions, including duplicate clicks and revoked links.

Provider calls use mocks. Live delivery and Google consent require sandbox accounts.

## How a run works

Nginx serves the [Next.js editor](../apps/web) through the web container and routes `/api` and `/events` to the [Express backend](../apps/backend). The [execution engine](../apps/engine) runs workflows in the background.

### From draft to public run

![Publishing saves a snapshot. A valid submission reserves a run, queues the snapshot and sends results to the owner’s history.](images/publishing.png)

[Editable diagram (.excalidraw)](images/publishing.excalidraw) · [Publishing service](../apps/backend/src/service/publish.service.ts) · [Submission service](../apps/backend/src/service/form.service.ts)

| Request | What happens |
| --- | --- |
| Owner publishes | A transaction creates an immutable workflow version and updates the form links. Credentials stay in the credential store. |
| Visitor opens `/f/{token}` | `GET /api/v1/f/{token}` returns the form definition, version number and a submission ID. |
| Visitor submits | `POST /api/v1/f/{token}` accepts `version`, `submissionId` and `fields`. The API validates the published fields and reserves one run per link and submission ID. |
| API accepts the job | BullMQ queues the published snapshot in Redis. The visitor receives `202 Accepted` without a run ID or results. |

The [worker](../apps/engine/src/workers/workflow.ts) runs the selected trigger’s reachable nodes in dependency order. PostgreSQL stores each step’s output and the final status. Redis Pub/Sub carries progress to the [WebSocket server](../apps/backend/src/service/events.ts), which sends updates to the owner.

### API and worker details

| API request | Workflow execution |
| :---: | :---: |
| <a href="images/api-request.png"><img src="images/api-request.png" width="270" alt="An HTTP request passes through middleware, routes and a controller to a service that uses Prisma for PostgreSQL and BullMQ for jobs."></a> | <a href="images/workflow-execution.png"><img src="images/workflow-execution.png" width="392" alt="A worker validates the graph, orders and runs nodes, and saves outputs. Invalid graphs and action errors fail the run."></a> |
