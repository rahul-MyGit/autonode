"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { api, base } from "./api";
import { Brand } from "./brand";

export function Account({ signup = false }: { signup?: boolean }) {
    const router = useRouter();
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        api("/auth/me").then(() => router.replace("/dashboard")).catch(() => {});
    }, [router]);

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setBusy(true);
        const data = Object.fromEntries(new FormData(event.currentTarget));
        try {
            if (signup) await api("/auth/signup", "POST", data);
            await api("/auth/login", "POST", data);
            router.replace("/dashboard");
        } catch (error) {
            setError((error as Error).message);
            setBusy(false);
        }
    }

    return <main className="center dots">
        <form className="panel stack auth" onSubmit={submit}>
            <Brand />
            <h1>{signup ? "Create account" : "Welcome back"}</h1>
            {signup && <label>Name<input name="name" required /></label>}
            <label>Email<input name="email" type="email" required /></label>
            <label>Password<input name="password" type="password" maxLength={72} required /></label>
            {error && <p role="alert">{error}</p>}
            <button className="primary" disabled={busy}>{signup ? "Sign up" : "Sign in"}</button>
            <a className="button" href={base + "/api/v1/auth/google/login"}>Continue with Google</a>
            <Link href={signup ? "/signin" : "/signup"}>{signup ? "Already registered? Sign in" : "Create an account"}</Link>
        </form>
    </main>;
}
