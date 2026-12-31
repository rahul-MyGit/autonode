import { OutputPicker, type Choice } from "./outputs";
import { EditFields } from "./edit-fields";
import { Connection } from "./connection";
import { base } from "../api";
import type { Step } from "./canvas";
import { WebhookSettings } from "./webhook-settings";
import { actions } from "@n8n/zod/actions";

type Props = { node: Step; choices: Choice[]; id?: number; dirty: boolean; update: (data: Step["data"]) => void };

export function Settings({ node, choices, id, dirty, update }: Props) {
    const { data, type } = node;
    const params = data.parameters || {};
    const action = type === "action" ? actions[data.actionType || ""] : undefined;
    const provider = type === "emailtrigger" ? "Gmail"
        : data.webhook && data.webhook.auth !== "public" ? "Webhook" : action?.provider;

    function field(key: string, value: string) {
        update({ ...data, parameters: { ...params, [key]: value } });
    }

    function insert(key: string, path: string) {
        const value = params[key] || "";
        const reference = "{{" + path + "}}";
        if (data.actionType === "HttpRequest" && ["body", "query"].includes(key)) {
            try {
                const json = JSON.parse(value || "{}");
                if (json && typeof json === "object" && !Array.isArray(json)) {
                    const name = path.split(".").at(-1)!;
                    let output = name;
                    for (let i = 2; Object.hasOwn(json, output); i++) output = name + i;
                    field(key, JSON.stringify({ ...json, [output]: reference }, null, 2));
                    return;
                }
            } catch {
                // Keep unfinished JSON intact while editing.
            }
        }
        field(key, value + reference);
    }

    function choose(actionType: string) {
        const label = actions[actionType]!.name;
        const parameters: Record<string, string> = actionType === "RespondNodeType"
            ? { status: "200", fields: "message", waitMs: "1500" } : {};
        if (actionType === "HttpRequest") {
            parameters.method = "GET";
            parameters.timeoutMs = "10000";
        }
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
        {provider && <Connection key={provider} provider={provider} id={data.credentialId}
            url={provider === "HTTP" ? params.url : undefined} select={credentialId => update({ ...data, credentialId })} />}
        {data.actionType === "EditFields" && <EditFields items={data.mappings || []} choices={choices}
            update={mappings => update({ ...data, mappings })} />}
        {data.actionType === "RespondNodeType" && <p>Return selected fields from the preceding action.
            Choose message, label, content, status or ok, separated by commas. Wait up to 3000 ms or use 0 for a receipt.</p>}
        {data.actionType === "HttpRequest" && <p>Use a fixed HTTPS URL. Enter query and body as JSON. Timeout is 100–30000 ms.</p>}
        {action?.fields.map(key => {
            const value = params[key] || "";
            const choicesForField = key === "status" ? ["200", "201"] : key === "method" ? ["POST", "GET", "PUT", "PATCH", "DELETE"] :
                key === "parseMode" ? ["", "HTML", "Markdown", "MarkdownV2"] : null;
            return <div key={key}>
                <label>{key}
                    {choicesForField ? <select value={value || choicesForField[0]} onChange={e => field(key, e.target.value)}>
                        {choicesForField.map(choice => <option key={choice} value={choice}>{choice || "None"}</option>)}
                    </select> : <textarea value={value} placeholder={key === "headers" ? "JSON object" : ""}
                        onChange={e => field(key, e.target.value)} />}
                </label>
                {["prompt", "message", "body", "query", "subject", "html", "text"].includes(key) &&
                    <OutputPicker name={key} choices={choices} insert={path => insert(key, path)} />}
            </div>;
        })}
        <small>Node ID</small><code>{node.id}</code>
    </>;
}
