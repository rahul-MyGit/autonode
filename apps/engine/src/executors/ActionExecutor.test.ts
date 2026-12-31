import { expect, spyOn, test } from "bun:test";
import { ActionExecutor, resolveValue } from "./ActionExecutor";

test("Echo reads nested output by ID or previousNode", async () => {
    const action = new ActionExecutor(1);
    const first = { data: { body: "hello" } };
    const node = {
        id: "second", position: { x: 0, y: 0 }, type: "action",
        data: { actionType: "EchoNodeType", parameters: { message: "{{previousNode.data.body}} {{first.data.body}}" } }
    };
    const result = await action.executeAction(node, { first, previousNode: first });
    expect(result.message).toBe("hello hello");
    expect(() => resolveValue("{{first.secret}}", { first })).toThrow("Missing output");
});

test("preview resolves templates but never dispatches external actions", async () => {
    const executor = new ActionExecutor(1, "preview");
    const node = { id: "action", type: "action", position: { x: 0, y: 0 } };
    const run = (actionType: string, message = "Hello") =>
        executor.executeAction({ ...node, data: { actionType, parameters: { message } } }, {});

    for (const type of ["openAiNodeType", "openRouterNodeType", "geminiNodeType", "GmailTrigger",
        "WebHookNodeType", "TelegramNodeType", "WhatsAppNodeType", "ResendNodeType"]) {
        expect((await run(type)).sample).toBe(true);
    }
    await expect(run("unknown")).rejects.toThrow("Unsupported preview action");
    await expect(run("TelegramNodeType", "{{missing.key}}")).rejects.toThrow("Missing output");
});

test("a preview never calls the webhook client", async () => {
    const webhook = await import("../services/webhook");
    const send = spyOn(webhook, "callWebhook").mockRejectedValue(new Error("Unexpected request"));
    try {
        const executor = new ActionExecutor(1, "preview");
        await executor.executeAction({
            id: "send", type: "action", position: { x: 0, y: 0 },
            data: { actionType: "WebHookNodeType", parameters: { url: "https://example.test" } }
        }, {});
        expect(send).not.toHaveBeenCalled();
    } finally {
        send.mockRestore();
    }
});

test("Edit Fields selects, renames and transforms before the next action", async () => {
    const executor = new ActionExecutor(1);
    const mappings = [
        { key: "total", source: "order.count", transform: "number" as const },
        { key: "city", source: "order.city", transform: "uppercase" as const }
    ];
    const node = { id: "edit", type: "action", position: { x: 0, y: 0 }, data: { actionType: "EditFields", mappings } };
    const result = await executor.executeAction(node, { order: { count: "0", city: "Delhi", other: true } });
    expect(result).toEqual({ total: 0, city: "DELHI" });
    await expect(executor.executeAction(node, {})).rejects.toThrow("Missing output");
});
