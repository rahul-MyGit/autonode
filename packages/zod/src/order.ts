import type { EdgeData } from "./ExecutionType.js";

export function executionOrder(nodes: { id: string }[], edges: Pick<EdgeData, "source" | "target">[]) {
    const children = new Map<string, string[]>();
    const indegree = new Map<string, number>();

    for (const { id } of nodes) {
        if (children.has(id)) throw new Error("Duplicate node ID");
        children.set(id, []);
        indegree.set(id, 0);
    }

    for (const { source, target } of edges) {
        const next = children.get(source);
        if (!next || !children.has(target)) throw new Error("Edge references a missing node");
        next.push(target);
        indegree.set(target, indegree.get(target)! + 1);
    }

    const order = nodes.map(node => node.id).filter(id => indegree.get(id) === 0);
    for (const id of order) {
        for (const child of children.get(id)!) {
            const remaining = indegree.get(child)! - 1;
            indegree.set(child, remaining);
            if (!remaining) order.push(child);
        }
    }
    if (order.length !== nodes.length) throw new Error("Cycle detected");
    return order;
}
