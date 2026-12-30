import { responseSchema } from "@n8n/zod";
import { inbox } from "../services/gmail";
import { loadCredential } from "@n8n/db";
import { callWebhook } from "../services/webhook";
import { sendMessage } from "../services/providers";
import type { NodeData, WorkflowExecutionData } from "@n8n/zod";

export type Output = Record<string, unknown>;

export function resolveValue(value: string, context: Output) {
    return value.replace(/{{([^{}]+)}}/g, (_, path: string) => {
        let result: unknown = context;
        for (const key of path.trim().split(".")) {
            if (!result || typeof result !== "object" || !Object.hasOwn(result, key)) {
                throw new Error("Missing output: " + path);
            }
            result = (result as Output)[key];
        }
        return typeof result === "object" ? JSON.stringify(result) : String(result);
    });
}

export class ActionExecutor {
    constructor(private userId: number, private mode: WorkflowExecutionData["mode"] = "live") {}

    private preview(actionType?: string): Output {
        switch (actionType) {
            case "openAiNodeType":
            case "openRouterNodeType":
            case "geminiNodeType":
                return { sample: true, content: "Sample AI response" };
            case "GmailTrigger":
                return { sample: true, from: "sender@example.com", subject: "Example", content: "Sample email" };
            case "WebHookNodeType":
                return { sample: true, status: 200, data: { ok: true }, content: "Sample webhook response" };
            case "TelegramNodeType":
                return { sample: true, ok: true, result: { message_id: 1 } };
            case "WhatsAppNodeType":
                return { sample: true, sid: "sample-message" };
            case "ResendNodeType":
                return { sample: true, id: "sample-email" };
            default:
                throw new Error("Unsupported preview action");
        }
    }

    async executeAction(node: NodeData, context: Output): Promise<Output> {
        const { actionType, parameters = {} } = node.data;
        if (actionType === "RespondNodeType") {
            const { fields } = responseSchema.parse(parameters);
            const previous = context.previousNode as Output;
            const result: Output = {};
            for (const key of fields) {
                const value = previous[key];
                if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") result[key] = value;
            }
            return result;
        }
        if (actionType === "EchoNodeType") {
            return {
                label: parameters.label || "Echo",
                message: resolveValue(parameters.message || "Hello", context),
                echoedAt: new Date().toISOString()
            };
        }
        const params: Record<string, string> = {};
        for (const [key, value] of Object.entries(parameters)) params[key] = resolveValue(value, context);
        if (this.mode === "preview") return this.preview(actionType);
        if (actionType === "WebHookNodeType") return callWebhook(params);

        if (actionType === "GmailTrigger") {
            const gmail = await loadCredential(this.userId, node.data.credentialId || "", "Gmail");
            const [latest] = await inbox(gmail.refreshToken!);
            return latest || { content: "" };
        }

        const models: Record<string, string> = { openAiNodeType: "OpenAI", openRouterNodeType: "OpenRouter", geminiNodeType: "Gemini" };
        const model = models[actionType || ""];
        if (model) {
            const { askAI } = await import("../workers/ai-worker");
            return askAI({ userId: this.userId, credentialId: node.data.credentialId || "", provider: model, params });
        }

        const provider = actionType?.replace(/NodeType$/, "");
        if (!provider || !["Telegram", "WhatsApp", "Resend"].includes(provider)) {
            throw new Error("Unknown action: " + actionType);
        }
        const credentials = await loadCredential(this.userId, node.data.credentialId || "", provider);
        return await sendMessage(provider, params, credentials) as Output;
    }
}
