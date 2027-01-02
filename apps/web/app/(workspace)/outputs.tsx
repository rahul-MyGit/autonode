import type { Edge } from "@xyflow/react";
import type { Step } from "./canvas";

export type Choice = { path: string; label: string; sample: string | number | boolean };

function samples(node: Step): Record<string, Choice["sample"]> {
    const { fields, webhook, actionType } = node.data;
    if (fields) return Object.fromEntries(fields.map(field => [
        "fields." + field.key, field.type === "email" ? "ada@example.com" : field.type === "number" ? 1 :
            field.type === "checkbox" ? true : field.options?.[0] || field.label
    ]));
    if (webhook) {
        const result: Record<string, Choice["sample"]> = { method: webhook.method };
        for (const key of ["query", "body"] as const) {
            for (const field of webhook[key]) {
                result[key + "." + field.key] = field.type === "number" ? 1 : field.type === "boolean" ? true : "example";
            }
        }
        return result;
    }
    if (node.type === "emailtrigger") return { "emailData.content": "Sample email", "emailData.subject": "Order" };
    if (node.type !== "action") return { timestamp: "2026-01-01T00:00:00Z" };
    switch (actionType) {
        case "EditFields": return Object.fromEntries((node.data.mappings || []).map(item =>
            [item.key, item.transform === "number" ? 1 : item.key]));
        case "EchoNodeType": return { message: "Hello", label: "Echo" };
        case "TelegramNodeType": return { ok: true, "result.message_id": 1 };
        case "ResendNodeType": return { id: "sample-email" };
        case "WhatsAppNodeType": return { sid: "sample-message" };
        case "GmailTrigger": return { from: "ada@example.com", subject: "Order", content: "Sample email" };
        case "WebHookNodeType":
        case "HttpRequest": return { status: 200, content: "Sample response", "data.ok": true };
        default: return { content: "Sample AI response" };
    }
}

export function upstream(id: string, nodes: Step[], edges: Edge[]) {
    const seen = new Set([id]);
    const choices: Choice[] = [];
    for (const target of seen) {
        for (const edge of edges) {
            if (edge.target !== target || seen.has(edge.source)) continue;
            const node = nodes.find(item => item.id === edge.source);
            if (!node) continue;
            seen.add(node.id);
            for (const [key, sample] of Object.entries(samples(node))) {
                choices.push({ path: node.id + "." + key, label: node.data.label + " · " + key, sample });
            }
        }
    }
    return choices;
}

type Props = { choices: Choice[]; name: string; insert: (path: string) => void };

export function OutputPicker({ choices, name, insert }: Props) {
    if (!choices.length) return null;
    return <select aria-label={"Insert output into " + name} value="" onChange={e => insert(e.target.value)}>
        <option value="" disabled>Insert output…</option>
        {choices.map(item => <option key={item.path} value={item.path}>{item.label}</option>)}
    </select>;
}
