import assert from "node:assert/strict";
import { prisma } from "@n8n/db";
import { authService } from "../apps/backend/src/service/auth.service";

const users = await Promise.all([1, 2].map(() => prisma.user.create({
    data: { email: crypto.randomUUID() + "@example.test" }
})));
const owner = users[0]!;
const email = { id: "a", key: "email", type: "email", label: "Email", required: true };
const form = {
    id: "contact", type: "formtrigger", position: { x: 0, y: 0 },
    data: { label: "Contact", fields: [email] }
};
const workflow = await prisma.workflow.create({ data: {
    name: "Saved", userId: owner.id, active: false, nodes: [form], edges: [], tags: []
} });
const url = "http://127.0.0.1:" + process.env.PORT + "/api/v1/workflow/preview/" + workflow.id;
const input = { nodeId: form.id, fields: { email: "ada@example.com" } };

function preview(body: object, user = owner) {
    const cookie = "accessToken=" + authService.generateAccessToken(user);
    return fetch(url, { method: "POST", headers: { cookie, "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

try {
    assert.equal((await fetch(url, { method: "POST" })).status, 401);
    assert.equal((await preview(input, users[1]!)).status, 404);
    assert.equal((await preview({ ...input, mode: "live" })).status, 400);
    assert.equal((await preview({ ...input, nodeId: "other" })).status, 400);
    const invalid = await preview({ ...input, fields: { email: "bad" } });
    assert.equal(invalid.status, 400);
    assert.match(await invalid.text(), /email/);
    assert.equal(await prisma.workflowExecution.count({ where: { workflowId: workflow.id } }), 0);

    const draft = { name: "Draft", active: true, nodes: [form], edges: [] };
    const response = await preview({ ...input, draft });
    assert.equal(response.status, 202);
    const { data } = await response.json() as { data: { executionJobId: string } };
    const run = await prisma.workflowExecution.findUniqueOrThrow({ where: { id: data.executionJobId } });
    assert.deepEqual(run.metadata, { mode: "preview", nodeId: "contact" });
    assert.equal(run.workflowName, "Draft");
    const saved = await prisma.workflow.findUniqueOrThrow({ where: { id: workflow.id } });
    assert.equal(saved.name, "Saved");
    assert.equal(saved.active, false);
    for (let i = 0; i < 50; i++) {
        const result = await prisma.workflowExecution.findUniqueOrThrow({ where: { id: run.id } });
        if (result.finishedAt) break;
        await Bun.sleep(100);
    }
    assert.equal((await prisma.workflowExecution.findUniqueOrThrow({ where: { id: run.id } })).status, "COMPLETED");
    console.log("Private form access, validation and draft isolation passed");
} finally {
    await prisma.workflow.delete({ where: { id: workflow.id } });
    await prisma.user.deleteMany({ where: { id: { in: users.map(user => user.id) } } });
    await prisma.$disconnect();
}
