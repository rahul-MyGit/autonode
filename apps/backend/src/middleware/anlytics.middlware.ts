import { monitoring } from "@n8n/monitoring";
import type { RequestHandler } from "express";

export const metrics = monitoring("backend");

export const AnlyticsIdMiddleware: RequestHandler = (req, res, next) => {
    const id = crypto.randomUUID();
    res.setHeader("X-Request-Id", id);
    const end = metrics.start(req.method, id);
    res.once("finish", () => end(String(res.statusCode)));
    next();
};
