import assert from "node:assert/strict";
import { prisma } from "@n8n/db";
import { refreshSchedules, schedules, workflowQueue } from "@n8n/queue";

const user = await prisma.user.create({ data: { email: crypto.randomUUID() + "@example.test" } });
const node = (type: string) => ({
    id: type, type, position: { x: 0, y: 0 },
    data: { label: type, cronExpression: "*/2 * * * * *", actionType: "EchoNodeType" }
});
const workflow = await prisma.workflow.create({ data: {
    userId: user.id, name: "Triggers", active: true, tags: [],
    nodes: ["webhooktrigger", "scheduletrigger", "action"].map(node),
    edges: ["webhooktrigger", "scheduletrigger"].map(source => ({ id: source, source, target: "action", animated: true }))
} });
const url = "http://127.0.0.1:" + process.env.PORT + "/api/v1/webhook/" + workflow.id + "/webhooktrigger";
const where = { id: workflow.id };
try {
    await refreshSchedules(workflow.id);
    await refreshSchedules(workflow.id);
    assert.equal((await schedules.getJobSchedulers()).filter(s => s.key === workflow.id + "-scheduletrigger").length, 1);
    assert.equal((await fetch(url)).status, 202);
    assert.equal((await fetch(url, { method: "POST" })).status, 202);
    await Bun.sleep(3800);
    const runs = await prisma.workflowExecution.findMany({ where: { workflowId: workflow.id } });
    for (const type of ["schedule", "webhook"]) {
        assert(runs.some(run => run.triggeredBy === type && run.status === "COMPLETED" && run.nodeResults.length === 2), type);
    }
    await prisma.workflow.update({ where, data: { active: false } });
    await refreshSchedules(workflow.id);
    assert.equal((await fetch(url)).status, 404);
    assert(!await schedules.getJobScheduler(workflow.id + "-scheduletrigger"));
    console.log("Webhook, cron and deactivation passed");
} finally {
    await schedules.removeJobScheduler(workflow.id + "-scheduletrigger");
    await schedules.close();
    await workflowQueue.close();
    await prisma.workflow.delete({ where });
    await prisma.user.delete({ where: { id: user.id } });
    await prisma.$disconnect();
}
