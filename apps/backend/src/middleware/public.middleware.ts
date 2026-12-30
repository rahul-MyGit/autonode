import { asyncHandler, CustomError } from "@n8n/auth";
import { workflowQueue } from "@n8n/queue";
import { createHash } from "node:crypto";

async function limit(key: string, max: number) {
    const redis = await workflowQueue.client;
    const hash = createHash("sha256").update(key).digest("hex");
    const bucket = "public:" + hash;
    const count = await redis.eval(`
        local n = redis.call("INCR", KEYS[1])
        if n == 1 then redis.call("EXPIRE", KEYS[1], 60) end
        return n
    `, 1, bucket);
    if (Number(count) > max) throw new CustomError(429, "Too many requests. Try again in a minute.");
}

export const limitPublic = asyncHandler(async (req, res, next) => {
    await limit("client:" + req.ip, 30);
    await limit("link:" + req.params.token, 120);
    next();
});
