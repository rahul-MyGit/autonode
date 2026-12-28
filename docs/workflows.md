# Publish a support form

Visitors can submit a form without an account. Only the workflow owner can see the results.

## Build the workflow

1. Open **New workflow** and click **Add form**. Change its label to **Get help**.
2. Keep the default Email field. Use **Add field** twice, then move Name above Email.
3. With the form selected, click **Add action**. Keep **Echo** and set its label to **Echo issue**.

| Label | Output key | Type |
| --- | --- | --- |
| Name | `name` | Text |
| Email | `email` | Email |
| Issue | `issue` | Textarea |

Mark each field **Required**. Use this Echo message to combine the answers.

```text
{{previousNode.fields.name}} / {{previousNode.fields.email}} / {{previousNode.fields.issue}}
```

Labels can change without breaking the message. If you rename an output key, update its references too. Forms also support numbers, select menus and checkboxes.

## Test privately

Select **Get help → Preview form**, enter sample data and click **Run test**. Echo runs normally. External actions return samples, so the preview sends no messages or paid AI requests.

The first preview of a new workflow saves an inactive draft. Test inputs appear in execution history. Later previews use your edits without overwriting the saved workflow.

## Share the link

Set a thank-you message, turn on **Active**, then choose **Save → Publish forms → Copy URL**. Each form gets its own link. Open it in a signed-out browser to try a live submission.

<img src="images/public-form.png" width="420" alt="Get help form filled with Ada Patel, ada@example.com and a missing receipt for order 1042">

The confirmation means the workflow was queued. Open **Execution history** and select **Public form v1** to see whether it completed.

![The owner’s completed run with the sample answers combined into one Echo message](images/form-run.png)

## Manage published forms

| Action | Effect |
| --- | --- |
| Save edits while active | The live form and its actions stay on the published version. |
| Republish | Existing forms keep their URLs. Visitors with an older version open must reload. |
| Rotate link | The old URL for that form stops working immediately. |
| Unpublish | All public form links for the workflow stop working. History remains available. |

Deactivating or deleting the workflow also revokes its links. Reactivating alone leaves them revoked. Publish again and share the new URLs.

## Other triggers and integrations

**Run** starts the manual trigger. Save and activate a workflow to enable its schedule, webhook or Gmail trigger.

| Trigger | When it runs | Example input for the next action |
| --- | --- | --- |
| Manual | Click **Run** | `{{previousNode.timestamp}}` |
| Schedule | A UTC cron expression matches | `{{previousNode.timestamp}}` |
| Webhook | A GET or POST reaches the saved URL | `{{previousNode.webhookPayload.body}}` for a JSON field named `body` |
| Gmail | The inbox poll finds new mail, once per minute | `{{previousNode.emailData.content}}` |

Drag between node handles to create branches. Use `{{node-id.field}}` to reference a specific upstream node. Published workflows require one incoming connection per action and fixed destinations. For other workflows with multiple parents, `previousNode` uses the first matching incoming edge.

**Actions** include Echo, Read Gmail, Telegram, WhatsApp via Twilio, Resend, OpenAI, OpenRouter, Gemini and outbound HTTP requests. AI actions require a model ID and prompt. **Call webhook** accepts public HTTP(S) URLs. Published workflows exclude custom headers.

**Credentials** belong in the dashboard’s **Credentials** tab. Choose a saved credential in the editor. Re-enter any legacy plaintext credentials.

For Google sign-in, configure a web OAuth client and set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `GOOGLE_REDIRECT_URI`. Register the exact callback URL from [`.env.example`](../.env.example) and enable the Gmail API for inbox access.
