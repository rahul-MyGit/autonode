import { useEffect, useState, type FormEvent } from "react";
import { api, base, type Credential } from "../../api";

type Providers = Record<string, string[]>;

export function Credentials() {
    const [providers, setProviders] = useState<Providers>({});
    const [items, setItems] = useState<Credential[]>();
    const [editing, setEditing] = useState<Credential>();
    const [provider, setProvider] = useState("Telegram");
    const [error, setError] = useState("");

    async function load() {
        try {
            setProviders(await api<Providers>("/cred/get-all"));
            setItems(await api<Credential[]>("/cred/all"));
        } catch (error) {
            setError((error as Error).message);
        }
    }
    useEffect(() => { void load(); }, []);

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget;
        const { name, ...data } = Object.fromEntries(new FormData(form));
        const path = editing ? "/cred/update/" + editing.id : "/cred/create";
        try {
            await api(path, editing ? "PUT" : "POST", { name, application: provider, data });
            form.reset();
            setEditing(undefined);
            setError("");
            await load();
        } catch (error) {
            setError((error as Error).message);
        }
    }

    async function remove(id: string) {
        if (!confirm("Delete credential? Workflows using it will stop working.")) return;
        try {
            await api("/cred/" + id, "DELETE");
            setEditing(undefined);
            await load();
        } catch (error) {
            setError((error as Error).message);
        }
    }

    return <>
        {error && <p role="alert">{error}</p>}
        <form className="panel stack" onSubmit={save} key={editing?.id || provider}>
            <h2>{editing ? "Replace credentials" : "Connect an account"}</h2>
            <label>Provider<select value={provider} disabled={!!editing} onChange={e => setProvider(e.target.value)}>
                {Object.keys(providers).map(name => <option key={name}>{name}</option>)}
            </select></label>
            {provider === "Webhook" && <p>Use a random secret of 16 to 256 characters.</p>}
            {provider === "Gmail" ? <a className="primary" href={base + "/api/v1/auth/google"}>Connect Gmail</a> : <>
                <label>Name<input name="name" defaultValue={editing?.name} required /></label>
                {providers[provider]?.map(field => <label key={field}>{field}
                    <input name={field} type="password" autoComplete="new-password" required />
                </label>)}
                <button className="primary" disabled={!items}>Save credential</button>
                {editing && <button type="button" onClick={() => setEditing(undefined)}>Cancel</button>}
            </>}
        </form>
        {items?.length ? <div className="panel list">{items.map(item => <div className="row" key={item.id}>
            <div className="grow"><strong>{item.name}</strong><p>{item.application}</p></div>
            {item.application !== "Gmail" && <button onClick={() => {
                setEditing(item);
                setProvider(item.application);
            }}>Edit</button>}
            <button className="danger" onClick={() => remove(item.id)}>Delete</button>
        </div>)}</div> : <p>{items ? "No credentials saved." : "Loading credentials…"}</p>}
    </>;
}
