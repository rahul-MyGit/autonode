import { prisma } from "@n8n/db";
import { enqueueWorkflow, workflowQueue, schedules } from "@n8n/queue";
import assert from "node:assert/strict";

const user = await prisma.user.create({ data: { email: crypto.randomUUID() + "@example.test" } });
const node = (id: string, message?: string) => ({
    id, position: { x: 0, y: 0 }, type: message ? "action" : "manualtrigger",
    data: { label: id, actionType: "EchoNodeType", parameters: { message: message || "" } }
});
const edge = (source: string, target: string) => ({ id: source + target, source, target, animated: true });

try {
    const workflow = await prisma.workflow.create({ data: {
        userId: user.id, name: "Smoke", active: false, tags: [],
        nodes: [node("start"), node("first", "hello"), node("last", "{{previousNode.message}}")],
        edges: [edge("start", "first"), edge("first", "last")]
    } });
    for (const cycle of [false, true]) {
        if (cycle) workflow.edges.push(edge("last", "first"));
        const { executionJobId } = await enqueueWorkflow(workflow, "manual");
        const where = { id: executionJobId };
        for (let i = 0; i < 100; i++) {
            if ((await prisma.workflowExecution.findUniqueOrThrow({ where })).finishedAt) break;
            await Bun.sleep(100);
        }
        const run = await prisma.workflowExecution.findUniqueOrThrow({ where });
        assert.equal(run.status, cycle ? "FAILED" : "COMPLETED");
        if (cycle) assert.equal(run.nodeResults.length, 0);
        else assert.equal((run.nodeResults[2] as any).output.message, "hello");
        console.log(run.status, run.nodeResults.length);
    }
} finally {
    await prisma.workflow.deleteMany({ where: { userId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
    await workflowQueue.close();
    await schedules.close();
    await prisma.$disconnect();
}
