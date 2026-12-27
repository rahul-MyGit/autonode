import { Router } from "express";
import { getForm } from "../controllers/form.controller";

const router = Router();

router.get("/:token", getForm);

export default router;
