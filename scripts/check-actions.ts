import assert from "node:assert/strict";
import { encrypt, prisma } from "@n8n/db";
import { Workflow } from "../apps/engine/src/workers/workflow";
import type { NodeData } from "@n8n/zod";

const user = await prisma.user.create({ data: { email: crypto.randomUUID() + "@example.test" } });
const saved = await prisma.workflow.create({ data: {
    userId: user.id, active: true, name: "Integration", tags: [], nodes: [], edges: []
} });
const position = { x: 0, y: 0 };
const calls: string[] = [];
const original = globalThis.fetch;

async function action(application: string, actionType: string, parameters: Record<string, string>) {
    const credential = await prisma.credentails.create({
        data: {
            application, userId: user.id, createdAt: new Date(),
            data: encrypt({ apiKey: "mock", botToken: "mock", fromNumber: "+123", refreshToken: "mock" })
        }
    });
    return { id: application, type: "action", position, data: { actionType, parameters, credentialId: credential.id } };
}

async function run(type: "webhook" | "schedule" | "manual", actions: NodeData[]) {
    const nodes = [{ id: "start", type: type + "trigger", position, data: {} }, ...actions];
    const edges = actions.map((node, i) => ({ id: node.id, source: nodes[i]!.id, target: node.id }));
    const workflow = new Workflow({
        executionJobId: crypto.randomUUID(), userId: user.id, triggerBy: type,
        triggerData: { webhookPayload: { body: "inbound" } },
        workflow: { id: saved.id, name: "Integration", nodes, edges, active: true }
    });
    if (actions[0]?.id === "broken") {
        await assert.rejects(workflow.executeInOrder(), /Missing output/);
        assert.equal(workflow.results.length, 2);
        assert.equal(workflow.results[1]?.nodeId, "broken");
        return;
    }
    await workflow.executeInOrder();
    assert.equal(workflow.results.length, nodes.length);
}

globalThis.fetch = Object.assign(async (url: string, options: RequestInit) => {
    const host = new URL(url).hostname;
    calls.push(host);
    const body = String(options.body);
    switch (host) {
        case "api.openai.com":
            assert.match(body, /inbound/);
            return Response.json({ choices: [{ message: { content: "summary" } }] });
        case "api.telegram.org":
            assert.match(body, /summary/);
            break;
        case "api.resend.com":
            assert.match(body, /scheduled/);
            break;
        case "oauth2.googleapis.com":
            return Response.json({ access_token: "mock" });
        case "gmail.googleapis.com":
            return Response.json({ messages: [{ id: "a" }], payload: {}, snippet: "mail" });
        case "api.twilio.com":
            assert.match(body, /Body=mail/);
            break;
        default: throw new Error("Unexpected provider");
    }
    return Response.json({ ok: true });
}, { preconnect: original.preconnect }) as typeof fetch;

try {
    await run("webhook", [
        await action("OpenAI", "openAiNodeType", { prompt: "{{previousNode.webhookPayload.body}}", model: "test" }),
        await action("Telegram", "TelegramNodeType", { message: "{{previousNode.content}}" })
    ]);
    await run("schedule", [await action("Resend", "ResendNodeType", { subject: "scheduled" })]);
    await run("manual", [
        await action("Gmail", "GmailTrigger", {}),
        await action("WhatsApp", "WhatsAppNodeType", { to: "+456", message: "{{previousNode.content}}" })
    ]);
    const broken = {
        id: "broken", type: "action", position,
        data: { actionType: "EchoNodeType", parameters: { message: "{{missing.field}}" } }
    };
    await run("manual", [broken, { ...broken, id: "unreachable" }]);
    assert.equal(calls.length, 7);
    console.log("Mock provider chains passed");
} catch (error) {
    console.error(error);
    process.exitCode = 1;
} finally {
    globalThis.fetch = original;
    await prisma.workflow.delete({ where: { id: saved.id } });
    await prisma.user.delete({ where: { id: user.id } });
    await prisma.$disconnect();
    process.exit(process.exitCode || 0);
}
