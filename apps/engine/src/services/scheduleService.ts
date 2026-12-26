import { inbox } from "./gmail";
import { Worker } from "bullmq";
import { prisma, loadCredential } from "@n8n/db";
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
        const node = nodes.find(item => item.id === nodeId);
        if (node?.type === "scheduletrigger") return enqueueWorkflow(workflow, "schedule", { nodeId });
        if (node?.type !== "emailtrigger") return;

        const credentialId = node.data.credentialId || "";
        const gmail = await loadCredential(workflow.userId, credentialId, "Gmail");
        const redis = await schedules.client;
        const key = ["inbox", workflowId, nodeId, credentialId, workflow.updatedAt.getTime()].join(":");
        const after = Number(await redis.get(key)) || Math.floor(workflow.updatedAt.getTime() / 1000);
        const now = Math.floor(Date.now() / 1000);
        for (const emailData of await inbox(gmail.refreshToken!, after)) {
            const seen = key + ":" + emailData.id;
            if (await redis.exists(seen)) continue;
            await enqueueWorkflow(workflow, "email", { nodeId, emailData });
            await redis.setex(seen, 86400, "1");
        }
        await redis.setex(key, 2592000, String(now - 1));
    }, { connection });
    worker.on("error", error => console.error("Schedule worker", error.message));
}
