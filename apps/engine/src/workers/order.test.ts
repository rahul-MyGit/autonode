import { expect, test } from "bun:test";
import { executionOrder } from "./order";

const nodes = ["b", "a", "c"].map(id => ({ id }));
const edge = { source: "a", target: "b" };

test("waits for all parents", () => {
    expect(executionOrder(nodes, [edge, { source: "c", target: "b" }])).toEqual(["a", "c", "b"]);
});

test("rejects cycles, missing nodes and duplicate IDs", () => {
    expect(() => executionOrder(nodes, [edge, { source: "b", target: "a" }])).toThrow("Cycle");
    expect(() => executionOrder(nodes, [{ source: "a", target: "x" }])).toThrow("missing");
    expect(() => executionOrder([...nodes, { id: "a" }], [])).toThrow("Duplicate");
});
