import assert from "node:assert/strict";
import { prisma } from "@n8n/db";
import { authService } from "../apps/backend/src/service/auth.service";
import WebSocket from "ws";
import { once } from "node:events";

const host = "127.0.0.1:" + process.env.PORT;
const users = await Promise.all([1, 2].map(() => prisma.user.create({
    data: { email: crypto.randomUUID() + "@example.test" }
})));
const cookies = users.map(user => "accessToken=" + authService.generateAccessToken(user));
const clients = cookies.map(cookie => new WebSocket("ws://" + host + "/events", {
    headers: { Cookie: cookie, Origin: process.env.WEB_URL || "http://localhost:3001" }
}));
const events: any[][] = [[], []];
const api = (path: string, index = 0, body?: object) => fetch("http://" + host + "/api/v1/workflow/" + path, {
    method: body ? "POST" : "GET", headers: { Cookie: cookies[index]!, "Content-Type": "application/json" },
    body: JSON.stringify(body)
});

try {
    await Promise.all(clients.map((client, i) => {
        client.on("message", data => events[i]!.push(JSON.parse(data.toString())));
        return once(client, "open");
    }));
    const result = await api("save", 0, {
        name: "Socket test", active: false, edges: [],
        nodes: [{ id: "a", type: "manualtrigger", position: { x: 0, y: 0 }, data: { label: "Manual" } }]
    });
    const workflow = (await result.json() as any).data;
    const response = await api("execute/" + workflow.id, 0, {});
    assert.equal(response.status, 202);
    const { executionJobId } = (await response.json() as any).data;
    for (let i = 0; i < 50 && events[0]!.length < 4; i++) await Bun.sleep(100);
    assert.deepEqual(events[0]!.map(e => e.status), ["RUNNING", "RUNNING", "COMPLETED", "COMPLETED"]);
    assert.equal(events[1]!.length, 0);
    assert.equal((await api("executions/" + executionJobId, 1)).status, 404);
    for (const path of [executionJobId, "list?status=COMPLETED", "stats"]) {
        const data = await api("executions/" + path);
        assert.equal(data.status, 200);
        assert.match(await data.text(), /COMPLETED/);
    }
    console.log("Socket isolation, history, statistics and details passed");
} finally {
    clients.forEach(client => client.close());
    await prisma.workflow.deleteMany({ where: { userId: users[0]!.id } });
    await prisma.user.deleteMany({ where: { id: { in: users.map(user => user.id) } } });
    await prisma.$disconnect();
}
