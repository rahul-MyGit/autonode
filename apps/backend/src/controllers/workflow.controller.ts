import { ApiResponse, asyncHandler } from "@n8n/auth";
import { z } from "zod";
import { workflowService } from "../service/workflow.service";

const id = z.coerce.number().int().positive();

export const saveWorkflow = asyncHandler(async (req, res) => {
    const workflow = await workflowService.saveWorkflow(req.user!.id, req.body);
    res.status(201).json(new ApiResponse(201, "Workflow saved", workflow));
});

export const getWorkflow = asyncHandler(async (req, res) => {
    const workflows = await workflowService.getAllUserWorkflows(req.user!.id);
    res.json(new ApiResponse(200, "Workflows", workflows));
});

export const getWorkflowById = asyncHandler(async (req, res) => {
    const workflow = await workflowService.getWorkflowById(id.parse(req.params.id), req.user!.id);
    res.json(new ApiResponse(200, "Workflow", workflow));
});

export const updateWorkflowById = asyncHandler(async (req, res) => {
    const workflow = await workflowService.updateWorkflowById(id.parse(req.params.id), req.user!.id, req.body);
    res.json(new ApiResponse(200, "Workflow updated", workflow));
});

export const deleteWorkflowById = asyncHandler(async (req, res) => {
    const workflow = await workflowService.deleteWorkflowById(id.parse(req.params.id), req.user!.id);
    res.json(new ApiResponse(200, "Workflow deleted", workflow));
});

export const executeWorkflow = asyncHandler(async (req, res) => {
    const execution = await workflowService.executeWorkflow(id.parse(req.params.id), req.user!.id);
    res.status(202).json(new ApiResponse(202, "Workflow queued", execution));
});
