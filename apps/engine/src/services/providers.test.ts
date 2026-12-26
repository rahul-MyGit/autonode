import { expect, spyOn, test } from "bun:test";
import { sendMessage } from "./providers";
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
