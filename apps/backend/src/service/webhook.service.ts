import { CustomError } from "@n8n/auth";
import { queueRun, workflowQueue } from "@n8n/queue";
import { prisma } from "@n8n/db";
import { parseFields, responseSchema, workflowSchema, type Webhook } from "@n8n/zod";
import { z } from "zod";
import { authenticate, type Incoming } from "./webhook-auth";
import { reserveSubmission } from "./submission";

function validate(hook: Webhook, input: Incoming) {
    if (input.method !== hook.method) throw new CustomError(405, "Expected " + hook.method);
    const query = parseFields(hook.query, input.query, hook.strict, true);
    let json: unknown = {};
    if (input.raw.length) {
        if (hook.method === "GET") throw new CustomError(400, "GET cannot have a body");
        if (input.contentType !== "application/json") throw new CustomError(415, "Expected application/json");
        try {
            json = JSON.parse(input.raw.toString());
        } catch {
            throw new CustomError(400, "Invalid JSON");
        }
    }
    const body = parseFields(hook.body, json, hook.strict);
    return { body, query };
}

async function recordTest(id: number, result: object) {
    const redis = await workflowQueue.client;
    await redis.set("hook-test:" + id, JSON.stringify(result), "EX", 600);
}

export async function testResult(userId: number, id: number) {
    await prisma.publicLink.findFirstOrThrow({
        where: { id, workflow: { userId, deletedAt: null }, revokedAt: null, expiresAt: { gt: new Date() } }
    });
    const redis = await workflowQueue.client;
    return JSON.parse(await redis.get("hook-test:" + id) || "null");
}

function redact(values: Record<string, unknown>) {
    return Object.fromEntries(Object.entries(values).map(([key, value]) =>
        [key, /key|token|secret|password|auth|cookie|signature/i.test(key) ? "[redacted]" : value]
    ));
}

export async function acceptWebhook(token: string, input: Incoming) {
    const link = await prisma.publicLink.findFirst({
        where: { token, revokedAt: null, workflow: { deletedAt: null }, OR: [
            { expiresAt: { gt: new Date() } }, { expiresAt: null, workflow: { active: true } }
        ] },
        include: { version: true, workflow: { select: { userId: true } } }
    });
    if (!link) throw new CustomError(404, "Webhook unavailable");
    const snapshot = workflowSchema.parse(link.version?.snapshot ?? link.draft);
    const node = snapshot.nodes.find(item => item.id === link.nodeId && item.type === "webhooktrigger");
    if (!node?.data.webhook) throw new CustomError(404, "Webhook unavailable");

    const hook = node.data.webhook;
    await authenticate(hook.auth, link.workflow.userId, node.data.credentialId || "", input);
    let parsed;
    try {
        parsed = validate(hook, input);
        if (link.expiresAt) await recordTest(link.id, {
            method: hook.method, body: redact(parsed.body), query: redact(parsed.query)
        });
    } catch (error) {
        if (link.expiresAt && (error instanceof z.ZodError || error instanceof CustomError)) {
            const message = error instanceof z.ZodError
                ? error.issues.map(issue => issue.path.join(".") + " " + issue.code).join(", ")
                : error.message;
            await recordTest(link.id, { error: message });
        }
        throw error;
    }
    const requestId = z.uuid().parse(input.requestId ?? crypto.randomUUID());
    const { body, query } = parsed;
    const { run, created } = await reserveSubmission({ link, snapshot }, requestId, "webhook");
    const receipt = { status: 202, body: { receipt: requestId } };
    if (!created) return receipt;

    const headers = { contentType: input.contentType, userAgent: input.userAgent };
    await queueRun({
        executionJobId: run.id, userId: link.workflow.userId, versionId: link.versionId ?? undefined,
        mode: link.expiresAt ? "preview" : "live", triggerBy: "webhook",
        triggerData: {
            nodeId: node.id, method: hook.method, body, query, headers,
            webhookPayload: body, queryParams: query
        },
        workflow: { ...snapshot, id: link.workflowId }
    });

    const response = snapshot.nodes.find(item =>
        item.data.actionType === "RespondNodeType" && item.data.triggerId === node.id
    );
    if (!response) return receipt;
    const { status, waitMs } = responseSchema.parse(response.data.parameters);
    if (!waitMs) return receipt;
    const output = await Promise.race([
        waitForResponse(run.id, response.id, waitMs),
        Bun.sleep(waitMs).then(() => undefined)
    ]);
    return output ? { status: Number(status), body: output } : receipt;
}

async function waitForResponse(id: string, nodeId: string, waitMs: number) {
    const deadline = Date.now() + waitMs;
    while (Date.now() < deadline) {
        const run = await prisma.workflowExecution.findUnique({
            where: { id }, select: { status: true, nodeResults: true }
        });
        if (!run || run.status === "FAILED") return;
        if (run.status === "COMPLETED") {
            for (const result of run.nodeResults) {
                if (result && typeof result === "object" && !Array.isArray(result) && result.nodeId === nodeId) {
                    return result.output;
                }
            }
            return;
        }
        await Bun.sleep(Math.min(75, Math.max(0, deadline - Date.now())));
    }
}
