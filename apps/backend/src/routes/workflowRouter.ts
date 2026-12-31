import executions from "./executions.routes";
import { Router } from "express";
import { isProtected } from "../middleware/auth.middleware";
import { getUsage, updateLimit, saveWorkflow, getWorkflow, getWorkflowById, updateWorkflowById, deleteWorkflowById, executeWorkflow, previewForm } from "../controllers/workflow.controller";

const router = Router();
router.use("/executions", executions);

router.post("/save", isProtected, saveWorkflow);
router.get("/", isProtected, getWorkflow);
router.get("/:id/usage", isProtected, getUsage);
router.put("/:id/usage", isProtected, updateLimit);
router.get("/:id" , isProtected, getWorkflowById);
router.put("/:id" , isProtected, updateWorkflowById);
router.delete("/:id" , isProtected, deleteWorkflowById);

router.post("/preview/:id", isProtected, previewForm);
router.post("/execute/:id", isProtected, executeWorkflow);


export default router;