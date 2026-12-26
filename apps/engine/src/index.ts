import { publish } from "./services/eventPublisher";
import { startSchedules } from "./services/scheduleService";
import { Worker } from "bullmq";
import { connection } from "@n8n/queue";
import { prisma } from "@n8n/db";
import type { WorkflowExecutionData } from "@n8n/zod";
import { Workflow } from "./workers/workflow";

const worker = new Worker<WorkflowExecutionData>("workflow-queue", async ({ data }) => {
    const startedAt = new Date();
    const where = { id: data.executionJobId };
    const workflow = new Workflow(data);
    await prisma.workflowExecution.update({ where, data: { status: "RUNNING", startedAt } });

    await publish(data, "RUNNING");
    let error: string | null = null;
    try {
        await workflow.executeInOrder();
    } catch (cause) {
        error = (cause as Error).message || "Execution failed";
        throw cause;
    } finally {
        await prisma.workflowExecution.update({
            where,
            data: {
                status: error ? "FAILED" : "COMPLETED", error,
                finishedAt: new Date(), duration: Date.now() - startedAt.getTime(),
                nodeResults: JSON.parse(JSON.stringify(workflow.results))
            }
        });
        await publish(data, error ? "FAILED" : "COMPLETED");
    }
}, { connection });

worker.on("error", error => console.error("Worker error", error.message));

await startSchedules();
