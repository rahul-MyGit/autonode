# Autonode

Build and run workflows on your own server. Start with a public form, webhook, schedule or Gmail trigger, then connect actions in the visual editor.

![A published support workflow connecting the Get help form to an Echo action](docs/images/form-editor.png)

## Run locally

Copy [`.env.example`](.env.example) to `.env`. Run `openssl rand -hex 32` four times and use a different value for each of the first four settings. Back up `CREDENTIAL_KEY` to keep saved credentials readable.

```sh
docker compose up --build -d
```

Open [localhost:8080](http://localhost:8080) and create an account.

## Try a form without API keys

1. Choose **New workflow → Add form → Add action**.
2. Set the Echo message to `Hello {{previousNode.fields.email}}`.
3. Select the form, click **Preview form**, enter an email and click **Run test**.

[Publish and share a form](docs/workflows.md) · [Architecture and development](docs/development.md) · [Deployment and monitoring](docs/operations.md)
