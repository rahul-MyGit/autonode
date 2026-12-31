import assert from "node:assert/strict";
import { spyOn } from "bun:test";
import * as http from "undici/index.js";
import { getUsage, prisma, reserveCall } from "@n8n/db";
import type { NodeData, WorkflowExecutionData } from "@n8n/zod";
import { credentialService } from "../apps/backend/src/service/credential.service";
import { testConnection } from "../apps/backend/src/service/connection.service";
import { workflowService } from "../apps/backend/src/service/workflow.service";
import { Workflow } from "../apps/engine/src/workers/workflow";

const owner = await prisma.user.create({ data: { email: crypto.randomUUID() + "@example.test" } });
const other = await prisma.user.create({ data: { email: crypto.randomUUID() + "@example.test" } });
const userId = owner.id;
const { id } = await prisma.workflow.create({ data: { name: "Support", active: true, userId, nodes: [], edges: [], tags: [] } });
const secret = "private-" + crypto.randomUUID();
const origin = "https://1.1.1.1";
const position = { x: 0, y: 0 };

async function save(application: string, data: object) {
    return credentialService.save(userId, { application, name: application, data });
}

function workflow(triggerBy: "form" | "webhook", nodes: NodeData[], mode: "live" | "preview" = "live") {
    const edges = nodes.slice(1).map((node, i) => ({ id: node.id, source: nodes[i]!.id, target: node.id }));
    const job: WorkflowExecutionData = {
        userId, mode, triggerBy, versionId: 1, executionJobId: crypto.randomUUID(),
        triggerData: { nodeId: "start", fields: { issue: "Order missing" }, body: { order: "123" } },
        workflow: { id, name: "Support", nodes, edges, active: true }
    };
    assert(!JSON.stringify(job).includes(secret));
    return new Workflow(job);
}

const fetchMock = spyOn(globalThis, "fetch").mockImplementation(async (url, options) => {
    if (String(url).includes("api.openai.com")) {
        assert.equal(new Headers(options?.headers).get("Authorization"), "Bearer " + secret);
        assert.match(String(options?.body), /Order missing/);
        return Response.json({ choices: [{ message: { content: "Summary " + secret } }] });
    }
    assert.equal(String(url), "https://api.telegram.org/bot" + secret + "/sendMessage");
    assert.equal(JSON.parse(String(options?.body)).text, "Summary [redacted]");
    return Response.json({ ok: true, echoed: secret });
});

const mock = spyOn(http, "request").mockResolvedValue({
    statusCode: 200, headers: { "content-type": "application/json" },
    body: { text: async () => JSON.stringify({ received: secret }) }
} as unknown as Awaited<ReturnType<typeof http.request>>);

try {
    const ai = await save("OpenAI", { apiKey: secret });
    const bot = await save("Telegram", { botToken: secret });
    const token = await save("HTTP", { origin, header: "X-Api-Key", secret });
    assert(!JSON.stringify(await credentialService.list(userId)).includes(secret));
    await assert.rejects(testConnection(other.id, token.id));
    await assert.rejects(testConnection(userId, token.id, "https://another.example"));
    assert.equal(mock.mock.calls.length, 0);
    await testConnection(userId, token.id, origin + "/health");
    assert.equal(mock.mock.calls[0]?.[1]?.method, "GET");

    await workflowService.usage(id, userId, { limit: 3, minutes: 60 });
    await assert.rejects(workflowService.usage(id, other.id, { limit: null, minutes: 1 }));
    const form = workflow("form", [
        { id: "start", position, type: "formtrigger", data: { fields: [
            { id: "issue", type: "text", label: "Issue", key: "issue", required: true }
        ] } },
        { id: "ai", position, type: "action", data: { actionType: "openAiNodeType", credentialId: ai.id,
            parameters: { model: "test", prompt: "{{start.fields.issue}}" } } },
        { id: "notify", position, type: "action", data: { actionType: "TelegramNodeType", credentialId: bot.id,
            parameters: { chatId: "123", message: "{{ai.content}}" } } }
    ]);
    await form.executeInOrder();
    assert.equal(fetchMock.mock.calls.length, 2);
    assert(!JSON.stringify(form.results).includes(secret));

    const hook: NodeData = { id: "start", position, type: "webhooktrigger", data: {} };
    const request = (credentialId: string): NodeData => ({
        id: "http", position, type: "action", data: { actionType: "HttpRequest", credentialId, parameters: {
            method: "POST", url: origin + "/order", timeoutMs: "5000",
            query: '{"ref":"{{start.body.order}}"}', body: '{"id":"{{previousNode.body.order}}"}'
        } }
    });
    const run = () => workflow("webhook", [hook, request(token.id)]);
    await workflow("webhook", [hook, request(token.id)], "preview").executeInOrder();
    await assert.rejects(workflow("webhook", [hook, request(bot.id)]).executeInOrder(), /credential unavailable/);
    const foreign = await credentialService.save(other.id, { application: "HTTP", name: "Other", data: { origin, header: "X-Key", secret } });
    await assert.rejects(workflow("webhook", [hook, request(foreign.id)]).executeInOrder(), /credential unavailable/);
    const live = run();
    await live.executeInOrder();
    assert(!JSON.stringify(live.results).includes(secret));
    const [target, options] = mock.mock.calls[1]!;
    assert.equal(String(target), origin + "/order?ref=123");
    assert.equal(options?.body, '{"id":"123"}');
    assert.equal(new Headers(options?.headers as HeadersInit).get("X-Api-Key"), secret);
    assert.equal((await getUsage(id, userId)).used, 3);
    await assert.rejects(run().executeInOrder(), /Call limit reached/);
    assert.equal(mock.mock.calls.length, 2);
    const replacement = { origin, header: "Authorization", secret: "replacement-secret" };
    const updated = await credentialService.save(userId, { name: "Rotated", application: "HTTP", data: replacement }, token.id);
    assert(!JSON.stringify(updated).includes(replacement.secret));
    await testConnection(userId, token.id);
    const rotated = new Headers(mock.mock.calls[2]?.[1]?.headers as HeadersInit);
    assert.equal(rotated.get("authorization"), "Bearer " + replacement.secret);
    assert.equal(rotated.get("X-Api-Key"), null);
    await credentialService.remove(userId, token.id);
    await assert.rejects(run().executeInOrder(), /credential unavailable/);

    await prisma.workflow.update({ where: { id }, data: { callsSince: new Date(0), callLimit: 1 } });
    const results = await Promise.allSettled([reserveCall(id, userId), reserveCall(id, userId)]);
    assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
    assert.equal((await getUsage(id, userId)).used, 1);
    console.log("Provider workflows and limits passed");
} catch (error) {
    console.error(error);
    process.exitCode = 1;
} finally {
    mock.mockRestore();
    fetchMock.mockRestore();
    await prisma.workflow.delete({ where: { id } });
    await prisma.user.deleteMany({ where: { id: { in: [userId, other.id] } } });
    await prisma.$disconnect();
    process.exit(process.exitCode || 0);
}
