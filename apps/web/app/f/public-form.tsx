"use client";

import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import type { FormField, FormValues } from "@n8n/zod/form";
import { api, ApiError } from "../api";
import { Brand } from "../brand";
import { FormView } from "../form-view";

type Definition = {
    title: string;
    fields: FormField[];
    thankYou?: string;
    submissionId: string;
    version: number;
};

export function PublicForm({ token }: { token: string }) {
    const path = "/f/" + encodeURIComponent(token);
    const [form, setForm] = useState<Definition>();
    const [error, setError] = useState("");
    const [sent, setSent] = useState(false);

    useEffect(() => {
        let active = true;
        api<Definition>(path).then(data => {
            if (active) setForm(data);
        }).catch(error => {
            if (active) setError(error.message);
        });
        return () => { active = false; };
    }, [path]);

    async function submit(fields: FormValues) {
        if (!form || sent) return;
        try {
            await api(path, "POST", { fields, version: form.version, submissionId: form.submissionId });
            setSent(true);
        } catch (error) {
            if (!(error instanceof ApiError) || ![404, 409].includes(error.status)) throw error;
            setError(error.message);
        }
    }

    return <main className="center dots">
        <section className="panel stack public-form">
            <Brand />
            {error ? <>
                <h1>Form unavailable</h1>
                <p role="alert">{error}</p>
                <button onClick={() => window.location.reload()}>Reload form</button>
            </> : !form ? <p role="status">Loading form…</p> : sent ? <>
                <CheckCircle2 size={36} color="var(--green)" />
                <h1>Submission received</h1>
                <p role="status">{form.thankYou || "Thank you for your response."}</p>
            </> : <>
                <h1>{form.title}</h1>
                {form.fields.some(field => field.required) && <p>* Required fields</p>}
                <FormView fields={form.fields} submitLabel="Submit" onSubmit={submit} />
            </>}
        </section>
    </main>;
}
