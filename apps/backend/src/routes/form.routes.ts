import { limitForms } from "../middleware/form.middleware";
import { Router } from "express";
import { getForm, submitForm } from "../controllers/form.controller";

const router = Router();

router.get("/:token", getForm);
router.post("/:token", limitForms, submitForm);

export default router;
