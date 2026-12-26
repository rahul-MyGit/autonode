import { useRef, useState } from "react";
import { formFields } from "@n8n/zod/form";
import { FormView } from "../form-view";
import type { Step } from "./canvas";

export function FormPreview({ node }: { node: Step }) {
    const dialog = useRef<HTMLDialogElement>(null);
    const [valid, setValid] = useState(false);
    const fields = formFields.safeParse(node.data.fields);

    return <>
        <button disabled={!fields.success} onClick={() => dialog.current?.showModal()}>Preview form</button>
        <dialog ref={dialog} className="form-preview" aria-labelledby="preview-title">
            <div className="stack">
                <div className="row">
                    <span className="badge">Private preview</span>
                    <button onClick={() => dialog.current?.close()}>Close</button>
                </div>
                <h2 id="preview-title">{node.data.label}</h2>
                {fields.success && <FormView fields={fields.data} submitLabel="Check fields"
                    onSubmit={async () => setValid(true)} onReset={() => setValid(false)} />}
                {valid && <p role="status">Fields validated. No workflow was run.</p>}
            </div>
        </dialog>
    </>;
}
