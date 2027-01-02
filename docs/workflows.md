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

## Receive a webhook

1. Choose **Add trigger → webhook** and select GET, POST, PUT, PATCH or DELETE.
2. Add the query and JSON body fields you expect. GET only accepts query fields. With **Reject extra fields** off, the API strips undeclared keys.
3. Connect Echo. For a string body field called `item`, use `{{previousNode.body.item}}`. Query fields use `{{previousNode.query.count}}`.
4. Save the draft and click **Create test URL**. Run the copied curl command, then click **Inspect request**. Test links expire after 10 minutes and use sample results for external actions.
5. Turn on **Active**, save, then **Publish workflow**. Copy the live URL. Draft edits stay private until you republish.

### Authentication

Public links work for anyone with the URL. For shared or signed calls, save a **Webhook** credential in the dashboard and select it on the trigger. Set `WEBHOOK_SECRET` in your terminal before running the copied sample.

- **Shared header** checks `X-Webhook-Key`.
- **Signed** checks `X-Webhook-Timestamp` (Unix seconds within five minutes) and `X-Webhook-Signature` (hex HMAC-SHA256). Sign the timestamp, uppercase method, exact path with query string, UUID from `Idempotency-Key` and raw body bytes, separated by single newlines. Include the last separator for an empty body.

Only content type and user agent pass through as headers. Use sample data for tests. Execution history stores validated input.

### Responses and retries

Expect `202` with a receipt. Send the same UUID in `Idempotency-Key` when retrying a request on the same link. Signed requests require this header. Other requests get a generated ID if omitted.

For a synchronous reply, add **Respond to webhook** after an action. Choose 200 or 201, select fields from the preceding output and set a wait of up to 3,000 ms. A timeout or duplicate returns the receipt without starting another run.

Existing V1 GET and POST links keep their original behavior. Their `webhookPayload` and `queryParams` template names also work on new webhooks.

## Map fields and connect accounts

Select an action and use **Insert output** to add a value from an earlier step. References use node IDs, so labels can change. **Edit Fields** lets you keep selected inputs, rename them and transform text or numbers. Its JSON preview uses sample data.

For example, send a form’s Issue field to an AI prompt, then insert the AI step’s `content` into a Telegram message. Keep the destination chat ID fixed. Select an existing credential or choose **New credential** in the node settings. Use **Test connection** for an explicit provider check.

For **HTTP Request**, enter the credential’s exact HTTPS origin, such as `https://api.example.com`. Use `Authorization` for bearer tokens or a header such as `X-API-Key` for a raw key. The URL stays fixed. Query and body accept JSON with quoted templates. Redirects are rejected. The connection check sends a GET to the configured URL, so choose a safe read endpoint.

Open **Call limit** on a saved workflow to cap live AI, messaging and authenticated HTTP attempts per time window. Blank means unlimited. Zero blocks calls. The cap applies immediately across runs. A provider failure still consumes the reserved attempt. Previews and manual connection checks are excluded.

## Other triggers and integrations

**Run** starts the manual trigger. Save and activate a workflow to enable its schedule, webhook or Gmail trigger.

| Trigger | When it runs | Example input for the next action |
| --- | --- | --- |
| Manual | Click **Run** | `{{previousNode.timestamp}}` |
| Schedule | A UTC cron expression matches | `{{previousNode.timestamp}}` |
| Webhook | A request matches the published rules or a legacy GET/POST URL | `{{previousNode.webhookPayload.body}}` for a JSON field named `body` |
| Gmail | The inbox poll finds new mail, once per minute | `{{previousNode.emailData.content}}` |

Drag between node handles to create branches. Use `{{node-id.field}}` to reference a specific upstream node. Published workflows require one incoming connection per action and fixed destinations. For other workflows with multiple parents, `previousNode` uses the first matching incoming edge.

**Actions** include Echo, Read Gmail, Telegram, WhatsApp via Twilio, Resend, OpenAI, OpenRouter, Gemini and outbound HTTP requests. AI actions require a model ID and prompt. **Call webhook** accepts public HTTP(S) URLs. Published workflows exclude custom headers.

**Credentials** belong in the dashboard’s **Credentials** tab. Choose a saved credential in the editor. Re-enter any legacy plaintext credentials.

For Google sign-in, configure a web OAuth client and set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `GOOGLE_REDIRECT_URI`. Register the exact callback URL from [`.env.example`](../.env.example) and enable the Gmail API for inbox access.
