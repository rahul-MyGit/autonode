import type { Webhook } from "@n8n/zod/webhook";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import type { FormField } from "@n8n/zod/form";
import { Bolt, Boxes, ListTodo } from "lucide-react";

export type Step = Node<{
    webhook?: Webhook;
    mappings?: import("@n8n/zod/mapping").Mapping[];
    fields?: FormField[];
    thankYou?: string;
    label: string; actionType?: string; credentialId?: string;
    parameters?: Record<string, string>; cronExpression?: string;
}>;

export function newStep(type: string, label: string, x: number, y: number): Step {
    const data: Step["data"] = { label };
    if (type === "action") {
        data.actionType = "EchoNodeType";
        data.parameters = { message: "Hello" };
    }
    if (type === "webhooktrigger") {
        data.webhook = { method: "POST", auth: "public", strict: true, query: [], body: [] };
    }
    if (type === "formtrigger") {
        data.fields = [{ id: crypto.randomUUID(), label: "Email", type: "email", key: "email", required: true }];
    }
    return { id: crypto.randomUUID(), type, data, position: { x, y } };
}

export function freePosition(nodes: Step[], x: number, y: number) {
    const column = nodes.filter(node => Math.abs(node.position.x - x) < 210);
    for (const node of column.sort((a, b) => a.position.y - b.position.y)) {
        if (node.position.y >= y + 115) break;
        const bottom = node.position.y + (node.measured?.height ?? 85) + 30;
        if (bottom > y) y = bottom;
    }
    return { x, y };
}

function Card({ data, type }: NodeProps<Step>) {
    const action = type === "action";
    const Icon = action ? Boxes : type === "formtrigger" ? ListTodo : Bolt;
    return <div className="node">
        {action && <Handle type="target" position={Position.Left} />}
        <Icon size={21} />
        <div><small>{action ? "ACTION" : "TRIGGER"}</small><strong>{data.label}</strong></div>
        <Handle type="source" position={Position.Right} />
    </div>;
}

export const nodeTypes = {
    formtrigger: Card, manualtrigger: Card, scheduletrigger: Card, webhooktrigger: Card, emailtrigger: Card, action: Card
};
