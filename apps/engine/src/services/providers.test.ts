import { authenticatedRequest } from "@n8n/http";
import { prepareRequest } from "@n8n/zod";
import * as http from "undici/index.js";
import { expect, spyOn, test } from "bun:test";
import { sendMessage, complete, redact } from "./providers";
import { callWebhook } from "./webhook";


for (const provider of ["Telegram", "WhatsApp", "Resend"]) {
    test(provider + " sends and reports errors", async () => {
        const mock = spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json({ id: 1 }))
            .mockResolvedValueOnce(new Response(null, { status: 403 }));
        const send = () => sendMessage(provider, { to: "+123", message: "hello" }, { fromNumber: "+456" });
        expect(await send()).toEqual({ id: 1 });
        await expect(send()).rejects.toThrow("403");
        mock.mockRestore();
    });
}

test("webhook rejects internal addresses", async () => {
    await expect(callWebhook({ url: "http://127.0.0.1" })).rejects.toThrow("public");
});

for (const provider of ["OpenAI", "OpenRouter", "Gemini"]) {
    test(provider + " normalizes completions and rejects empty responses", async () => {
        const body = provider === "Gemini"
            ? { candidates: [{ content: { parts: [{ text: "ok" }] } }] }
            : { choices: [{ message: { content: "ok" } }] };
        const mock = spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json(body))
            .mockResolvedValueOnce(Response.json({}));
        const run = () => complete(provider, { model: "test", prompt: "hello" }, "mock");
        expect((await run()).content).toBe("ok");
        await expect(run()).rejects.toThrow("Empty");
        mock.mockRestore();
    });
}

test("webhook parses JSON and releases its dispatcher", async () => {
    const mock = spyOn(http, "request").mockResolvedValue({
        statusCode: 200, headers: { "content-type": "application/json" },
        body: { text: async () => '{"ok":true}' }
    } as unknown as Awaited<ReturnType<typeof http.request>>);
    try {
        const result = await callWebhook({ url: "https://1.1.1.1/example", method: "POST", body: "{}" });
        expect(result.data).toEqual({ ok: true });
        expect(mock).toHaveBeenCalledTimes(1);
    } finally {
        mock.mockRestore();
    }
});

test("provider responses cannot echo saved secrets into results", () => {
    const data = { headers: [{ Authorization: "Bearer saved-key" }], count: 1 };
    expect(redact(data, "saved-key")).toEqual({ headers: [{ Authorization: "Bearer [redacted]" }], count: 1 });
});

test("HTTP templates preserve JSON, enforce the origin and refuse redirects", async () => {
    const data = { header: "Authorization", secret: "sample-key", origin: "https://1.1.1.1" };
    const input = prepareRequest({
        method: "POST", url: data.origin + "/items", timeoutMs: "2000",
        query: '{"q":"{{input}}"}', body: '{"name":"{{input}}"}'
    }, () => 'Ada" & co');
    expect(JSON.parse(input.body!)).toEqual({ name: 'Ada" & co' });
    expect(input.url.searchParams.get("q")).toBe('Ada" & co');
    const mock = spyOn(http, "request").mockResolvedValue({
        statusCode: 302, headers: {}, body: { text: async () => "" }
    } as unknown as Awaited<ReturnType<typeof http.request>>);
    try {
        await expect(authenticatedRequest(input, { ...data, origin: "https://other.test" })).rejects.toThrow("origin");
        expect(mock).not.toHaveBeenCalled();
        await expect(authenticatedRequest(input, data)).rejects.toThrow("302");
        expect(mock).toHaveBeenCalledTimes(1);
        expect(mock.mock.calls[0]?.[1]?.headers).toMatchObject({ Authorization: "Bearer sample-key" });
    } finally {
        mock.mockRestore();
    }
});
