import { ApiResponse, asyncHandler } from "@n8n/auth";
import type { Response } from "express";
import { z } from "zod";
import { authService } from "../service/auth.service";
import { generateCookieOptions } from "../config/cookie";

const account = z.object({
    email: z.email(),
    password: z.string().min(1).max(72)
});

export function setSession(res: Response, session: Awaited<ReturnType<typeof authService.login>>) {
    res.cookie("accessToken", session.accessToken, generateCookieOptions());
    res.cookie("refreshToken", session.refreshToken, generateCookieOptions());
}

export const signup = asyncHandler(async (req, res) => {
    const { email, password, name } = account.extend({ name: z.string().trim().min(1) }).parse(req.body);
    const id = await authService.signup(email, password, name);
    res.status(201).json(new ApiResponse(201, "User created successfully", id));
});

export const login = asyncHandler(async (req, res) => {
    const { email, password } = account.parse(req.body);
    const session = await authService.login(email, password);
    setSession(res, session);
    res.json(new ApiResponse(200, "Login successful", session.user));
});

export const getUser = asyncHandler(async (req, res) => {
    const user = await authService.getUser(req.user!.id);
    res.json(new ApiResponse(200, "User fetched successfully", user));
});

export const logout = asyncHandler(async (req, res) => {
    res.clearCookie("accessToken");
    res.clearCookie("refreshToken");
    res.json(new ApiResponse(200, "Logged out successfully", null));
});
