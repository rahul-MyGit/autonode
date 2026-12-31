import { ApiResponse, asyncHandler } from "@n8n/auth";
import { z } from "zod";
import { testConnection } from "../service/connection.service";

export const checkCredential = asyncHandler(async (req, res) => {
    const { url } = z.object({ url: z.string().optional() }).parse(req.body ?? {});
    await testConnection(req.user!.id, String(req.params.id), url);
    res.json(new ApiResponse(200, "Connection succeeded", null));
});
