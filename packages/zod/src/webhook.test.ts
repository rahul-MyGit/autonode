import { expect, test } from "bun:test";
import { parseFields, webhookSchema } from "./webhook.js";

const count = { key: "count", type: "number" as const, required: true };
const hook = { method: "POST", auth: "public", strict: true, query: [], body: [count] };

test("webhook contracts reject duplicate fields and GET bodies", () => {
    expect(webhookSchema.safeParse(hook).success).toBe(true);
    expect(webhookSchema.safeParse({ ...hook, method: "GET" }).success).toBe(false);
    expect(webhookSchema.safeParse({ ...hook, body: [count, count] }).success).toBe(false);
});

test("only query values coerce and undeclared fields never reach the worker", () => {
    expect(parseFields([count], { count: "0", extra: true }, false, true)).toEqual({ count: 0 });
    for (const input of [{}, { count: "1" }, { count: 1, extra: true }]) {
        expect(() => parseFields([count], input, true)).toThrow();
    }
});
