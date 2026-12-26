"use client";

import { useEffect, useState } from "react";
import { api, type User } from "../../api";

export default function Profile() {
    const [user, setUser] = useState<User>();
    useEffect(() => { api<User>("/auth/me").then(setUser); }, []);

    async function logout() {
        await api("/auth/logout", "POST");
        window.location.assign("/signin");
    }

    return <section className="content stack">
        <h1>Profile</h1>
        {user && <div className="panel stack">
            <strong>{user.name}</strong>
            <span>{user.email}</span>
            <p>Joined {new Date(user.createdAt).toLocaleDateString()}</p>
            <button onClick={logout}>Sign out</button>
        </div>}
    </section>;
}
