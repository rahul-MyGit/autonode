import CONFIG from "@n8n/config";
import { createClient, type RedisClientType} from "redis";

export function createRedisClient(): RedisClientType {
    return createClient({ url: CONFIG.REDIS.URL });
}

export async function connectToRedis(client: RedisClientType): Promise<void> {
    if (!client.isOpen) { await client.connect(); }
}
  
export async function disconnectToRedis(client: RedisClientType): Promise<void> {
    if (client.isOpen) { await client.quit(); }
}


export function redisConfig() {
    const url = new URL(CONFIG.REDIS.URL);
    return {
        host: url.hostname,
        port: Number(url.port || 6379),
        username: decodeURIComponent(url.username) || undefined,
        password: decodeURIComponent(url.password) || undefined,
        db: Number(url.pathname.slice(1) || 0),
        tls: url.protocol === "rediss:" ? {} : undefined
    };
}
