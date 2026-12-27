"use client";

import { ApiError } from "./api";
import { useId, useState, type FormEvent } from "react";
import { validateSubmission, type FormField, type FormValues } from "@n8n/zod/form";

type Props = {
    fields: FormField[];
    submitLabel: string;
    onSubmit: (values: FormValues) => Promise<void>;
    onReset?: () => void;
};

export function FormView({ fields, submitLabel, onSubmit, onReset }: Props) {
    const prefix = useId();
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [busy, setBusy] = useState(false);

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;

        const form = event.currentTarget;
        const input: FormValues = {};
        for (const field of fields) {
            const control = form.elements.namedItem(prefix + field.id) as HTMLInputElement;
            if (field.type === "checkbox") input[field.key] = control.checked;
            else if (field.type === "number" && control.value) input[field.key] = control.valueAsNumber;
            else input[field.key] = control.value;
        }

        const result = validateSubmission(fields, input);
        setErrors(result.errors);
        const invalid = fields.find(field => result.errors[field.key]);
        if (invalid) {
            (form.elements.namedItem(prefix + invalid.id) as HTMLElement).focus();
            return;
        }
        if (result.errors._form) return;

        setBusy(true);
        try {
            await onSubmit(result.values);
        } catch (error) {
            setErrors(error instanceof ApiError && error.fields ? error.fields : { _form: (error as Error).message });
        } finally {
            setBusy(false);
        }
    }

    return <form className="stack form-view" noValidate aria-busy={busy} onSubmit={submit}
        onInput={() => onReset?.()} onReset={() => { setErrors({}); onReset?.(); }}>
        {fields.map(field => {
            const id = prefix + field.id;
            const error = errors[field.key];
            const props = {
                id, name: id, disabled: busy, "aria-required": field.required,
                "aria-invalid": !!error, "aria-describedby": id + "-info"
            };
            const label = field.label + (field.required ? " *" : "");
            return <div key={field.id}>
                {field.type === "checkbox" ?
                    <label className="check"><input {...props} type="checkbox" />{label}</label> : <>
                        <label htmlFor={id}>{label}</label>
                        {field.type === "textarea" ? <textarea {...props} /> :
                            field.type === "select" ? <select {...props}>
                                <option value="">Choose an option</option>
                                {field.options?.map(option => <option key={option}>{option}</option>)}
                            </select> : <input {...props} type={field.type} step={field.type === "number" ? "any" : undefined} />}
                    </>}
                <div id={id + "-info"}>
                    {field.hint && <p>{field.hint}</p>}
                    {error && <p role="alert">{error}</p>}
                </div>
            </div>;
        })}
        {errors._form && <p role="alert">{errors._form}</p>}
        <div className="row">
            <button type="reset" disabled={busy}>Reset</button>
            <button className="primary" type="submit" disabled={busy}>{busy ? "Submitting…" : submitLabel}</button>
        </div>
    </form>;
}
