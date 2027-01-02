import assert from "node:assert/strict";
import { prisma, loadCredential } from "@n8n/db";

const base = "http://127.0.0.1:" + (process.env.PORT || 3003) + "/api/v1";
const suffix = crypto.randomUUID() + "@example.test";

async function request(path: string, cookie = "", data?: object, status = 200) {
    const response = await fetch(base + path, {
        method: data ? "POST" : "GET",
        headers: { cookie, "Content-Type": "application/json" },
        body: JSON.stringify(data)
    });
    assert.equal(response.status, status, path);
    const result = await response.text();
    assert(!result.includes("refreshToken") && !result.includes("test-secret"));
    return { data: JSON.parse(result).data, cookie: response.headers.get("set-cookie")?.split(";")[0] };
}

try {
    await request("/auth/me", "", undefined, 401);
    for (const name of ["Alice", "Bob"]) {
        const body = { name, email: name + suffix, password: crypto.randomUUID() };
        await request("/auth/signup", "", body, 201);
        const { cookie } = await request("/auth/login", "", body);
        const user = (await request("/auth/me", cookie)).data;
        const credential = (await request("/cred/create", cookie, {
            name, application: "Telegram", data: { botToken: "test-secret" }
        }, 201)).data;
        assert.equal((await request("/cred/all", cookie)).data.length, 1);
        assert.equal((await loadCredential(user.id, credential.id, "Telegram")).botToken, "test-secret");
        await assert.rejects(loadCredential(user.id + 1, credential.id, "Telegram"));
        const data = { origin: "https://api.example.com", header: "X-Key", secret: "test-secret" };
        const application = "HTTP";
        for (const origin of ["http://example.com", "https://example.com/path"]) {
            await request("/cred/create", cookie, { name, application, data: { ...data, origin } }, 400);
        }
        const saved = (await request("/cred/create", cookie, { name, application, data }, 201)).data;
        await request("/cred/all", cookie);
        await request("/cred/test/" + saved.id, "", {}, 401);
        await request("/cred/test/missing", cookie, {}, 404);
        assert.deepEqual(await loadCredential(user.id, saved.id, application), data);
        await request("/auth/logout", cookie, {});
    }
    console.log("Account and credential checks passed");
} finally {
    await prisma.user.deleteMany({ where: { email: { endsWith: suffix } } });
    await prisma.$disconnect();
}
