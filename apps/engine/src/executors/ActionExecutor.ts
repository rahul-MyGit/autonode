import { authenticatedRequest } from "@n8n/http";
import { editFields, prepareRequest, responseSchema } from "@n8n/zod";
import { inbox } from "../services/gmail";
import { loadCredential, reserveCall } from "@n8n/db";
import { callWebhook } from "../services/webhook";
import { redact, sendMessage } from "../services/providers";
import type { NodeData, WorkflowExecutionData } from "@n8n/zod";

export type Output = Record<string, unknown>;

function readOutput(path: string, context: Output) {
    let result: unknown = context;
    for (const key of path.trim().split(".")) {
        if (!result || typeof result !== "object" || !Object.hasOwn(result, key)) {
            throw new Error("Missing output: " + path);
        }
        result = (result as Output)[key];
    }
    return result;
}

export function resolveValue(value: string, context: Output) {
    return value.replace(/{{([^{}]+)}}/g, (_, path: string) => {
        const result = readOutput(path, context);
        return typeof result === "object" ? JSON.stringify(result) : String(result);
    });
}

export class ActionExecutor {
    constructor(private userId: number, private mode: WorkflowExecutionData["mode"] = "live", private workflowId?: number) {}

    private reserve() {
        if (!this.workflowId) throw new Error("Workflow required for paid actions");
        return reserveCall(this.workflowId, this.userId);
    }

    private preview(actionType?: string): Output {
        switch (actionType) {
            case "openAiNodeType":
            case "openRouterNodeType":
            case "geminiNodeType":
                return { sample: true, content: "Sample AI response" };
            case "GmailTrigger":
                return { sample: true, from: "sender@example.com", subject: "Example", content: "Sample email" };
            case "HttpRequest":
                return { sample: true, status: 200, data: { ok: true }, content: "Sample HTTP response" };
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
        if (actionType === "EditFields") {
            return editFields(node.data.mappings || [], path => readOutput(path, context));
        }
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
        if (actionType === "HttpRequest") {
            const request = prepareRequest(parameters, value => resolveValue(value, context));
            if (this.mode === "preview") return this.preview(actionType);
            const credential = await loadCredential(this.userId, node.data.credentialId || "", "HTTP");
            if (credential.origin !== request.url.origin) throw new Error("Credential origin mismatch");
            await this.reserve();
            const response = await authenticatedRequest(request, credential);
            return redact(response, credential.secret!);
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
            if (!this.workflowId) throw new Error("Workflow required for AI calls");
            if (!params.model || !params.prompt) throw new Error("Model and prompt required");
            return askAI({
                userId: this.userId, workflowId: this.workflowId,
                credentialId: node.data.credentialId || "", provider: model, params
            });
        }

        const provider = actionType?.replace(/NodeType$/, "");
        if (!provider || !["Telegram", "WhatsApp", "Resend"].includes(provider)) {
            throw new Error("Unknown action: " + actionType);
        }
        const credentials = await loadCredential(this.userId, node.data.credentialId || "", provider);
        await this.reserve();
        const result = await sendMessage(provider, params, credentials) as Output;
        return redact(result, ...Object.values(credentials));
    }
}
