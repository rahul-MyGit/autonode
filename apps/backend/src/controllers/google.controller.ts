import { asyncHandler, CustomError } from "@n8n/auth";
import CONFIG from "@n8n/config";
import jwt from "jsonwebtoken";
import { googleAccount, googleUrl } from "../service/google.service";
import { generateCookieOptions } from "../config/cookie";
import { setSession } from "./auth.controllers";

export const googleStart = asyncHandler(async (req, res) => {
    const state = crypto.randomUUID();
    const userId = req.user?.id;
    const url = googleUrl(state, Boolean(userId));
    res.cookie("oauthState", JSON.stringify({ state, userId }), { ...generateCookieOptions(), maxAge: 600000 });
    res.redirect(url);
});

export const googleCallback = asyncHandler(async (req, res) => {
    const { state, userId } = JSON.parse(req.cookies.oauthState || "{}");
    res.clearCookie("oauthState");
    if (!state || state !== req.query.state || typeof req.query.code !== "string") {
        throw new CustomError(400, "Invalid Google callback");
    }
    if (userId) {
        const token = jwt.verify(req.cookies.accessToken, CONFIG.AUTH_SECRET.ACCESS_TOKEN_SECRET);
        if (typeof token === "string" || token.id !== userId) throw new CustomError(401, "Sign in again");
    }
    const session = await googleAccount(req.query.code, userId);
    if (session) setSession(res, session);
    res.redirect(CONFIG.WEB_URL + (userId ? "/dashboard?tab=credentials" : "/dashboard"));
});
