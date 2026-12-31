import { httpCredential, type prepareRequest } from "@n8n/zod";
import { lookup } from "node:dns/promises";
import ipaddr from "ipaddr.js";
// Bun’s built-in shim lacks the dispatcher cleanup and lookup options.
import { Agent, request } from "undici/index.js";

export async function callWebhook(params: Record<string, string>) {
    const url = new URL(params.url!);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
        throw new Error("Expected an HTTP or HTTPS URL");
    }
    return send(url, params.method || "POST", JSON.parse(params.headers || "{}"), params.body, 20000);
}

export async function authenticatedRequest(input: ReturnType<typeof prepareRequest>, data: Record<string, string>) {
    const { origin, header, secret } = httpCredential.parse(data);
    if (input.url.origin !== origin) throw new Error("Credential origin does not match the request URL");
    const value = header.toLowerCase() === "authorization" ? "Bearer " + secret : secret;
    return send(input.url, input.method, { [header]: value, "Content-Type": "application/json" }, input.body, input.timeoutMs);
}

async function send(url: URL, method: string, headers: Record<string, string>, body: string | undefined, timeout: number) {
    const { address, family } = await lookup(url.hostname.replace(/^\[|\]$/g, ""));
    if (ipaddr.process(address).range() !== "unicast") throw new Error("Expected a public address");

    if (!["GET", "POST", "PUT", "DELETE", "PATCH"].includes(method)) throw new Error("Invalid method");
    // Pin the checked address for the actual connection.
    const dispatcher = new Agent({ connect: { lookup: (_, options, done) => {
        if (options.all) done(null, [{ address, family }]);
        else done(null, address, family);
    } }, maxResponseSize: 1048576 });
    try {
        const response = await request(url, {
            dispatcher, method, headers, body: method === "GET" ? undefined : body,
            signal: AbortSignal.timeout(timeout)
        });
        const content = await response.body.text();
        if (response.statusCode >= 300) throw new Error("Request returned HTTP " + response.statusCode);
        const json = response.headers["content-type"]?.includes("application/json");
        return { status: response.statusCode, content, data: json ? JSON.parse(content) : content };
    } catch (error) {
        if (error instanceof Error && /^Request returned HTTP [0-9]+$/.test(error.message)) throw error;
        throw new Error("Request failed or timed out");
    } finally {
        await dispatcher.destroy();
    }
}
