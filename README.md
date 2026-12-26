# Autonode

Autonode is a self-hosted workflow automation app. Connect triggers and actions in a visual editor, then watch each step run in real time.

## Quick start

1. Copy [`.env.example`](.env.example) to `.env`.
2. Run `openssl rand -hex 32` four times. Use one value for each of the first four settings. Back up `CREDENTIAL_KEY` so you can recover saved credentials.
3. Start the app with Docker Compose.

```sh
docker compose up --build -d
```

Open [localhost:8080](http://localhost:8080) and create an account.

**Try it without API keys.** Select **New workflow**, add an **Echo** action with the message `hello`, then click **Run**. Open **Execution history** to see the result.

## Architecture

The Express API queues work in Redis using BullMQ. A background worker runs each step and saves the results in PostgreSQL. WebSockets send live updates to the editor.

| API request | Workflow execution |
| :---: | :---: |
| <a href="docs/images/api-request.png"><img src="docs/images/api-request.png" width="270" alt="An HTTP request passes through middleware, routes and a controller to a service that uses Prisma for PostgreSQL and BullMQ for jobs."></a> | <a href="docs/images/workflow-execution.png"><img src="docs/images/workflow-execution.png" width="392" alt="A worker validates the graph, orders and runs nodes, and saves outputs. Invalid graphs and action errors fail the run."></a> |

## Guides

[Triggers and integrations](docs/workflows.md) · [Development and testing](docs/development.md) · [Monitoring and deployment](docs/operations.md)
