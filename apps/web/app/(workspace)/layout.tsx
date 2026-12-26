"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleUserRound, LayoutDashboard, Plus } from "lucide-react";
import { api, type User } from "../api";
import { Brand } from "../brand";

export default function Workspace({ children }: { children: ReactNode }) {
    const router = useRouter();
    const [user, setUser] = useState<User>();
    useEffect(() => {
        api<User>("/auth/me").then(setUser).catch(() => router.replace("/signin"));
    }, [router]);

    if (!user) return <main className="center">Opening workspace…</main>;
    return <div className="workspace">
        <aside>
            <Brand />
            <Link className="primary" href="/create"><Plus />New workflow</Link>
            <Link href="/dashboard"><LayoutDashboard />Dashboard</Link>
            <Link href="/profile"><CircleUserRound />{user.name || user.email}</Link>
        </aside>
        <main>{children}</main>
    </div>;
}
