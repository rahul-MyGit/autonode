import { expect, test } from "bun:test";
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
