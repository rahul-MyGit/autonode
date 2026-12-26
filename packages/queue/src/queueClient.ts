import { redisConfig } from "@n8n/redis";
import { Queue } from "bullmq";

const { host, port } = redisConfig();
export const connection = { host, port };

export function createQueue(name: string) {
    return new Queue(name, { connection });
}

export const workflowQueue = createQueue("workflow-queue");
