import { useEffect, useState, type FormEvent } from "react";
import { api, base, type Credential } from "../api";
import { CredentialFields } from "./credential-fields";

type Props = {
    provider: string;
    id?: string;
    url?: string;
    select: (id: string) => void;
};

export function Connection({ provider, id, url, select }: Props) {
    const [items, setItems] = useState<Credential[]>([]);
    const [fields, setFields] = useState<string[]>();
    const [error, setError] = useState("");
    const [status, setStatus] = useState("");
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        function load() {
            api<Credential[]>("/cred/all").then(setItems).catch(error => setError(error.message));
        }
        load();
        window.addEventListener("focus", load);
        return () => window.removeEventListener("focus", load);
    }, []);

    async function create(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const { name, ...data } = Object.fromEntries(new FormData(event.currentTarget));
        setBusy(true);
        setError("");
        try {
            const item = await api<Credential>("/cred/create", "POST", { name, application: provider, data });
            setItems([...items, item]);
            setFields(undefined);
            select(item.id);
            setStatus("Credential saved");
        } catch (error) {
            setError((error as Error).message);
        } finally {
            setBusy(false);
        }
    }

    async function test() {
        setBusy(true);
        setError("");
        setStatus("");
        try {
            await api("/cred/test/" + id, "POST", { url });
            setStatus("Connection succeeded");
        } catch (error) {
            setError((error as Error).message);
        } finally {
            setBusy(false);
        }
    }

    return <>
        <label>Credential<select value={id || ""} disabled={busy}
            onChange={e => { select(e.target.value); setStatus(""); setError(""); }}>
            <option value="">Choose {provider} account</option>
            {items.filter(item => item.application === provider).map(item =>
                <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>
        {provider === "Gmail" ? <a href={base + "/api/v1/auth/google"} target="_blank" rel="noreferrer">Connect Gmail ↗</a> :
            fields ? <form className="stack" onSubmit={create}>
                <label>Name<input name="name" required /></label>
                <CredentialFields provider={provider} fields={fields} />
                <button disabled={busy}>Save credential</button>
                <button type="button" onClick={() => setFields(undefined)}>Cancel</button>
            </form> : <button onClick={() => api<Record<string, string[]>>("/cred/get-all")
                .then(data => setFields(data[provider])).catch(error => setError(error.message))}>New credential</button>}
        {id && provider !== "Webhook" && <button disabled={busy} onClick={test}>
            {provider === "HTTP" ? "Test connection (GET)" : "Test connection"}
        </button>}
        {status && <p role="status">{status}</p>}
        {error && <p role="alert">{error}</p>}
        <a target="_blank" rel="noreferrer" href="/dashboard?tab=credentials">Manage credentials ↗</a>
    </>;
}
