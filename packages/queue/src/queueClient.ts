import { redisConfig } from "@n8n/redis";
import { Queue } from "bullmq";

export const connection = redisConfig();

export function createQueue(name: string) {
    return new Queue(name, { connection });
}

export const workflowQueue = createQueue("workflow-queue");
