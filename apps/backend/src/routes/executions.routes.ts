import { Router } from "express";
import { ApiResponse, asyncHandler } from "@n8n/auth";
import { executionService } from "../service/execution.service";
import { isProtected } from "../middleware/auth.middleware";

const router = Router();
router.use(isProtected);

router.get("/list", asyncHandler(async (req, res) => {
    const page = await executionService.list(req.user!.id, req.query);
    res.json(new ApiResponse(200, "Executions", page));
}));

router.get("/stats", asyncHandler(async (req, res) => {
    const stats = await executionService.stats(req.user!.id, req.query);
    res.json(new ApiResponse(200, "Statistics", stats));
}));

router.get("/:id", asyncHandler(async (req, res) => {
    const run = await executionService.details(req.user!.id, String(req.params.id));
    res.json(new ApiResponse(200, "Execution", run));
}));

export default router;
