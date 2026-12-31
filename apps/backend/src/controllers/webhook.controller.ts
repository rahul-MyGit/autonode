import { z } from "zod";
import { ApiResponse, asyncHandler } from "@n8n/auth";
import { acceptWebhook, testResult } from "../service/webhook.service";

export const receiveWebhook = asyncHandler(async (req, res) => {
    const result = await acceptWebhook(String(req.params.token), {
        method: req.method, url: req.originalUrl, query: req.query,
        raw: req.body ?? Buffer.alloc(0),
        contentType: req.get("content-type")?.split(";")[0]?.trim().toLowerCase(),
        userAgent: req.get("user-agent"),
        requestId: req.get("idempotency-key"),
        key: req.get("x-webhook-key"),
        signature: req.get("x-webhook-signature"),
        timestamp: req.get("x-webhook-timestamp")
    });
    res.set("Cache-Control", "no-store").status(result.status).json(result.body);
});

export const inspectTest = asyncHandler(async (req, res) => {
    const id = z.coerce.number().int().positive().parse(req.params.id);
    const result = await testResult(req.user!.id, id);
    res.set("Cache-Control", "no-store").json(new ApiResponse(200, "Webhook test", result));
});
