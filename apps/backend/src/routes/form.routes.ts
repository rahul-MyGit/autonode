import { limitPublic } from "../middleware/public.middleware";
import { Router } from "express";
import { getForm, submitForm } from "../controllers/form.controller";

const router = Router();

router.get("/:token", getForm);
router.post("/:token", limitPublic, submitForm);

export default router;
