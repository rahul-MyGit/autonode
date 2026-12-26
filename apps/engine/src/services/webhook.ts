import { lookup } from "node:dns/promises";
import ipaddr from "ipaddr.js";
// Bun’s built-in shim lacks the dispatcher cleanup and lookup options.
import { Agent, request } from "undici/index.js";

export async function callWebhook(params: Record<string, string>) {
    const url = new URL(params.url!);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
        throw new Error("Expected an HTTP or HTTPS URL");
    }
    const { address, family } = await lookup(url.hostname.replace(/^\[|\]$/g, ""));
    if (ipaddr.process(address).range() !== "unicast") throw new Error("Expected a public address");

    const method = params.method || "POST";
    if (!["GET", "POST", "PUT", "DELETE", "PATCH"].includes(method)) throw new Error("Invalid method");
    const headers = JSON.parse(params.headers || "{}");
    // Pin the checked address for the actual connection.
    const dispatcher = new Agent({ connect: { lookup: (_, options, done) => {
        if (options.all) done(null, [{ address, family }]);
        else done(null, address, family);
    } }, maxResponseSize: 1048576 });
    try {
        const response = await request(url, {
            dispatcher, method, headers, body: method === "GET" ? undefined : params.body,
            signal: AbortSignal.timeout(20000)
        });
        const content = await response.body.text();
        if (response.statusCode >= 300) throw new Error("Webhook returned HTTP " + response.statusCode);
        const json = response.headers["content-type"]?.includes("application/json");
        return { status: response.statusCode, content, data: json ? JSON.parse(content) : content };
    } finally {
        await dispatcher.destroy();
    }
}
