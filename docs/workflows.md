# Triggers and integrations

Save and activate a workflow to enable automatic triggers.

| Trigger | When it runs | Example input for the next action |
| --- | --- | --- |
| Manual | Click **Run** | `{{previousNode.timestamp}}` |
| Schedule | A UTC cron expression matches | `{{previousNode.timestamp}}` |
| Webhook | A GET or POST reaches the saved URL | `{{previousNode.webhookPayload.body}}` for a JSON field named `body` |
| Gmail | The inbox poll finds new mail, once per minute | `{{previousNode.emailData.content}}` |

Drag between node handles to create branches. When multiple parents have run, `previousNode` uses the first matching incoming edge. Use `{{node-id.field}}` to reference a specific node.

**Actions** include Echo, Read Gmail, Telegram, WhatsApp via Twilio, Resend, OpenAI, OpenRouter, Gemini and outbound HTTP requests. Use `{{previousNode.content}}` after Read Gmail. AI actions require a model ID. **Call webhook** accepts public HTTP(S) URLs and JSON headers.

**Credentials** belong in the dashboard’s **Credentials** tab. Select a saved credential in the editor. Re-enter any legacy plaintext credentials. For Google sign-in, configure a web OAuth client and set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `GOOGLE_REDIRECT_URI`. Register the exact callback URL from [`.env.example`](../.env.example) and enable the Gmail API for inbox access.

**Keep webhook URLs private.** Anyone with the URL can trigger an active workflow. Review access and retention before exposing the stack publicly. Workflow fields, webhook payloads and execution results can contain sensitive data.
