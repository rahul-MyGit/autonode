import { useEffect, useState } from "react";
import { api, base, type Credential } from "../api";
import type { Step } from "./canvas";

type Action = { name: string; provider?: string; fields: string[] };
const actions: Record<string, Action> = {
    EchoNodeType: { name: "Echo", fields: ["message"] },
    TelegramNodeType: { name: "Telegram", provider: "Telegram", fields: ["chatId", "message", "parseMode"] },
    WhatsAppNodeType: { name: "WhatsApp", provider: "WhatsApp", fields: ["to", "message"] },
    GmailTrigger: { name: "Read Gmail", provider: "Gmail", fields: [] },
    WebHookNodeType: { name: "Call webhook", fields: ["url", "method", "headers", "body"] },
    ResendNodeType: { name: "Resend", provider: "Resend", fields: ["from", "to", "subject", "html", "text", "replyTo"] },
    openAiNodeType: { name: "OpenAI", provider: "OpenAI", fields: ["model", "prompt"] },
    openRouterNodeType: { name: "OpenRouter", provider: "OpenRouter", fields: ["model", "prompt"] },
    geminiNodeType: { name: "Gemini", provider: "Gemini", fields: ["model", "prompt"] }
};

type Props = { node: Step; id?: number; update: (data: Step["data"]) => void };

export function Settings({ node, id, update }: Props) {
    const { data, type } = node;
    const params = data.parameters || {};
    const action = type === "action" ? actions[data.actionType || ""] : undefined;
    const provider = type === "emailtrigger" ? "Gmail" : action?.provider;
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
        update({ actionType, label, parameters: {} });
    }

    return <>
        {type === "action" && <label>Action<select value={data.actionType} onChange={e => choose(e.target.value)}>
            {Object.entries(actions).map(([key, item]) => <option key={key} value={key}>{item.name}</option>)}
        </select></label>}
        <label>Label<input value={data.label} onChange={e => update({ ...data, label: e.target.value })} /></label>
        {type === "scheduletrigger" && <>
            <label>Cron schedule (UTC)<input list="presets" placeholder="0 9 * * *" value={data.cronExpression || ""}
                onChange={e => update({ ...data, cronExpression: e.target.value })} /></label>
            <datalist id="presets">
                <option value="* * * * *">Every minute</option>
                <option value="0 * * * *">Hourly</option>
                <option value="0 9 * * 1-5">Weekdays at 09:00</option>
            </datalist>
        </>}
        {type === "webhooktrigger" && <>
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
        {action?.fields.map(key => {
            const value = params[key] || "";
            const choices = key === "method" ? ["POST", "GET", "PUT", "PATCH", "DELETE"] :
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
        {action && <p>Use <code>{"{{previousNode.fields.email}}"}</code> for a form’s email field.</p>}
        {action && <p>Insert an output with <code>{"{{previousNode.message}}"}</code> or use a node ID.</p>}
        <small>Node ID</small><code>{node.id}</code>
        {error && <p role="alert">{error}</p>}
    </>;
}
