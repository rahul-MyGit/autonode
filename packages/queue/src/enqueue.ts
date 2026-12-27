import { prisma } from "@n8n/db";
import { workflowSchema, type WorkflowExecutionData } from "@n8n/zod";
import { workflowQueue } from "./queueClient";

type SavedWorkflow = { id: number; name: string; userId: number };

export async function enqueueWorkflow(workflow: SavedWorkflow, triggerBy: WorkflowExecutionData["triggerBy"],
    triggerData?: WorkflowExecutionData["triggerData"]) {
    const { id, name, userId } = workflow;
    const { nodes, edges, active } = workflowSchema.parse(workflow);
    const mode = triggerBy === "form" ? "preview" : "live";
    const run = await prisma.workflowExecution.create({
        data: {
            workflowId: id, workflowName: name, userId, status: "QUEUED", triggeredBy: triggerBy,
            nodeResults: [], metadata: { mode, nodeId: triggerData?.nodeId }
        }
    });

    const job: WorkflowExecutionData = {
        executionJobId: run.id, userId, mode, triggerBy, triggerData,
        workflow: { id, name, active, nodes, edges }
    };
    await queueRun(job);
    return { executionJobId: run.id, id, status: run.status };
}

export async function queueRun(job: WorkflowExecutionData) {
    const id = job.executionJobId;
    try {
        await workflowQueue.add("execute-workflow", job, {
            jobId: id, removeOnComplete: 1000, removeOnFail: 500
        });
    } catch (error) {
        await prisma.workflowExecution.update({
            where: { id },
            data: { status: "FAILED", error: "Queue unavailable", finishedAt: new Date() }
        });
        throw error;
    }
}
