import * as http from "undici/index.js";
import { expect, spyOn, test } from "bun:test";
import { sendMessage, complete } from "./providers";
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
