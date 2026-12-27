import { ApiResponse, asyncHandler } from "@n8n/auth";
import { z } from "zod";
import { publishService } from "../service/publish.service";

const id = z.coerce.number().int().positive();

export const publishWorkflow = asyncHandler(async (req, res) => {
    const version = await publishService.publish(id.parse(req.params.id), req.user!.id);
    res.status(201).json(new ApiResponse(201, "Workflow published", version));
});
