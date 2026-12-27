import { expect, mock, test } from "bun:test";
import type { WorkflowExecutionData } from "@n8n/zod";

mock.module("../services/eventPublisher", () => ({ publish: async () => {} }));
const { Workflow } = await import("./workflow");

function job(): WorkflowExecutionData {
    const position = { x: 0, y: 0 };
    const email = { id: "a", key: "email", label: "Email", type: "email" as const, required: true };
    const echo = { actionType: "EchoNodeType", parameters: { message: "{{previousNode.fields.email}}" } };
    return {
        userId: 1, executionJobId: "preview", mode: "preview", triggerBy: "form",
        triggerData: { nodeId: "contact", fields: { email: "ada@example.com" } },
        workflow: {
            id: 1, name: "Draft", active: false,
            nodes: [
                { id: "other", type: "formtrigger", data: { fields: [email] }, position },
                { id: "contact", type: "formtrigger", data: { fields: [email] }, position },
                { id: "unrelated", type: "action", data: echo, position },
                { id: "reply", type: "action", data: echo, position }
            ],
            edges: [
                { id: "1", source: "other", target: "unrelated" },
                { id: "2", source: "contact", target: "reply" }
            ]
        }
    };
}

test("only the selected form and its descendants run", async () => {
    const run = new Workflow(job());
    await run.executeInOrder();
    expect(run.results.map(result => result.nodeId)).toEqual(["contact", "reply"]);
    expect(run.results[1]?.output?.message).toBe("ada@example.com");
});

test("rejects missing triggers, invalid input and unversioned live form jobs", async () => {
    const data = job();
    for (const change of [{ triggerData: {} }, { mode: "live" as const },
        { triggerData: { nodeId: "contact", fields: { email: "bad" } } }]) {
        const run = new Workflow({ ...data, ...change });
        await expect(run.executeInOrder()).rejects.toThrow("Invalid form");
        expect(run.results).toHaveLength(0);
    }
});

test("a form can pass a sample AI result to a real local Echo", async () => {
    const data = job();
    data.workflow.nodes.push({
        id: "ai", type: "action", position: { x: 0, y: 0 },
        data: { actionType: "openAiNodeType", parameters: { prompt: "{{previousNode.fields.email}}" } }
    });
    data.workflow.edges = [
        { id: "1", source: "contact", target: "ai" },
        { id: "2", source: "ai", target: "reply" }
    ];
    data.workflow.nodes.find(node => node.id === "reply")!.data.parameters = { message: "{{previousNode.content}}" };
    const run = new Workflow(data);
    await run.executeInOrder();
    expect(run.results[2]?.output?.message).toBe("Sample AI response");
});

test("live forms use the selected published branch", async () => {
    const data = job();
    data.workflow.active = true;
    const run = new Workflow({ ...data, mode: "live", versionId: 1 });
    await run.executeInOrder();
    expect(run.results.map(item => item.nodeId)).toEqual(["contact", "reply"]);
    expect(run.results[1]?.output?.message).toBe("ada@example.com");
});
