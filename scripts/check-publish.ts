import { workflowService } from "../apps/backend/src/service/workflow.service";
import { schedules, workflowQueue } from "@n8n/queue";
import { reserveSubmission } from "../apps/backend/src/service/submission";
import { formService, resolveForm } from "../apps/backend/src/service/form.service";
import assert from "node:assert/strict";
import { prisma } from "@n8n/db";
import { publishService } from "../apps/backend/src/service/publish.service";

const user = await prisma.user.create({ data: { email: crypto.randomUUID() + "@example.test" } });
const position = { x: 0, y: 0 };
const fields = [{ id: "1", key: "email", type: "email", label: "Email", required: true }];
const form = { id: "form", type: "formtrigger", position, data: { label: "Contact", fields, metadata: { secret: true } } };
const echo = { id: "echo", type: "action", position, data: {
    label: "Echo", actionType: "EchoNodeType", parameters: { message: "{{previousNode.fields.email}}" }
} };
const edge = { id: "edge", source: "form", target: "echo", animated: true };
const { id } = await prisma.workflow.create({ data: {
    name: "Contact", active: true, userId: user.id, nodes: [form, echo], edges: [edge], tags: []
} });
const publish = () => publishService.publish(id, user.id);

try {
    await assert.rejects(publishService.publish(id, -1));
    assert.equal((await publish()).number, 1);
    const link = await prisma.publicLink.findFirstOrThrow({ where: { workflowId: id }, include: { version: true } });
    assert(!JSON.stringify(link.version.snapshot).includes("secret"));

    const broken = { ...echo.data, parameters: { message: "{{form.fields.missing}}" } };
    const foreign = { ...echo.data, actionType: "TelegramNodeType", credentialId: "missing", parameters: { chatId: "1", message: "Hi" } };
    const nested = { ...echo.data, parameters: { message: "{{form.fields.email.}}" } };
    for (const data of [broken, nested, foreign]) {
        await prisma.workflow.update({ where: { id }, data: { nodes: [form, { ...echo, data }] } });
        await assert.rejects(publish());
    }
    assert.equal(await prisma.workflowVersion.count({ where: { workflowId: id } }), 1);
    await prisma.workflow.update({ where: { id }, data: { nodes: [form, echo] } });
    assert.equal((await publish()).number, 2);
    const live = await prisma.publicLink.findUniqueOrThrow({ where: { token: link.token } });
    assert.notEqual(live.versionId, link.versionId);
    await assert.rejects(publishService.links(id, -1));
    await assert.rejects(publishService.rotate(id, -1, live.id));
    await assert.rejects(publishService.unpublish(id, -1));
    assert.equal((await publishService.links(id, user.id)).changed, false);
    const rotated = await publishService.rotate(id, user.id, live.id);
    assert.notEqual(rotated.token, live.token);
    await assert.rejects(formService.definition(live.token));
    const { submissionId, ...definition } = await formService.definition(rotated.token);
    await assert.rejects(formService.submit(rotated.token, 1, submissionId, {}), /Reload/);
    const errors = await formService.submit(rotated.token, 2, submissionId, { email: "invalid" });
    assert(errors?.email);
    assert.equal(await prisma.workflowExecution.count({ where: { workflowId: id } }), 0);
    const current = await resolveForm(rotated.token);
    const attempts = await Promise.all([1, 2, 3].map(() => reserveSubmission(current, submissionId)));
    assert.equal(attempts.filter(item => item.created).length, 1);
    assert.equal(new Set(attempts.map(item => item.run.id)).size, 1);
    assert.deepEqual(JSON.parse(JSON.stringify(definition)), { title: "Contact", fields, version: 2 });
    const url = "http://127.0.0.1:" + process.env.PORT + "/api/v1/f/" + rotated.token;
    const body = JSON.stringify({ version: 2, submissionId: crypto.randomUUID(), fields: { email: "user@example.com" } });
    const submit = () => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body });
    for (const response of await Promise.all([submit(), submit()])) {
        assert.equal(response.status, 202);
        assert.equal((await response.json()).data, null);
    }
    const where = { workflowId: id, submissionId: JSON.parse(body).submissionId };
    assert.equal(await prisma.workflowExecution.count({ where }), 1);
    for (let i = 0; i < 50; i++) {
        if (await prisma.workflowExecution.count({ where: { ...where, status: "COMPLETED" } })) break;
        await Bun.sleep(100);
    }
    const run = await prisma.workflowExecution.findFirstOrThrow({ where });
    assert.equal(run.status, "COMPLETED");
    assert.equal(run.versionId, live.versionId);
    assert(JSON.stringify(run.nodeResults).includes("user@example.com"));
    await publishService.unpublish(id, user.id);
    await assert.rejects(formService.definition(rotated.token));
    assert.deepEqual((await publishService.links(id, user.id)).links, []);
    assert.equal((await publish()).number, 3);
    const latest = await prisma.publicLink.findFirstOrThrow({ where: { workflowId: id, revokedAt: null } });
    await assert.rejects(prisma.workflowVersion.update({
        where: { id: latest.versionId }, data: { snapshot: {} }
    }), /immutable/);

    const sample = {
        workflowId: id, userId: user.id, workflowName: "Contact", triggeredBy: "form",
        status: "COMPLETED" as const, versionId: latest.versionId, nodeResults: []
    };
    await prisma.workflowExecution.createMany({ data: Array.from({ length: 1000 }, () => sample) });
    const quota = await fetch("http://127.0.0.1:" + process.env.PORT + "/api/v1/f/" + latest.token, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version: 3, submissionId: crypto.randomUUID(), fields: { email: "quota@example.com" } })
    });
    assert.equal(quota.status, 429);
    assert.match((await quota.json()).message, /daily limit/);

    const draft = { name: "Contact", nodes: [form, echo], edges: [edge] };
    await workflowService.updateWorkflowById(id, user.id, { ...draft, active: false });
    await assert.rejects(formService.definition(latest.token));
    await workflowService.updateWorkflowById(id, user.id, { ...draft, active: true });
    await assert.rejects(formService.definition(latest.token));
    await publish();
    const restored = await prisma.publicLink.findFirstOrThrow({ where: { workflowId: id, revokedAt: null } });
    await workflowService.deleteWorkflowById(id, user.id);
    await assert.rejects(formService.definition(restored.token));
    assert.equal(await prisma.workflowVersion.count({ where: { workflowId: id } }), 4);
    console.log("Publishing passed");
} finally {
    await prisma.workflow.delete({ where: { id } });
    await prisma.user.delete({ where: { id: user.id } });
    await Promise.all([workflowQueue.close(), schedules.close(), prisma.$disconnect()]);
}
