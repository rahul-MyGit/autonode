import { useState } from "react";
import { methods, types, type Webhook } from "@n8n/zod/webhook";
import { api, base } from "../api";

function sample(fields: Webhook["body"]) {
    return Object.fromEntries(fields.map(({ key, type }) => [key, type === "number" ? 1 : type === "boolean" ? true : "example"]));
}

function curl(url: string, hook: Webhook) {
    const target = new URL(url);
    for (const [key, value] of Object.entries(sample(hook.query))) target.searchParams.set(key, String(value));
    const body = hook.body.length ? JSON.stringify(sample(hook.body)) : "";
    const lines = ["id=$(uuidgen)"];
    let command = "curl -i -X " + hook.method + " '" + target.href + "' -H \"Idempotency-Key: $id\"";
    if (hook.auth === "header") command += ' -H "X-Webhook-Key: $WEBHOOK_SECRET"';
    if (hook.auth === "signed") {
        lines.push("ts=$(date +%s)");
        const path = target.pathname + target.search;
        lines.push(`sig=$(printf '%s\\n%s\\n%s\\n%s\\n%s' "$ts" '${hook.method}' '${path}' "$id" '${body}' | openssl dgst -sha256 -hmac "$WEBHOOK_SECRET" -binary | xxd -p -c 64)`);
        command += ' -H "X-Webhook-Timestamp: $ts" -H "X-Webhook-Signature: $sig"';
    }
    if (body) command += " -H 'Content-Type: application/json' --data '" + body + "'";
    return [...lines, command].join("\n");
}

export function HookLink({ token, label, hook }: { token: string; label: string; hook: Webhook }) {
    const url = (base || window.location.origin) + "/api/v1/hooks/" + token;
    const [notice, setNotice] = useState("");
    async function copy(text: string) {
        try {
            await navigator.clipboard.writeText(text);
            setNotice("Copied");
        } catch {
            setNotice("Clipboard unavailable. Select the text to copy.");
        }
    }

    return <div className="hook-link">
        <label>{label}<input readOnly value={url} onFocus={e => e.target.select()} /></label>
        <div className="row">
            <button onClick={() => copy(url)}>Copy URL</button>
            <button onClick={() => copy(curl(url, hook))}>Copy curl</button>
        </div>
        {notice && <small>{notice}</small>}
        <details><summary>Sample request</summary>
            {hook.auth !== "public" && <p>Set WEBHOOK_SECRET in your shell first.</p>}
            <textarea readOnly value={curl(url, hook)} />
        </details>
    </div>;
}

type Props = {
    id?: number;
    nodeId: string;
    dirty: boolean;
    hook: Webhook;
    update: (hook: Webhook) => void;
};

export function WebhookSettings({ id, nodeId, dirty, hook, update }: Props) {
    const [test, setTest] = useState<{ id: number; token: string; expiresAt: string }>();
    const [result, setResult] = useState("");
    const [busy, setBusy] = useState(false);

    async function inspect(create: boolean) {
        setBusy(true);
        setResult("");
        try {
            if (create) setTest(await api("/publish/" + id + "/test", "POST", { nodeId }));
            else if (test) {
                const data = await api("/hook-tests/" + test.id);
                setResult(data ? JSON.stringify(data, null, 2) : "Waiting for a request");
            }
        } catch (error) {
            setResult((error as Error).message);
        } finally {
            setBusy(false);
        }
    }

    function rules(key: "query" | "body") {
        const fields = hook[key];
        function change(index: number, changes: Partial<typeof fields[number]>) {
            update({ ...hook, [key]: fields.map((field, i) => i === index ? { ...field, ...changes } : field) });
        }
        return <div className="stack">
            {fields.map((field, index) => <div key={index} className="field-item">
                <label>{key} key<input value={field.key} onChange={e => change(index, { key: e.target.value })} /></label>
                <label>Type<select value={field.type} onChange={e => change(index, { type: e.target.value as typeof field.type })}>
                    {types.map(type => <option key={type}>{type}</option>)}
                </select></label>
                <div className="row">
                    <label className="check"><input type="checkbox" checked={field.required}
                        onChange={e => change(index, { required: e.target.checked })} />Required</label>
                    <button onClick={() => update({ ...hook, [key]: fields.filter(item => item !== field) })}>Remove</button>
                </div>
            </div>)}
            <button disabled={fields.length >= 50} onClick={() => update({ ...hook, [key]: [
                ...fields, { key: "", type: "string", required: true }
            ] })}>Add {key} field</button>
        </div>;
    }

    return <>
        <label>Method<select value={hook.method} onChange={e => {
            const method = e.target.value as Webhook["method"];
            if (method === "GET" && hook.body.length && !confirm("Remove body fields for GET?")) return;
            update({ ...hook, method, body: method === "GET" ? [] : hook.body });
        }}>{methods.map(method => <option key={method}>{method}</option>)}</select></label>
        <label>Authentication<select value={hook.auth} onChange={e => update({ ...hook, auth: e.target.value as Webhook["auth"] })}>
            <option value="public">Public</option><option value="header">Shared header</option><option value="signed">Signed</option>
        </select></label>
        <label className="check"><input type="checkbox" checked={hook.strict}
            onChange={e => update({ ...hook, strict: e.target.checked })} />Reject extra fields</label>
        {rules("query")}
        {hook.method !== "GET" && rules("body")}
        <p>Save first. Test URLs use sample actions and expire after 10 minutes.</p>
        <button disabled={!id || dirty || busy} onClick={() => inspect(true)}>Create test URL</button>
        {test && !dirty && <>
            <HookLink token={test.token} hook={hook} label="Test URL" />
            <button disabled={busy} onClick={() => inspect(false)}>Inspect request</button>
        </>}
        {result && <pre>{result}</pre>}
    </>;
}
