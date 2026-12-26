import { useEffect, useState } from "react";
import { api } from "../api";

type Trigger = { type: string; name: string };

export function Triggers({ add }: { add: (type: string, name: string) => void }) {
    const [items, setItems] = useState<Trigger[]>([]);
    const [error, setError] = useState("");
    useEffect(() => {
        api<Trigger[]>("/trigger/all").then(setItems).catch(error => setError(error.message));
    }, []);

    return <>
        <select aria-label="Add trigger" value="" onChange={e => {
            const trigger = items[Number(e.target.value)];
            if (trigger) add(trigger.type, trigger.name);
        }}>
            <option value="">+ Add trigger</option>
            {items.map((item, index) => <option key={index} value={index}>{item.name}</option>)}
        </select>
        {error && <p role="alert">{error}</p>}
    </>;
}
