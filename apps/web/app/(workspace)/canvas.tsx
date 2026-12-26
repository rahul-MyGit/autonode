import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { Bolt, Boxes } from "lucide-react";

export type Step = Node<{
    label: string; actionType?: string; credentialId?: string;
    parameters?: Record<string, string>; cronExpression?: string;
}>;

export function newStep(type: string, label: string, x: number, y: number): Step {
    const data = type === "action" ? { label, actionType: "EchoNodeType", parameters: { message: "Hello" } } : { label };
    return { id: crypto.randomUUID(), type, data, position: { x, y } };
}

function Card({ data, type }: NodeProps<Step>) {
    const action = type === "action";
    return <div className="node">
        {action && <Handle type="target" position={Position.Left} />}
        {action ? <Boxes size={21} /> : <Bolt size={21} />}
        <div><small>{action ? "ACTION" : "TRIGGER"}</small><strong>{data.label}</strong></div>
        <Handle type="source" position={Position.Right} />
    </div>;
}

export const nodeTypes = {
    manualtrigger: Card, scheduletrigger: Card, webhooktrigger: Card, emailtrigger: Card, action: Card
};
