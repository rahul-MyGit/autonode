import { publish } from "../services/eventPublisher";
import { validateSubmission, type WorkflowExecutionData } from "@n8n/zod";
import { ActionExecutor, type Output } from "../executors/ActionExecutor";
import { executionOrder } from "./order";

export class Workflow {
    private executor: ActionExecutor;
    results: { nodeId: string; output?: Output; error?: string }[] = [];

    constructor(private job: WorkflowExecutionData) {
        this.executor = new ActionExecutor(job.userId);
    }

    private formInput() {
        const { mode, triggerData, workflow } = this.job;
        const node = workflow.nodes.find(item => item.id === triggerData?.nodeId);
        if (mode !== "preview" || node?.type !== "formtrigger" || !node.data.fields) {
            throw new Error("Invalid form preview");
        }
        const { values, errors } = validateSubmission(node.data.fields, triggerData?.fields);
        if (Object.keys(errors).length) throw new Error("Invalid form submission");
        return { nodeId: node.id, fields: values };
    }

    async executeInOrder() {
        const { workflow, triggerBy, executionJobId } = this.job;
        const triggerData = triggerBy === "form" ? this.formInput() : this.job.triggerData;
        const { nodes, edges } = workflow;
        const order = executionOrder(nodes, edges);
        const byId = new Map(nodes.map(node => [node.id, node]));
        const outputs = new Map<string, Output>();
        const start = triggerData?.nodeId || nodes.find(node => node.type === triggerBy + "trigger")?.id;
        if (!start || !byId.has(start)) throw new Error("Missing trigger");

        for (const nodeId of order) {
            const node = byId.get(nodeId)!;
            const parent = edges.find(edge => edge.target === nodeId && outputs.has(edge.source));
            if (nodeId !== start && !parent) continue;

            await publish(this.job, "RUNNING", nodeId);
            try {
                let output: Output;
                if (nodeId === start) {
                    output = { executionJobId, triggeredBy: triggerBy, timestamp: new Date().toISOString(), ...triggerData };
                } else {
                    if (node.type !== "action") throw new Error("Expected an action");
                    if (this.job.mode === "preview" && node.data.actionType !== "EchoNodeType") {
                        throw new Error("Only Echo is supported in preview");
                    }
                    const context = { ...Object.fromEntries(outputs), previousNode: outputs.get(parent!.source) };
                    output = await this.executor.executeAction(node, context);
                }
                await publish(this.job, "COMPLETED", nodeId);
                outputs.set(nodeId, output);
                this.results.push({ nodeId, output });
            } catch (error) {
                this.results.push({ nodeId, error: (error as Error).message });
                await publish(this.job, "FAILED", nodeId);
                throw error;
            }
        }
    }
}
