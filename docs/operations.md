# Operations

Run `docker compose ps` to check the services. The migration container exits after applying migrations. Use `docker compose down` to stop the stack and keep its data volumes.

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
