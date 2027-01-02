import { CustomError } from "@n8n/auth";
import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";

export const errorHandlerMiddleware: ErrorRequestHandler = (err, req, res, next) => {
    if (res.headersSent) return next(err);
    let status = 500;
    let message = "Internal server error";
    if (err.type === "encoding.unsupported") {
        status = 415;
        message = "Unsupported encoding";
    } else if (err.type === "entity.too.large") {
        status = 413;
        message = "Submission too large";
    } else if (err.type === "entity.parse.failed") {
        status = 400;
        message = "Invalid JSON";
    } else if (err instanceof CustomError && err.statusCode < 500) {
        res.status(err.statusCode).json({ success: false, message: err.message, data: err.data ?? undefined });
        return;
    } else if (err instanceof ZodError) {
        status = 400;
        message = err.issues[0]?.message || "Invalid input";
    } else if (err.code === "P2025") {
        status = 404;
        message = "Not found";
    }
    res.status(status).json({ success: false, message });
};
