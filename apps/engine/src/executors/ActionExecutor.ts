import type { NodeData } from "@n8n/zod";

export type Output = Record<string, unknown>;

export function resolveValue(value: string, context: Output) {
    return value.replace(/{{([^{}]+)}}/g, (_, path: string) => {
        let result: unknown = context;
        for (const key of path.trim().split(".")) {
            if (!result || typeof result !== "object" || !Object.hasOwn(result, key)) {
                throw new Error("Missing output: " + path);
            }
            result = (result as Output)[key];
        }
        return typeof result === "object" ? JSON.stringify(result) : String(result);
    });
}

export class ActionExecutor {
    async executeAction(node: NodeData, context: Output): Promise<Output> {
        const { actionType, parameters = {} } = node.data;
        if (actionType === "EchoNodeType") {
            return {
                label: parameters.label || "Echo",
                message: resolveValue(parameters.message || "Hello", context),
                echoedAt: new Date().toISOString()
            };
        }
        throw new Error("Unknown action: " + actionType);
    }
}
