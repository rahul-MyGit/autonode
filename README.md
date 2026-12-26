# Autonode

Build workflows in Next.js, run them with BullMQ and inspect node results in the dashboard. Express handles accounts and workflow APIs. PostgreSQL stores workflows, encrypted credentials and execution history. Redis handles queueing, schedules and live events.

## Run locally with Docker Compose

Create a root `.env` from `.env.example`. Generate **a different value for each secret** with `openssl rand -hex 32`. Set POSTGRES_PASSWORD, ACCESS_TOKEN_SECRET, REFRESH_TOKEN_SECRET and CREDENTIAL_KEY. Keep the credential key backed up with your deployment secrets. Losing it makes existing credentials unreadable.

```sh
docker compose up --build -d
docker compose ps
```

Open [localhost:8080](http://localhost:8080). The migration container exits after applying migrations. Nginx routes the browser, API and WebSocket traffic. Run `docker compose down` to stop the stack and retain the database and Redis volumes.

### First workflow

1. Create an account and select **New workflow**. The editor starts with a manual trigger.
2. Add an Echo action with message `hello`. Add another Echo with `{{previousNode.message}}`.
3. Click **Run**. Open **Execution history**, expand the completed run and check both messages.

Select a node before adding an action to connect it automatically. Drag between handles to wire branches. The first connected parent that ran supplies `previousNode`. Use `{{node-id.field}}` for a specific output. A failed step stops the run.

## Triggers and accounts

- **Manual** runs on demand. **Schedule** uses UTC cron. Activate and save workflows to enable automatic triggers.
- **Webhook** accepts GET or POST at the URL shown after saving. Use `{{previousNode.webhookPayload.body}}` for a JSON body field named body. Treat webhook URLs as private. Anyone with the URL can start an active workflow.
- **Gmail** polls the inbox every minute. Use `{{previousNode.emailData.content}}` for the email trigger or `{{previousNode.content}}` after the Read Gmail action.
- Add credentials from the dashboard. The editor supports Telegram, WhatsApp via Twilio, Resend, OpenAI, OpenRouter and Gemini. Supply an available model ID for AI requests. Call webhook accepts public HTTP(S) endpoints and JSON headers.
- For Google, configure a web OAuth client, enable the Gmail API for inbox access and set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_REDIRECT_URI. Register the exact callback URL shown in the environment example. Change its origin alongside WEB_URL for another host.

Use the credential picker for provider keys. Workflow fields, webhook inputs, node outputs and run history may contain sensitive data. Keep the stack private and review retention and access before exposing it publicly. Old plaintext credentials must be re-entered.

## Develop and test

Use Node 22, Bun 1.3.14, PostgreSQL 16, Redis 7 and Chrome. Use a dedicated development database and Redis instance. Export DATABASE_URL, REDIS_URL and the three application secrets in your shell. For native development use WEB_URL=http://localhost:3001 and the API at http://localhost:3003. Set the Google callback to the API origin. If changing the API port, set NEXT_PUBLIC_API_URL before building the web app.

```sh
bun install --frozen-lockfile
(cd packages/db && ../../node_modules/.bin/prisma generate && ../../node_modules/.bin/prisma migrate deploy)
bash scripts/check.sh
bash scripts/integration.sh
```

The checks run engine tests, TypeScript, web lint and the production build. The integration script starts the API, engine and built web app, creates temporary records and exercises Chrome, queues, triggers, WebSockets, access isolation and mocked providers. Run it on disposable services with no other workers. Live provider delivery and Google consent require separate sandbox accounts.

For interactive development run these commands in separate terminals with the same environment.

```sh
bun --cwd apps/backend dev
bun --cwd apps/engine dev
bun --cwd apps/web dev
```

## Monitoring

Set GRAFANA_PASSWORD, then start the optional stack.

```sh
docker compose -f compose.yaml -f docker/compose.monitoring.yml up -d
```

Open [Grafana](http://localhost:53010) as admin. The Autonode dashboard shows run rates and API latency. Use Explore to query Loki by service and Jaeger by trace. Prometheus scrapes the backend on port 3003 and the engine on 9464 inside Compose. The default local Loki and Jaeger instances are for development.

## Images and TLS

GitHub Actions checks pull requests and builds the three application images. To publish deliberately, run the workflow manually with the publish input enabled. Set REGISTRY_PATH to the lowercase GHCR repository path and IMAGE_TAG to the tested commit SHA. On the host, authenticate with the registry and use the registry overlay.

```sh
docker compose -f compose.yaml -f docker/compose.registry.yml pull
docker compose -f compose.yaml -f docker/compose.registry.yml up -d --no-build
```

For HTTPS, set TLS_DIR to a directory containing fullchain.pem and privkey.pem, configure WEB_URL and the Google callback with the HTTPS origin and append `-f docker/compose.tls.yml` to the Compose file list. The overlay binds port 443. Configure HTTP_PORT and BIND_ADDRESS for the HTTP redirect if needed. Certificate issuance and renewal are managed separately.
