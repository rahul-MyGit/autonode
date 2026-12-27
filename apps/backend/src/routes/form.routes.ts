import { limitForms } from "../middleware/form.middleware";
import { Router } from "express";
import { getForm } from "../controllers/form.controller";

const router = Router();

router.get("/:token", getForm);
router.post("/:token", limitForms);

export default router;
