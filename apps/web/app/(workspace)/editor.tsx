"use client";

import "@xyflow/react/dist/style.css";
import { useEffect, useState } from "react";
import { ReactFlow, type ReactFlowInstance, type XYPosition, Background, Controls, MiniMap, addEdge, useNodesState, useEdgesState, type Edge } from "@xyflow/react";
import type { FormValues } from "@n8n/zod/form";
import { Play, Plus, Save } from "lucide-react";
import { CallLimit } from "./call-limit";
import { Publishing } from "./publishing";
import { FormPreview } from "./form-preview";
import { FormFields } from "./form-fields";
import { upstream } from "./outputs";
import { Settings } from "./settings";
import { Triggers, formDragType } from "./triggers";
import Link from "next/link";
import { api, type Summary } from "../api";
import { useEvents, type RunEvent } from "../events";
import { freePosition, newStep, nodeTypes, type Step } from "./canvas";

type Workflow = Summary & { nodes: Step[]; edges: Edge[] };

function draft(name: string, active: boolean, nodes: Step[], edges: Edge[]) {
    return {
        name, active, nodes: nodes.map(({ id, position, type, data }) => ({ id, position, type, data })),
        edges: edges.map(({ id, source, target }) => ({ id, source, target, animated: true }))
    };
}

export function Editor({ workflowId }: { workflowId?: number }) {
    const [flow, setFlow] = useState<ReactFlowInstance<Step>>();
    const [id, setId] = useState(workflowId);
    const [name, setName] = useState("Untitled workflow");
    const [active, setActive] = useState(false);
    const [nodes, setNodes, onNodesChange] = useNodesState<Step>([]);
    const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
    const [invalid, setInvalid] = useState("");
    const [selected, select] = useState("");
    const [savedDraft, setSavedDraft] = useState("");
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
            setSavedDraft(JSON.stringify(draft(workflow.name, workflow.active, workflow.nodes, workflow.edges)));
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

    function add(type: string, label: string, position?: XYPosition) {
        const parent = type === "action" ? current || nodes.at(-1) : undefined;
        const x = position?.x ?? (parent ? parent.position.x + 250 : 80);
        const y = position?.y ?? parent?.position.y ?? 180 + nodes.length * 115;
        const spot = freePosition(nodes, x, y);
        const node = newStep(type, label, spot.x, spot.y);
        setNodes(items => [...items, node]);
        if (parent) setEdges(items => addEdge({ id: crypto.randomUUID(), source: parent.id, target: node.id, animated: true }, items));
        select(node.id);
    }

    function showError(nodeId: string) {
        setInvalid(nodeId);
        select(nodeId);
        void flow?.fitView({ nodes: [{ id: nodeId }], maxZoom: 1.2, duration: 250 });
    }

    function update(data: Step["data"]) {
        setNodes(items => items.map(node => node.id === selected ? { ...node, data } : node));
    }

    function remove() {
        setNodes(items => items.filter(node => node.id !== selected));
        setEdges(items => items.filter(edge => edge.source !== selected && edge.target !== selected));
        select("");
    }

    function snapshot() {
        if (!name.trim() || !nodes.length) throw new Error("Add a name and a trigger");
        return draft(name, active, nodes, edges);
    }

    async function createDraft(body: ReturnType<typeof snapshot>) {
        const saved = await api<Summary>("/workflow/save", "POST", body);
        setSavedDraft(JSON.stringify(body));
        setId(saved.id);
        window.history.replaceState(null, "", "/workflow/" + saved.id);
        return saved;
    }

    async function runTest(nodeId: string, fields: FormValues) {
        const draft = { ...snapshot(), active: false };
        const workflowId = id ?? (await createDraft(draft)).id;
        const result = await api<{ executionJobId: string }>("/workflow/preview/" + workflowId, "POST", {
            draft, nodeId, fields
        });
        return result.executionJobId;
    }

    async function save(run = false) {
        setBusy(true);
        setError("");
        setNotice("");
        try {
            const body = snapshot();
            if (run && !nodes.some(node => node.type === "manualtrigger")) throw new Error("Add a manual trigger to run now");
            const saved = id ? await api<Summary>("/workflow/" + id, "PUT", body) : await createDraft(body);
            setSavedDraft(JSON.stringify(body));
            setInvalid("");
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

    const dirty = savedDraft !== JSON.stringify(draft(name, active, nodes, edges));
    const highlighted = dirty ? undefined : invalid;
    return <div className="editor">
        <div className="toolbar row">
            <input aria-label="Workflow name" value={name} onChange={e => setName(e.target.value)} />
            <label><input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} />Active</label>
            <button disabled={busy} onClick={() => save()}><Save size={16} />Save</button>
            <button disabled={busy} className="primary" onClick={() => save(true)}><Play size={16} />Run</button>
        </div>
        <div className="studio">
            <div className="canvas">
                <ReactFlow onInit={setFlow}
                    onDragOver={event => event.preventDefault()}
                    onDrop={event => {
                        event.preventDefault();
                        if (!flow || !event.dataTransfer.getData(formDragType)) return;
                        const position = flow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
                        add("formtrigger", "Form", position);
                    }}
                    nodes={nodes.map(node => ({
                        ...node,
                        className: node.id === highlighted ? "invalid" : events.find(event => event.nodeId === node.id)?.status,
                        zIndex: node.id === highlighted ? 1001 : undefined
                    }))} edges={edges} nodeTypes={nodeTypes} fitView maxZoom={1.5} minZoom={0.15}
                    onNodesChange={onNodesChange} onEdgesChange={onEdgesChange}
                    onNodeClick={(_, node) => select(node.id)} onPaneClick={() => select("")}
                    onConnect={edge => setEdges(items => addEdge({ ...edge, animated: true }, items))}>
                    <Background gap={20} /><Controls /><MiniMap pannable zoomable />
                </ReactFlow>
            </div>
            <section className="inspector stack">
                <Triggers add={add} />
                <button onClick={() => add("action", "Echo")}><Plus size={16} />Add action</button>
                {id && <CallLimit key={id} id={id} revision={events.find(event => !event.nodeId && event.status !== "RUNNING")?.executionId} />}
                <Publishing onInvalid={showError} key={savedDraft} id={id} active={active} nodes={nodes}
                    dirty={dirty} />
                {current && <>
                    {current.type === "formtrigger" && <FormPreview key={"preview-" + current.id}
                        node={current} nodes={nodes} saved={!!id} events={events} runTest={runTest} />}
                    <Settings key={current.data.webhook ? current.id + savedDraft : current.id} node={current}
                        choices={upstream(current.id, nodes, edges)} id={id} dirty={dirty} update={update} />
                    {current.type === "formtrigger" && <FormFields key={"fields-" + current.id} nodes={nodes}
                        fields={current.data.fields || []} onChange={fields => update({ ...current.data, fields })} />}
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
