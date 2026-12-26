import { Router } from "express";
import { login, signup, getUser, logout } from "../controllers/auth.controllers";
import { isProtected } from "../middleware/auth.middleware";

const router = Router();

router.post("/signup", signup);
router.post("/login", login);
router.get("/me", isProtected, getUser);
router.post("/logout", logout);

export default router;