import { Worker } from "bullmq";
import { prisma } from "@n8n/db";
import { connection, enqueueWorkflow, refreshSchedules, schedules } from "@n8n/queue";
import { workflowSchema } from "@n8n/zod";

export async function startSchedules() {
    const workflows = await prisma.workflow.findMany({ where: { active: true }, select: { id: true } });
    for (const { id } of workflows) await refreshSchedules(id);

    const worker = new Worker(schedules.name, async ({ data }) => {
        const { workflowId, nodeId } = data;
        const workflow = await prisma.workflow.findFirst({ where: { id: workflowId, active: true, deletedAt: null } });
        if (!workflow) return;
        const { nodes } = workflowSchema.parse(workflow);
        const node = nodes.find(item => item.id === nodeId && item.type === "scheduletrigger");
        if (node) await enqueueWorkflow(workflow, "schedule", { nodeId });
    }, { connection });
    worker.on("error", error => console.error("Schedule worker", error.message));
}
