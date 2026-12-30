import { useEffect, useState } from "react";
import type { Webhook } from "@n8n/zod/webhook";
import { HookLink } from "./webhook-settings";
import { api } from "../api";
import type { Step } from "./canvas";

type Publication = {
    number?: number;
    changed?: boolean;
    links: { id: number; nodeId: string; token: string; webhook?: Webhook }[];
};

type Props = {
    id?: number;
    nodes: Step[];
    active: boolean;
    dirty: boolean;
};

export function Publishing({ id, nodes, active, dirty }: Props) {
    const [live, setLive] = useState<Publication>();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [copied, setCopied] = useState("");
    const path = "/publish/" + id;
    const triggers = nodes.filter(node => node.type === "formtrigger" || node.data.webhook);

    useEffect(() => {
        if (!id) return;
        let current = true;
        api<Publication>(path).then(data => {
            if (current) setLive(data);
        }).catch(error => {
            if (current) setError(error.message);
        });
        return () => { current = false; };
    }, [id, path]);

    async function change(method: string, suffix = "") {
        setBusy(true);
        setError("");
        setCopied("");
        try {
            await api(path + suffix, method);
            setLive(await api<Publication>(path));
        } catch (error) {
            setError((error as Error).message);
        } finally {
            setBusy(false);
        }
    }

    async function copy(url: string) {
        try {
            await navigator.clipboard.writeText(url);
            setCopied(url);
        } catch {
            setError("Select the URL above to copy it manually.");
        }
    }

    if (!triggers.length && !live?.number) return null;
    const ready = id && active && !dirty && triggers.length;
    return <section className="publishing stack" aria-label="Publishing">
        <div className="row">
            <strong>{live?.number ? "Live v" + live.number : "Draft"}</strong>
            {(dirty || live?.changed) && <small>{dirty ? "Unsaved changes" : "Draft changes"}</small>}
        </div>
        {triggers.length > 0 && <>
            {!ready && <p>Turn on Active and save before publishing.</p>}
            <button disabled={!ready || busy || !live} onClick={() => change("POST")}>
                {live?.number ? "Republish" : triggers.some(node => node.data.webhook) ? "Publish workflow" : "Publish forms"}
            </button>
        </>}
        {live?.links.map(link => {
            const url = window.location.origin + "/f/" + link.token;
            const label = triggers.find(trigger => trigger.id === link.nodeId)?.data.label || "Published link";
            return <div key={link.id}>
                {link.webhook
                    ? <HookLink hook={link.webhook} token={link.token} label={label} />
                    : <label>{label}<input readOnly value={url} onFocus={e => e.target.select()} /></label>}
                <div className="row">
                    {!link.webhook && <button onClick={() => copy(url)}>{copied === url ? "Copied" : "Copy URL"}</button>}
                    <button disabled={busy} onClick={() => {
                        if (confirm("Replace this URL? The old link will stop working.")) void change("POST", "/rotate/" + link.id);
                    }}>Rotate link</button>
                </div>
            </div>;
        })}
        {live?.number && <button className="danger" disabled={busy} onClick={() => {
            if (confirm("Disable all public links for this workflow?")) void change("DELETE");
        }}>Unpublish</button>}
        {error && <p role="alert">{error}</p>}
    </section>;
}
