import { useEffect, useState, type FormEvent } from "react";
import { api } from "../api";

type Usage = { used: number; limit: number | null; minutes: number; reset: string | null };

export function CallLimit({ id, revision }: { id: number; revision?: string }) {
    const [usage, setUsage] = useState<Usage>();
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const path = "/workflow/" + id + "/usage";

    useEffect(() => {
        let current = true;
        api<Usage>(path).then(data => {
            if (current) setUsage(data);
        }).catch(error => setError(error.message));
        return () => { current = false; };
    }, [path, revision]);

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const limit = data.get("limit");
        setNotice("");
        setError("");
        try {
            setUsage(await api<Usage>(path, "PUT", {
                limit: limit === "" ? null : Number(limit), minutes: Number(data.get("minutes"))
            }));
            setNotice("Limit saved");
        } catch (error) {
            setError((error as Error).message);
        }
    }

    return <details>
        <summary>Call limit {usage && "· " + usage.used + " / " + (usage.limit ?? "unlimited")}</summary>
        {usage && <form className="stack" onSubmit={save}>
            <p>Live AI, messaging and HTTP Request attempts count. Leave blank for unlimited or set 0 to block.</p>
            <label>Max calls<input name="limit" type="number" min="0" max="1000000" defaultValue={usage.limit ?? ""} /></label>
            <label>Window in minutes<input name="minutes" type="number" min="1" max="43200" required defaultValue={usage.minutes} /></label>
            {usage.reset && <p>Resets {new Date(usage.reset).toLocaleString()}</p>}
            <button>Save limit</button>
            {notice && <p>{notice}</p>}
        </form>}
        {error && <p role="alert">{error}</p>}
    </details>;
}
