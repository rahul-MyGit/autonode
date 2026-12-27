import forms from "./form.routes";
import publishing from "./publish.routes";
import triggers from "./trigger.routes";
import credentials from "./credential.routes";
import authRouter from "./auth.routes";
import workflowRouter from "./workflowRouter";
import { Router } from "express";

const router = Router();

router.use("/auth", authRouter);
router.use("/cred", credentials);
router.use("/workflow", workflowRouter);

router.use("/f", forms);
router.use("/publish", publishing);
router.use(triggers);
export default router;