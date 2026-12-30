import { useEffect, useState } from "react";
import { api, base, type Credential } from "../api";
import type { Step } from "./canvas";
import { WebhookSettings } from "./webhook-settings";
import { actions } from "@n8n/zod/actions";

type Props = { node: Step; id?: number; dirty: boolean; update: (data: Step["data"]) => void };

export function Settings({ node, id, dirty, update }: Props) {
    const { data, type } = node;
    const params = data.parameters || {};
    const action = type === "action" ? actions[data.actionType || ""] : undefined;
    const provider = type === "emailtrigger" ? "Gmail"
        : data.webhook && data.webhook.auth !== "public" ? "Webhook" : action?.provider;
    const [credentials, setCredentials] = useState<Credential[]>([]);
    const [error, setError] = useState("");

    useEffect(() => {
        api<Credential[]>("/cred/all").then(setCredentials).catch(error => setError(error.message));
    }, []);

    function field(key: string, value: string) {
        update({ ...data, parameters: { ...params, [key]: value } });
    }

    function choose(actionType: string) {
        const label = actions[actionType]!.name;
        const parameters: Record<string, string> = actionType === "RespondNodeType"
            ? { status: "200", fields: "message", waitMs: "1500" } : {};
        update({ actionType, label, parameters });
    }

    return <>
        {type === "action" && <label>Action<select value={data.actionType} onChange={e => choose(e.target.value)}>
            {Object.entries(actions).map(([key, item]) => <option key={key} value={key}>{item.name}</option>)}
        </select></label>}
        <label>Label<input value={data.label} onChange={e => update({ ...data, label: e.target.value })} /></label>
        {type === "formtrigger" && <label>Thank-you message<input maxLength={300}
            value={data.thankYou || ""} placeholder="Thank you for your response."
            onChange={e => update({ ...data, thankYou: e.target.value })} /></label>}
        {type === "scheduletrigger" && <>
            <label>Cron schedule (UTC)<input list="presets" placeholder="0 9 * * *" value={data.cronExpression || ""}
                onChange={e => update({ ...data, cronExpression: e.target.value })} /></label>
            <datalist id="presets">
                <option value="* * * * *">Every minute</option>
                <option value="0 * * * *">Hourly</option>
                <option value="0 9 * * 1-5">Weekdays at 09:00</option>
            </datalist>
        </>}
        {type === "webhooktrigger" && data.webhook && <WebhookSettings id={id} nodeId={node.id}
            dirty={dirty} hook={data.webhook} update={webhook => update({ ...data, webhook })} />}
        {type === "webhooktrigger" && !data.webhook && <>
            <label>Method<select value={params.method || ""} onChange={e => field("method", e.target.value)}>
                <option value="">GET and POST</option><option>GET</option><option>POST</option>
            </select></label>
            <label>Webhook URL<textarea readOnly value={id
                ? (base || window.location.origin) + "/api/v1/webhook/" + id + "/" + node.id
                : "Save to generate a URL"} /></label>
        </>}
        {provider && <label>Credential<select value={data.credentialId || ""}
            onChange={e => update({ ...data, credentialId: e.target.value })}>
            <option value="">Choose {provider} account</option>
            {credentials.filter(item => item.application === provider).map(item =>
                <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>}
        {provider && <a target="_blank" rel="noreferrer" href="/dashboard?tab=credentials">Manage credentials ↗</a>}
        {data.actionType === "RespondNodeType" && <p>Return selected fields from the preceding action.
            Choose message, label, content, status or ok, separated by commas. Wait up to 3000 ms or use 0 for a receipt.</p>}
        {action?.fields.map(key => {
            const value = params[key] || "";
            const choices = key === "status" ? ["200", "201"] : key === "method" ? ["POST", "GET", "PUT", "PATCH", "DELETE"] :
                key === "parseMode" ? ["", "HTML", "Markdown", "MarkdownV2"] : null;
            return <label key={key}>{key}
                {choices ? <select value={value || choices[0]} onChange={e => field(key, e.target.value)}>
                    {choices.map(choice => <option key={choice} value={choice}>{choice || "None"}</option>)}
                </select> : <textarea value={value} placeholder={key === "headers" ? "JSON object" : ""}
                    onChange={e => field(key, e.target.value)} />}
                {["prompt", "message", "body", "html"].includes(key) &&
                    <button type="button" onClick={() => field(key, "{{previousNode.content}}")}>Use previous content</button>}
            </label>;
        })}
        {action && <p>Use <code>{"{{previousNode.body.item}}"}</code> for a webhook body field.</p>}
        {action && <p>Use <code>{"{{previousNode.fields.email}}"}</code> for a form’s email field.</p>}
        {action && <p>Insert an output with <code>{"{{previousNode.message}}"}</code> or use a node ID.</p>}
        <small>Node ID</small><code>{node.id}</code>
        {error && <p role="alert">{error}</p>}
    </>;
}
