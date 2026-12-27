import { useEffect, useRef, useState } from "react";
import { formFields, type FormValues } from "@n8n/zod/form";
import { api } from "../api";
import { FormView } from "../form-view";
import type { RunEvent } from "../events";
import type { Step } from "./canvas";

type PreviewRun = {
    status: string;
    error?: string;
    nodeResults: { nodeId: string; output?: unknown; error?: string }[];
};

type Props = {
    node: Step;
    nodes: Step[];
    saved: boolean;
    events: RunEvent[];
    runTest: (nodeId: string, fields: FormValues) => Promise<string>;
};

export function FormPreview({ node, nodes, saved, events, runTest }: Props) {
    const dialog = useRef<HTMLDialogElement>(null);
    const [runId, setRunId] = useState("");
    const [run, setRun] = useState<PreviewRun>();
    const [error, setError] = useState("");
    const fields = formFields.safeParse(node.data.fields);
    const status = events.find(event => event.executionId === runId && !event.nodeId)?.status;

    useEffect(() => {
        if (!runId) return;
        let stopped = false;
        let timer: number;
        async function load() {
            try {
                const result = await api<PreviewRun>("/workflow/executions/" + runId);
                if (stopped) return;
                setRun(result);
                setError("");
                // Recover if the socket missed the final event.
                if (["QUEUED", "RUNNING"].includes(result.status)) timer = window.setTimeout(load, 2000);
            } catch (error) {
                if (!stopped) setError((error as Error).message);
            }
        }
        void load();
        return () => {
            stopped = true;
            clearTimeout(timer);
        };
    }, [runId, status]);

    function reset() {
        setRunId("");
        setRun(undefined);
        setError("");
    }

    return <>
        <button disabled={!fields.success} onClick={() => dialog.current?.showModal()}>Preview form</button>
        <dialog ref={dialog} className="form-preview" aria-labelledby="preview-title">
            <div className="stack">
                <div className="row">
                    <span className="badge">Private preview</span>
                    <button onClick={() => dialog.current?.close()}>Close</button>
                </div>
                <h2 id="preview-title">{node.data.label}</h2>
                <p>Echo runs locally. External actions use sample results. Test inputs appear in your execution history.</p>
                {!saved && <p>Your first test saves an inactive draft.</p>}
                {fields.success && <FormView fields={fields.data} submitLabel="Run test"
                    onReset={reset} onSubmit={async values => {
                        reset();
                        setRunId(await runTest(node.id, values));
                    }} />}
                {error && <p role="alert">{error}</p>}
                {runId && <strong role="status">Test · {run?.status || status || "QUEUED"}</strong>}
                {run?.error && <p role="alert">{run.error}</p>}
                {run?.nodeResults.map(result => <div key={result.nodeId}>
                    <strong>{nodes.find(item => item.id === result.nodeId)?.data.label || result.nodeId}</strong>
                    <pre>{JSON.stringify(result.output ?? result.error, null, 2)}</pre>
                </div>)}
            </div>
        </dialog>
    </>;
}
