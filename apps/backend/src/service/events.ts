import { createRedisClient } from "@n8n/redis";
import CONFIG from "@n8n/config";
import type { Server } from "node:http";
import { parse } from "cookie";
import jwt from "jsonwebtoken";
import { WebSocketServer, WebSocket } from "ws";

export async function startEvents(server: Server) {
    const sockets = new WebSocketServer({ noServer: true, maxPayload: 1024 });
    const clients = new Map<WebSocket, number>();
    const redis = createRedisClient();
    redis.on("error", error => console.error("Events", error.message));
    await redis.connect();
    await redis.subscribe("workflow.event", message => {
        const event = JSON.parse(message);
        for (const [client, userId] of clients) {
            if (event.userId === userId && client.readyState === WebSocket.OPEN) client.send(message);
        }
    });

    server.on("upgrade", (req, socket, head) => {
        if (req.url !== "/events" || req.headers.origin !== CONFIG.WEB_URL) return socket.destroy();
        try {
            const token = parse(req.headers.cookie || "").accessToken;
            const user = jwt.verify(token || "", CONFIG.AUTH_SECRET.ACCESS_TOKEN_SECRET);
            if (typeof user === "string" || !user.exp || !user.id) return socket.destroy();
            const expires = user.exp * 1000 - Date.now();
            sockets.handleUpgrade(req, socket, head, client => {
                clients.set(client, user.id);
                const timer = setTimeout(() => client.close(), expires);
                client.on("error", () => client.terminate());
                client.on("close", () => {
                    clients.delete(client);
                    clearTimeout(timer);
                });
            });
        } catch {
            socket.destroy();
        }
    });
}
