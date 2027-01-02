import { editFields, mappings, transforms, type Mapping } from "@n8n/zod/mapping";
import type { Choice } from "./outputs";

type Props = {
    items: Mapping[];
    choices: Choice[];
    update: (items: Mapping[]) => void;
};

function Preview({ items, choices }: Omit<Props, "update">) {
    const parsed = mappings.safeParse(items);
    if (!parsed.success) return <p role="alert">{parsed.error.issues[0]?.message}</p>;
    const missing = items.find(item => !choices.some(choice => choice.path === item.source));
    if (missing) return <p role="alert">Choose a new input for {missing.key}.</p>;
    try {
        const result = editFields(items, path => choices.find(choice => choice.path === path)?.sample);
        return <pre>{JSON.stringify(result, null, 2)}</pre>;
    } catch (error) {
        return <p role="alert">{(error as Error).message}</p>;
    }
}

export function EditFields({ items, choices, update }: Props) {
    function change(index: number, patch: Partial<Mapping>) {
        update(items.map((item, i) => index === i ? { ...item, ...patch } : item));
    }

    return <>
        {items.map((item, index) => <div className="field-item stack" key={index}>
            <label>Input<select value={item.source} onChange={e => change(index, { source: e.target.value })}>
                {!choices.some(choice => choice.path === item.source) &&
                    <option disabled value={item.source}>Missing input · choose another field</option>}
                {choices.map(choice => <option key={choice.path} value={choice.path}>{choice.label}</option>)}
            </select></label>
            <label>Output name<input value={item.key} onChange={e => change(index, { key: e.target.value })} /></label>
            <label>Transform<select value={item.transform} onChange={e => change(index, { transform: e.target.value as Mapping["transform"] })}>
                {transforms.map(value => <option key={value}>{value}</option>)}
            </select></label>
            <button onClick={() => update(items.filter((_, i) => i !== index))}>Remove field</button>
        </div>)}
        <button disabled={!choices.length || items.length >= 50} onClick={() => {
            const source = choices[0]!.path;
            update([...items, { source, key: source.split(".").at(-1)!, transform: "keep" }]);
        }}>Select field</button>
        <strong>Sample JSON</strong>
        <Preview items={items} choices={choices} />
    </>;
}
