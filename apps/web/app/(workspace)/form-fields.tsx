import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { fieldTypes, formFields, type FormField } from "@n8n/zod/form";
import type { Step } from "./canvas";

type Props = {
    fields: FormField[];
    nodes: Step[];
    onChange: (fields: FormField[]) => void;
};

export function FormFields({ fields, nodes, onChange }: Props) {
    const [open, setOpen] = useState(fields[0]?.id);
    const validation = formFields.safeParse(fields);

    function addField() {
        let n = fields.length + 1;
        while (fields.some(field => field.key === "field" + n)) n++;
        const id = crypto.randomUUID();
        onChange([...fields, { id, label: "Field " + n, key: "field" + n, type: "text", required: false }]);
        setOpen(id);
    }

    function update(field: FormField, changes: Partial<FormField>) {
        const updated = { ...field, ...changes };
        if (updated.type !== "select") delete updated.options;
        onChange(fields.map(item => item.id === field.id ? updated : item));
    }

    function move(index: number, offset: number) {
        const next = [...fields];
        const [field] = next.splice(index, 1);
        next.splice(index + offset, 0, field!);
        onChange(next);
    }

    function canChangeKey(key: string) {
        const mapped = nodes.some(node => node.data.mappings?.some(item => item.source.endsWith(".fields." + key)) || Object.values(node.data.parameters || {}).some(value =>
            Array.from(value.matchAll(/{{([^{}]+)}}/g)).some(match => match[1]?.trim().endsWith(".fields." + key))
        ));
        return !mapped || confirm("An action uses fields." + key + ". Continue and update the mapping manually?");
    }

    return <div className="field-list">
        <div className="row"><strong>Form fields</strong>
            <button onClick={addField} disabled={fields.length >= 50}><Plus size={14} />Add field</button>
        </div>
        {fields.map((field, index) => <div className="field-item" key={field.id}>
            <div className="row">
                <button className="grow" aria-expanded={open === field.id}
                    onClick={() => setOpen(open === field.id ? undefined : field.id)}>
                    {field.label || "Untitled"}{field.required && " *"}
                </button>
                <button aria-label={"Move " + field.label + " up"} disabled={!index}
                    onClick={() => move(index, -1)}><ArrowUp size={15} /></button>
                <button aria-label={"Move " + field.label + " down"} disabled={index === fields.length - 1}
                    onClick={() => move(index, 1)}><ArrowDown size={15} /></button>
                <button className="danger" aria-label={"Remove " + field.label} onClick={() => {
                    if (canChangeKey(field.key)) onChange(fields.filter(item => item.id !== field.id));
                }}><Trash2 size={15} /></button>
            </div>
            {open === field.id && <div className="stack">
                <label>Field label<input value={field.label} maxLength={100}
                    onChange={e => update(field, { label: e.target.value })} /></label>
                <label>Output key<input value={field.key} maxLength={64} onChange={e => {
                    if (canChangeKey(field.key)) update(field, { key: e.target.value });
                }} /></label>
                <code>{"{{previousNode.fields." + field.key + "}}"}</code>
                <label>Field type<select value={field.type} onChange={e => update(field, { type: e.target.value as FormField["type"] })}>
                    {fieldTypes.map(type => <option key={type}>{type}</option>)}
                </select></label>
                {field.type === "select" && <label>Options (one per line)
                    <textarea value={field.options?.join("\n") || ""} onChange={e => update(field, { options: e.target.value.split("\n") })} />
                </label>}
                <label>Hint<input value={field.hint || ""} maxLength={300} onChange={e => update(field, { hint: e.target.value })} /></label>
                <label className="check"><input type="checkbox" checked={field.required}
                    onChange={e => update(field, { required: e.target.checked })} />Required</label>
            </div>}
        </div>)}
        {!validation.success && <p role="alert">{validation.error.issues[0]?.message}</p>}
    </div>;
}
