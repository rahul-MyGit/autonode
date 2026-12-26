import { prisma } from "@n8n/db";
import { workflowSchema } from "@n8n/zod";
import { createQueue } from "./queueClient";

export const schedules = createQueue("workflow-schedules");

export async function refreshSchedules(workflowId: number) {
    const workflow = await prisma.workflow.findUniqueOrThrow({ where: { id: workflowId } });
    const nodes = workflow.active && !workflow.deletedAt ? workflowSchema.parse(workflow).nodes : [];
    const prefix = workflow.id + "-";
    const keep = new Set<string>();

    for (const { id, type, data } of nodes) {
        const pattern = type === "emailtrigger" ? "* * * * *" : data.cronExpression;
        if (!pattern || !["emailtrigger", "scheduletrigger"].includes(type)) continue;
        const key = prefix + id;
        keep.add(key);
        await schedules.upsertJobScheduler(key, { pattern, tz: "UTC" }, {
            name: type, data: { workflowId, nodeId: id },
            opts: { removeOnComplete: true, removeOnFail: 50 }
        });
    }
    for (const item of await schedules.getJobSchedulers()) {
        if (item.key.startsWith(prefix) && !keep.has(item.key)) await schedules.removeJobScheduler(item.key);
    }
}
