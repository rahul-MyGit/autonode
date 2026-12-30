import { createHmac, timingSafeEqual } from "node:crypto";
import { CustomError } from "@n8n/auth";
import { loadCredential } from "@n8n/db";
import type { Webhook } from "@n8n/zod";

export type Incoming = {
    method: string;
    url: string;
    raw: Buffer;
    query: unknown;
    contentType?: string;
    userAgent?: string;
    key?: string;
    timestamp?: string;
    signature?: string;
    requestId?: string;
};

function matches(expected: string, actual = "") {
    const a = Buffer.from(expected);
    const b = Buffer.from(actual);
    return a.length === b.length && timingSafeEqual(a, b);
}

export async function authenticate(auth: Webhook["auth"], userId: number, credentialId: string, input: Incoming) {
    if (auth === "public") return;
    const denied = new CustomError(401, "Webhook authentication failed");
    const { secret } = await loadCredential(userId, credentialId, "Webhook").catch(() => { throw denied; });
    if (!secret) throw denied;
    if (auth === "header") {
        if (!matches(secret, input.key)) throw denied;
        return;
    }

    const { timestamp, method, url, requestId, raw } = input;
    if (!timestamp || !/^\d{10}$/.test(timestamp) || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) throw denied;
    if (!requestId) throw denied;
    const signature = createHmac("sha256", secret)
        .update([timestamp, method, url, requestId, ""].join("\n"))
        .update(raw).digest("hex");
    if (!matches(signature, input.signature)) throw denied;
}
