import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { prisma } from "./db";

function key() {
    const value = process.env.CREDENTIAL_KEY || "";
    if (!/^[a-f0-9]{64}$/i.test(value)) throw new Error("Set CREDENTIAL_KEY to 32 hex-encoded bytes");
    return Buffer.from(value, "hex");
}

export function encrypt(data: Record<string, string>) {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key(), iv);
    const body = Buffer.concat([cipher.update(JSON.stringify(data)), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

export async function loadCredential(userId: number, id: string, application: string) {
    if (!id) throw new Error("Select a credential");
    const row = await prisma.credentails.findFirst({ where: { id, userId, application } });
    if (typeof row?.data !== "string") throw new Error(application + " credential unavailable. Reconnect the account.");
    const data = Buffer.from(row.data, "base64");
    const decipher = createDecipheriv("aes-256-gcm", key(), data.subarray(0, 12));
    decipher.setAuthTag(data.subarray(12, 28));
    const plain = Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]);
    return JSON.parse(plain.toString()) as Record<string, string>;
}
