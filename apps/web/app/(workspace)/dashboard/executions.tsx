import { useEffect, useState } from "react";
import { api } from "../../api";
import { useEvents } from "../../events";

type Run = {
    id: string; workflowId: number; workflowName: string; status: string;
    linkId?: number;
    version?: { number: number };
    duration?: number; triggeredBy: string; startedAt: string; error?: string; nodeResults: unknown[];
};
type Page = { runs: Run[]; total: number };
const path = "/workflow/executions/";

function source(run: Run) {
    if (run.version) {
        const label = run.triggeredBy === "webhook" ? "Webhook" : "Public form";
        return label + " v" + run.version.number;
    }
    if (run.triggeredBy === "form") return "Form preview";
    if (run.triggeredBy === "webhook" && run.linkId) return "Webhook test";
    return run.triggeredBy;
}

function Details({ run }: { run: Run }) {
    const [details, setDetails] = useState<Run>();
    const [error, setError] = useState("");
    useEffect(() => {
        api<Run>(path + run.id).then(setDetails).catch(error => setError(error.message));
    }, [run.id, run.status]);

    if (error) return <p role="alert">{error}</p>;
    if (!details) return <p>Loading results…</p>;
    return <>
        {details.error && <p role="alert">{details.error}</p>}
        <pre>{JSON.stringify(details.nodeResults, null, 2)}</pre>
    </>;
}

export function Executions() {
    const [page, setPage] = useState<Page>();
    const [status, setStatus] = useState("");
    const [offset, setOffset] = useState(0);
    const [revision, setRevision] = useState(0);
    const [open, setOpen] = useState("");
    const [error, setError] = useState("");

    useEvents(event => {
        if (!event?.nodeId) setRevision(value => value + 1);
    });
    useEffect(() => {
        let active = true;
        const query = new URLSearchParams({ limit: "20", offset: String(offset) });
        if (status) query.set("status", status);
        api<Page>(path + "list?" + query).then(data => {
            if (active) {
                setPage(data);
                setError("");
            }
        }).catch(error => setError(error.message));
        return () => { active = false; };
    }, [status, offset, revision]);

    const groups = new Map<number, Run[]>();
    for (const run of page?.runs || []) {
        const list = groups.get(run.workflowId) || [];
        list.push(run);
        groups.set(run.workflowId, list);
    }

    return <>
        <select aria-label="Run status" value={status} onChange={e => { setStatus(e.target.value); setOffset(0); }}>
            <option value="">All statuses</option>
            {["QUEUED", "RUNNING", "FAILED", "COMPLETED"].map(value => <option key={value}>{value}</option>)}
        </select>
        {error && <p role="alert">{error}</p>}
        {!groups.size && <p>{page ? "No executions found." : "Loading executions…"}</p>}
        {Array.from(groups, ([id, runs]) => <details key={id} className="panel" open>
            <summary>{runs[0]?.workflowName} · {runs.length}</summary>
            {runs.map(run => <div key={run.id}>
                <button className="row run" onClick={() => setOpen(open === run.id ? "" : run.id)}>
                    <span className={run.status === "FAILED" ? "danger" : "badge"}>{run.status}</span>
                    {source(run)} · {run.duration ?? "—"} ms
                    <time>{new Date(run.startedAt).toLocaleString()}</time>
                </button>
                {open === run.id && <Details run={run} />}
            </div>)}
        </details>)}
        {page && page.total > 20 && <div className="row">
            <button disabled={!offset} onClick={() => setOffset(offset - 20)}>Previous</button>
            {page.total} runs
            <button disabled={offset + 20 >= page.total} onClick={() => setOffset(offset + 20)}>Next</button>
        </div>}
    </>;
}
