import { Router } from "express";
import { createTestLink, getLinks, publishWorkflow, rotateLink, unpublishWorkflow } from "../controllers/publish.controller";
import { isProtected } from "../middleware/auth.middleware";

const router = Router();

router.post("/:id/test", isProtected, createTestLink);
router.get("/:id", isProtected, getLinks);
router.post("/:id", isProtected, publishWorkflow);
router.post("/:id/rotate/:linkId", isProtected, rotateLink);
router.delete("/:id", isProtected, unpublishWorkflow);

export default router;
