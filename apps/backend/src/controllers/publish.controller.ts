import { ApiResponse, asyncHandler } from "@n8n/auth";
import { z } from "zod";
import { publishService } from "../service/publish.service";

const id = z.coerce.number().int().positive();

export const publishWorkflow = asyncHandler(async (req, res) => {
    const version = await publishService.publish(id.parse(req.params.id), req.user!.id);
    res.status(201).json(new ApiResponse(201, "Workflow published", version));
});


export const getLinks = asyncHandler(async (req, res) => {
    const links = await publishService.links(id.parse(req.params.id), req.user!.id);
    res.json(new ApiResponse(200, "Published forms", links));
});

export const rotateLink = asyncHandler(async (req, res) => {
    const link = await publishService.rotate(id.parse(req.params.id), req.user!.id, id.parse(req.params.linkId));
    res.json(new ApiResponse(200, "Link rotated", link));
});

export const unpublishWorkflow = asyncHandler(async (req, res) => {
    await publishService.unpublish(id.parse(req.params.id), req.user!.id);
    res.json(new ApiResponse(200, "Workflow unpublished", null));
});
