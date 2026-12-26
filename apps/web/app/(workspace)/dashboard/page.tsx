"use client";

import { Executions } from "./executions";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Credentials } from "./credentials";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Trash2, Workflow } from "lucide-react";
import { api, type Summary } from "../../api";

export default function Dashboard() {
    return <Suspense><Tabs /></Suspense>;
}

function Tabs() {
    const tab = useSearchParams().get("tab") || "workflows";
    return <section className="content stack">
        <h1>Dashboard</h1>
        <nav className="tabs">
            {["workflows", "credentials", "executions"].map(name =>
                <Link key={name} className={name === tab ? "current" : ""} href={"/dashboard?tab=" + name}>{name}</Link>
            )}
        </nav>
        {tab === "executions" ? <Executions /> : tab === "credentials" ? <Credentials /> : <Workflows />}
    </section>;
}

function Workflows() {
    const [items, setItems] = useState<Summary[]>();
    const [error, setError] = useState("");
    useEffect(() => {
        api<Summary[]>("/workflow").then(setItems).catch(error => setError(error.message));
    }, []);

    async function remove(item: Summary) {
        if (!confirm("Delete " + item.name + "?")) return;
        try {
            await api("/workflow/" + item.id, "DELETE");
            setItems(items?.filter(other => other.id !== item.id));
        } catch (error) {
            setError((error as Error).message);
        }
    }

    if (error) return <p role="alert">{error}</p>;
    if (!items) return <p>Loading workflows…</p>;
    if (!items.length) return <div className="panel empty stack">
        <Workflow size={36} />
        <h2>Create your first workflow</h2>
        <p>Start with a manual trigger and add an Echo action to try it out.</p>
        <Link href="/create" className="primary">Create workflow</Link>
    </div>;

    return <div className="panel list">
        {items.map(item => <div className="row" key={item.id}>
            <Link href={"/workflow/" + item.id}>
                <strong>{item.name}</strong>
                <p>Updated {new Date(item.updatedAt).toLocaleString()}</p>
            </Link>
            <span className={item.active ? "badge" : ""}>{item.active ? "Active" : "Inactive"}</span>
            <button aria-label="Delete workflow" onClick={() => remove(item)}><Trash2 size={16} /></button>
        </div>)}
    </div>;
}
