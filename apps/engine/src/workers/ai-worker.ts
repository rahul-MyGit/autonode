import { QueueEvents, Worker } from "bullmq";
import { connection, createQueue } from "@n8n/queue";
import { loadCredential, reserveCall } from "@n8n/db";
import { complete } from "../services/providers";

type Task = {
    userId: number;
    workflowId: number;
    credentialId: string;
    provider: string;
    params: Record<string, string>;
};

const queue = createQueue("ai");
const events = new QueueEvents(queue.name, { connection });
const worker = new Worker<Task>(queue.name, async ({ data }) => {
    const { userId, credentialId, provider, params } = data;
    const credentials = await loadCredential(userId, credentialId, provider);
    await reserveCall(data.workflowId, userId);
    return complete(provider, params, credentials.apiKey!);
}, { connection, concurrency: 4 });

worker.on("error", error => console.error("AI worker", error.message));

export async function askAI(task: Task) {
    await events.waitUntilReady();
    const job = await queue.add("completion", task, { removeOnComplete: 50, removeOnFail: 50 });
    return job.waitUntilFinished(events, 60000);
}
