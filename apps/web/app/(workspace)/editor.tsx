"use client";

import "@xyflow/react/dist/style.css";
import { useEffect, useState } from "react";
import { ReactFlow, Background, Controls, MiniMap, addEdge, useNodesState, useEdgesState, type Edge } from "@xyflow/react";
import { Play, Plus, Save } from "lucide-react";
import { Settings } from "./settings";
import { Triggers } from "./triggers";
import Link from "next/link";
import { api, type Summary } from "../api";
import { useEvents, type RunEvent } from "../events";
import { newStep, nodeTypes, type Step } from "./canvas";

type Workflow = Summary & { nodes: Step[]; edges: Edge[] };

export function Editor({ workflowId }: { workflowId?: number }) {
    const [id, setId] = useState(workflowId);
    const [name, setName] = useState("Untitled workflow");
    const [active, setActive] = useState(false);
    const [nodes, setNodes, onNodesChange] = useNodesState<Step>([]);
    const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
    const [selected, select] = useState("");
    const [busy, setBusy] = useState(true);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [events, setEvents] = useState<RunEvent[]>([]);
    const current = nodes.find(node => node.id === selected);

    useEffect(() => {
        if (!workflowId) {
            const start = newStep("manualtrigger", "Manual", 80, 180);
            setNodes([start]);
            select(start.id);
            setBusy(false);
            return;
        }
        api<Workflow>("/workflow/" + workflowId).then(workflow => {
            setName(workflow.name);
            setActive(workflow.active);
            setNodes(workflow.nodes);
            setEdges(workflow.edges);
            setBusy(false);
        }).catch(error => setError(error.message));
    }, [workflowId, setNodes, setEdges]);

    useEvents(event => {
        if (!event || event.workflowId !== id) return;
        setEvents(items => [event, ...items].slice(0, 10));
        if (!event.nodeId) setNotice(event.status);
    });

    function add(type: string, label: string) {
        const parent = type === "action" ? current || nodes.at(-1) : undefined;
        const x = parent ? parent.position.x + 250 : 80;
        const y = parent ? parent.position.y : 80 + nodes.length * 110;
        const node = newStep(type, label, x, y);
        setNodes(items => [...items, node]);
        if (parent) setEdges(items => addEdge({ id: crypto.randomUUID(), source: parent.id, target: node.id, animated: true }, items));
        select(node.id);
    }

    function update(data: Step["data"]) {
        setNodes(items => items.map(node => node.id === selected ? { ...node, data } : node));
    }

    function remove() {
        setNodes(items => items.filter(node => node.id !== selected));
        setEdges(items => items.filter(edge => edge.source !== selected && edge.target !== selected));
        select("");
    }

    async function save(run = false) {
        setBusy(true);
        setError("");
        setNotice("");
        try {
            if (!name.trim() || !nodes.length) throw new Error("Add a name and a trigger");
            if (run && !nodes.some(node => node.type === "manualtrigger")) throw new Error("Add a manual trigger to run now");
            const body = {
                name, active, nodes: nodes.map(({ id, position, type, data }) => ({ id, position, type, data })),
                edges: edges.map(({ id, source, target }) => ({ id, source, target, animated: true }))
            };
            const saved = await api<Summary>(id ? "/workflow/" + id : "/workflow/save", id ? "PUT" : "POST", body);
            if (!id) {
                setId(saved.id);
                window.history.replaceState(null, "", "/workflow/" + saved.id);
            }
            setNotice("Saved");
            if (run) {
                setEvents([]);
                setNotice("Queued");
                await api("/workflow/execute/" + saved.id, "POST");
            }
        } catch (error) {
            setError((error as Error).message);
        } finally {
            setBusy(false);
        }
    }

    return <div className="editor">
        <div className="toolbar row">
            <input aria-label="Workflow name" value={name} onChange={e => setName(e.target.value)} />
            <label><input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} />Active</label>
            <button disabled={busy} onClick={() => save()}><Save size={16} />Save</button>
            <button disabled={busy} className="primary" onClick={() => save(true)}><Play size={16} />Run</button>
        </div>
        <div className="studio">
            <div className="canvas">
                {nodes.length > 0 && <ReactFlow nodes={nodes.map(node => ({
                    ...node, className: events.find(event => event.nodeId === node.id)?.status
                }))} edges={edges} nodeTypes={nodeTypes} fitView maxZoom={1.5} minZoom={0.15}
                    onNodesChange={onNodesChange} onEdgesChange={onEdgesChange}
                    onNodeClick={(_, node) => select(node.id)} onPaneClick={() => select("")}
                    onConnect={edge => setEdges(items => addEdge({ ...edge, animated: true }, items))}>
                    <Background gap={20} /><Controls /><MiniMap pannable zoomable />
                </ReactFlow>}
            </div>
            <section className="inspector stack">
                <Triggers add={add} />
                <button onClick={() => add("action", "Echo")}><Plus size={16} />Add action</button>
                {current && <>
                    <Settings key={current.id} node={current} id={id} update={update} />
                    <button className="danger" onClick={remove}>Remove node</button>
                </>}
                {error && <p role="alert">{error}</p>}
                <Link href="/dashboard?tab=executions">Execution history →</Link>
                <strong aria-live="polite">{notice}</strong>
                {events.map((event, index) => <div key={index} className="row">
                    {nodes.find(node => node.id === event.nodeId)?.data.label || "Workflow"}
                    <small>{event.status}</small>
                </div>)}
            </section>
        </div>
    </div>;
}
