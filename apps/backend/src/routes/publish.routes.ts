import { Router } from "express";
import { publishWorkflow } from "../controllers/publish.controller";
import { isProtected } from "../middleware/auth.middleware";

const router = Router();

router.post("/:id", isProtected, publishWorkflow);

export default router;
