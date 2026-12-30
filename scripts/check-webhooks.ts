import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { schedules, workflowQueue } from "@n8n/queue";
import { prisma } from "@n8n/db";
import { methods, type Webhook } from "@n8n/zod";
import { publishService } from "../apps/backend/src/service/publish.service";
import { credentialService } from "../apps/backend/src/service/credential.service";
import { authService } from "../apps/backend/src/service/auth.service";

const user = await prisma.user.create({ data: { email: crypto.randomUUID() + "@example.test" } });
const secret = crypto.randomUUID();
const credential = await credentialService.save(user.id, { name: "Hook", application: "Webhook", data: { secret } });
const workflow = await prisma.workflow.create({ data: {
    name: "Orders", active: true, userId: user.id, tags: [], nodes: [], edges: []
} });
const api = "http://127.0.0.1:" + process.env.PORT + "/api/v1";
const origin = api + "/hooks/";
const where = { workflowId: workflow.id };
const position = { x: 0, y: 0 };
const field = { key: "item", type: "string", required: true } as const;
const text = JSON.stringify({ item: "book" });
const client = "2001:db8:" + secret.slice(0, 4) + "::1";

async function publish(method: Webhook["method"], auth: Webhook["auth"] = "public", waitMs = "2000") {
    const webhook: Webhook = {
        method, auth, strict: true,
        query: [{ key: "count", type: "number", required: true }],
        body: method === "GET" ? [] : [field, { ...field, key: "password", required: false }]
    };
    const message = method === "GET" ? "{{previousNode.query.count}}" :
        "{{previousNode.body.item}} {{previousNode.webhookPayload.item}} {{previousNode.query.count}}";
    const nodes = [
        { id: "hook", position, type: "webhooktrigger", data: { label: "Orders", webhook, credentialId: credential.id } },
        { id: "echo", position, type: "action", data: { label: "Echo", actionType: "EchoNodeType", parameters: { message } } },
        { id: "reply", position, type: "action", data: {
            label: "Reply", actionType: "RespondNodeType", parameters: { status: "201", fields: "message", waitMs }
        } }
    ];
    const edges = [
        { id: "one", source: "hook", target: "echo", animated: true },
        { id: "two", source: "echo", target: "reply", animated: true }
    ];
    await prisma.workflow.update({ where: { id: workflow.id }, data: { nodes, edges } });
    await publishService.publish(workflow.id, user.id);
    const live = await publishService.links(workflow.id, user.id);
    return origin + live.links[0]!.token + "?count=0";
}

function send(url: string, body = text, headers: Record<string, string> = {}, method = "POST") {
    return fetch(url, { method, body: method === "GET" ? undefined : body, headers: {
        "Content-Type": "application/json", "X-Forwarded-For": client, ...headers
    } });
}

function sign(url: string, id: string, seconds = 0) {
    const timestamp = String(Math.floor(Date.now() / 1000) + seconds);
    const { pathname, search } = new URL(url);
    const payload = [timestamp, "POST", pathname + search, id, text].join("\n");
    return {
        "Idempotency-Key": id, "X-Webhook-Timestamp": timestamp,
        "X-Webhook-Signature": createHmac("sha256", secret).update(payload).digest("hex")
    };
}

try {
    for (const method of methods) {
        const response = await send(await publish(method), text, {}, method);
        assert.equal(response.status, 201);
        assert.deepEqual(await response.json(), { message: method === "GET" ? "0" : "book book 0" });
    }

    const url = await publish("POST");
    const count = () => prisma.workflowExecution.count({ where });
    assert.equal((await send(url, text, {}, "PUT")).status, 405);
    assert.equal((await send(url, text, { "Content-Type": "text/plain" })).status, 415);
    assert.equal((await send(url.split("?")[0]!)).status, 400);
    for (const invalid of ["{", "{}", '{"item":1}', '{"item":"book","extra":true}']) {
        assert.equal((await send(url, invalid)).status, 400);
    }
    assert.equal((await send(api + "/webhook/" + workflow.id + "/hook")).status, 404);
    assert.equal(await count(), 5);

    await publish("POST", "header");
    assert.equal((await send(url)).status, 401);
    assert.equal((await send(url, text, { "X-Webhook-Key": secret })).status, 201);
    await publish("POST", "signed", "100");
    const id = crypto.randomUUID();
    const headers = sign(url, id);
    assert.equal((await send(url, text, sign(url, id, -600))).status, 401);
    assert.equal((await send(url, text + " ", headers)).status, 401);
    assert.equal((await send(url, text, { ...headers, "X-Webhook-Signature": "bad" })).status, 401);
    assert.equal(await count(), 6);
    // Hold the disposable queue while the response deadline passes.
    await workflowQueue.pause();
    try {
        const replies = await Promise.all([send(url, text, headers), send(url, text, headers)]);
        for (const response of replies) {
            assert.equal(response.status, 202);
            assert.deepEqual(await response.json(), { receipt: id });
        }
    } finally {
        await workflowQueue.resume();
    }
    assert.equal(await count(), 7);

    await publish("POST");
    const test = await publishService.testLink(workflow.id, user.id, "hook");
    const target = origin + test.token + "?count=2";
    const inspect = api + "/hook-tests/" + test.id;
    const owner = { headers: { cookie: "accessToken=" + authService.generateAccessToken(user) } };
    assert.equal((await fetch(inspect)).status, 401);
    assert.equal((await send(target, "{}")).status, 400);
    assert.match((await (await fetch(inspect, owner)).json()).data.error, /item/);
    const response = await send(target, JSON.stringify({ item: "book", password: "private" }));
    assert.equal(response.status, 201);
    assert.equal((await (await fetch(inspect, owner)).json()).data.body.password, "[redacted]");
    const preview = await prisma.workflowExecution.findFirstOrThrow({ where: { linkId: test.id } });
    assert.deepEqual(preview.metadata, { mode: "preview", nodeId: "hook" });
    await prisma.publicLink.update({ where: { id: test.id }, data: { expiresAt: new Date(0) } });
    assert.equal((await send(target)).status, 404);
    await publishService.unpublish(workflow.id, user.id);
    assert.equal((await send(url)).status, 404);
    const runs = await prisma.workflowExecution.findMany({ where });
    assert.equal(runs.length, 8);
    assert(!JSON.stringify(runs).includes(secret));
    assert(!JSON.stringify(runs).includes(headers["X-Webhook-Signature"]));
    console.log("Webhook contracts passed");
} finally {
    await prisma.workflow.delete({ where: { id: workflow.id } });
    await prisma.user.delete({ where: { id: user.id } });
    await Promise.all([prisma.$disconnect(), workflowQueue.close(), schedules.close()]);
}
