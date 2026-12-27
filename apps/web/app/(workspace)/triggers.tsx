import { useEffect, useState } from "react";
import { ListTodo } from "lucide-react";
import { api } from "../api";

type Trigger = { type: string; name: string };

export const formDragType = "application/x-autonode-form";

export function Triggers({ add }: { add: (type: string, name: string) => void }) {
    const [items, setItems] = useState<Trigger[]>([]);
    const [error, setError] = useState("");
    useEffect(() => {
        api<Trigger[]>("/trigger/all").then(list => setItems(list.filter(item => item.type !== "formtrigger"))).catch(error => setError(error.message));
    }, []);

    return <>
        <button draggable onClick={() => add("formtrigger", "Form")}
            onDragStart={event => event.dataTransfer.setData(formDragType, "formtrigger")}>
            <ListTodo size={16} />Add form
        </button>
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
