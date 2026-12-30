import { inspectTest, receiveWebhook } from "../controllers/webhook.controller";
import { limitPublic } from "../middleware/public.middleware";
import { Router } from "express";
import { ApiResponse, asyncHandler, CustomError } from "@n8n/auth";
import { prisma } from "@n8n/db";
import { enqueueWorkflow } from "@n8n/queue";
import { workflowSchema } from "@n8n/zod";
import { z } from "zod";
import { isProtected } from "../middleware/auth.middleware";

const router = Router();
const types = ["manualtrigger", "webhooktrigger", "scheduletrigger", "emailtrigger", "formtrigger"] as const;

router.get("/trigger/all", isProtected, asyncHandler(async (req, res) => {
    const saved = await prisma.trigger.findMany({ where: { userId: req.user!.id } });
    const defaults = types.map(type => ({ type, name: type.replace("trigger", "") }));
    res.json(new ApiResponse(200, "Triggers", [...defaults, ...saved]));
}));

router.post("/trigger/create", isProtected, asyncHandler(async (req, res) => {
    const input = z.object({ name: z.string().trim().min(1), type: z.enum(types) }).parse(req.body);
    const trigger = await prisma.trigger.create({ data: { ...input, userId: req.user!.id } });
    res.status(201).json(new ApiResponse(201, "Created", trigger));
}));

const webhook = asyncHandler(async (req, res) => {
    const id = z.coerce.number().int().positive().parse(req.params.workflowId);
    const workflow = await prisma.workflow.findFirstOrThrow({ where: { id, active: true, deletedAt: null } });
    const { nodes } = workflowSchema.parse(workflow);
    const node = nodes.find(item => item.id === req.params.nodeId && item.type === "webhooktrigger");
    if (!node || node.data.webhook || (node.data.parameters?.method && node.data.parameters.method !== req.method)) {
        throw new CustomError(404, "Webhook not found");
    }
    const run = await enqueueWorkflow(workflow, "webhook", {
        nodeId: node.id, method: req.method, webhookPayload: req.body, queryParams: req.query,
        headers: { contentType: req.get("content-type"), userAgent: req.get("user-agent") }
    });
    res.status(202).json(new ApiResponse(202, "Queued", run));
});

router.get("/hook-tests/:id", isProtected, inspectTest);
router.all("/hooks/:token", limitPublic, receiveWebhook);
router.route("/webhook/:workflowId/:nodeId").get(webhook).post(webhook);
export default router;
