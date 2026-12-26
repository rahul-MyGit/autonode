import { workflowQueue } from "@n8n/queue";
import type { WorkflowExecutionData } from "@n8n/zod";

export async function publish(job: WorkflowExecutionData, status: string, nodeId?: string) {
    const event = {
        executionId: job.executionJobId, workflowId: job.workflow.id,
        userId: job.userId, nodeId, status, timestamp: new Date()
    };
    try {
        const redis = await workflowQueue.client;
        await redis.publish("workflow.event", JSON.stringify(event));
    } catch {
        console.error("Failed to publish execution event", event.executionId);
    }
}
