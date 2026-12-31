# Operations

Run `docker compose ps` to check the services. The migration container exits after applying migrations. Use `docker compose down` to stop the stack and keep its data volumes.

## Public forms and webhooks

Use a reachable HTTPS address for visitors. A link copied from `localhost` works only on the same machine. Open the editor through your public hostname before copying the link.

The Compose migration service applies the version, link and submission migrations before the API and worker start. For native deployments, run `prisma migrate deploy` from `packages/db` before restarting both services.

| Limit | Response |
| --- | --- |
| JSON body over 64 KiB | `413` |
| More than 30 submissions per client or 120 per link in one minute | `429` |
| 1,000 public runs (including webhook tests) per owner in the past 24 hours | `429` |
| Form changed since it was opened | `409` — reload the form |
| Unknown or revoked link | `404` |

The [rate limiter](../apps/backend/src/middleware/public.middleware.ts) counts attempts in Redis. The [owner quota](../apps/backend/src/service/submission.ts) counts runs in PostgreSQL. When retrying a submission, reuse its submission ID to avoid a second run.

Anyone with a live form or webhook URL can trigger actions. Keep webhook URLs private. Review who can access logs, backups and execution history, since submissions can contain personal data.

The supplied Nginx configuration skips form and webhook paths in access logs and overwrites `X-Forwarded-For`. Compose sets `TRUST_PROXY=1` for this single proxy. Keep the API behind it and exclude form URLs from any additional proxy logs.

## Monitoring with Grafana, Prometheus, Loki and Jaeger

Set `GRAFANA_PASSWORD` and start the monitoring stack.

```sh
docker compose -f compose.yaml -f docker/compose.monitoring.yml up -d
```

Sign in to [Grafana](http://localhost:53010) as `admin`. The Autonode dashboard shows workflow run rates and API latency. Use **Explore** to query Loki by service and Jaeger by trace. Prometheus scrapes the backend on port 3003 and the engine on 9464. The local Loki and Jaeger instances are for development.

## Container images and HTTPS

[GitHub Actions](../.github/workflows/check.yml) checks pull requests and builds three application images. To publish them, run the workflow manually with `publish` enabled. On the host, authenticate with GitHub Container Registry, set `REGISTRY_PATH` to the lowercase GHCR repository path and set `IMAGE_TAG` to the tested commit SHA.

```sh
docker compose -f compose.yaml -f docker/compose.registry.yml pull
docker compose -f compose.yaml -f docker/compose.registry.yml up -d --no-build
```

For HTTPS, set `TLS_DIR` to the directory containing `fullchain.pem` and `privkey.pem`. Update `WEB_URL` and the Google callback to use the HTTPS origin. Add `-f docker/compose.tls.yml` to the Compose file list to bind port 443. Configure `HTTP_PORT` and `BIND_ADDRESS` for redirects if needed. Manage certificate issuance and renewal separately.
