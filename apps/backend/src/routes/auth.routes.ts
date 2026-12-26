import { googleStart, googleCallback } from "../controllers/google.controller";
import { Router } from "express";
import { login, signup, getUser, logout } from "../controllers/auth.controllers";
import { isProtected } from "../middleware/auth.middleware";

const router = Router();

router.post("/signup", signup);
router.post("/login", login);
router.get("/me", isProtected, getUser);
router.post("/logout", logout);

router.get("/google/login", googleStart);
router.get("/google", isProtected, googleStart);
router.get("/google/callback", googleCallback);

export default router;