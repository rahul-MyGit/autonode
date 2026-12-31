import { Cron } from "croner";
import { CustomError } from "@n8n/auth";
import { getUsage, prisma } from "@n8n/db";
import { enqueueWorkflow, refreshSchedules } from "@n8n/queue";
import { validateSubmission, workflowSchema } from "@n8n/zod";

function validateWorkflow(input: unknown) {
    const workflow = workflowSchema.parse(input);
    for (const node of workflow.nodes) {
        if (node.type !== "scheduletrigger") continue;
        const expression = node.data.cronExpression || "";
        try {
            if (!/^[0-9*,/? -]+$/.test(expression)) throw new Error();
            new Cron(expression, { paused: true });
        } catch {
            throw new CustomError(400, "Enter a valid cron schedule");
        }
    }
    return workflow;
}

function revokeLinks() {
    return { updateMany: { where: { revokedAt: null }, data: { revokedAt: new Date() } } };
}

export class WorkflowService {

    async usage(id: number, userId: number, settings?: { limit: number | null; minutes: number }) {
        if (settings) {
            await prisma.workflow.update({
                where: { id, userId, deletedAt: null },
                data: { callLimit: settings.limit, callMinutes: settings.minutes }
            });
        }
        return getUsage(id, userId);
    }

    async getAllUserWorkflows(userId: number) {
        const workflows = await prisma.workflow.findMany({ where: { userId, deletedAt: null }, orderBy: { createdAt: "desc" } });
        return workflows;
    }

    async saveWorkflow(userId: number, workflowData: unknown) {
        const validatedWorkflow = validateWorkflow(workflowData);

        const savedWorkflow = await prisma.workflow.create({
            data: {
                userId,
                name: validatedWorkflow.name,
                description: validatedWorkflow.description,
                active: validatedWorkflow.active,
                tags: validatedWorkflow.tags || [],
                nodes: validatedWorkflow.nodes,
                edges: validatedWorkflow.edges,
            },
        });

        await refreshSchedules(savedWorkflow.id);

        return {
            id: savedWorkflow.id,
            name: savedWorkflow.name,
            description: savedWorkflow.description,
            active: savedWorkflow.active,
            createdAt: savedWorkflow.createdAt,
        };
    }

    async getWorkflowById(workflowId: number, userId: number) {
        const workflow = await prisma.workflow.findUnique({ where: { id: workflowId, userId, deletedAt: null } });
        if (!workflow) throw new CustomError(404, "Workflow not found");
        return {
            id: workflow.id,
            name: workflow.name,
            description: workflow.description,
            active: workflow.active,
            nodes: workflow.nodes,
            edges: workflow.edges,
            tags: workflow.tags,
            createdAt: workflow.createdAt,
            updatedAt: workflow.updatedAt,
        };
    }

    async updateWorkflowById(workflowId: number, userId: number, workflowData: unknown) {
        const validatedWorkflow = validateWorkflow(workflowData);

        const updatedWorkflow = await prisma.workflow.update({
            where: { id: workflowId, userId, deletedAt: null },
            data: { ...validatedWorkflow, links: validatedWorkflow.active ? undefined : revokeLinks() },
        });

        await refreshSchedules(workflowId);

        return {
            id: updatedWorkflow.id,
            name: updatedWorkflow.name,
            description: updatedWorkflow.description,
            active: updatedWorkflow.active,
            createdAt: updatedWorkflow.createdAt,
        }
    }

    async deleteWorkflowById(workflowId: number, userId: number) {
        const deletedWorkflow = await prisma.workflow.update({
            where: { id: workflowId, userId },
            data: { deletedAt: new Date(), active: false, links: revokeLinks() },
        });
        await refreshSchedules(workflowId);
        return {
            id: deletedWorkflow.id,
            name: deletedWorkflow.name,
            description: deletedWorkflow.description,
            active: deletedWorkflow.active,
            createdAt: deletedWorkflow.createdAt,
            updatedAt: deletedWorkflow.updatedAt,
            deletedAt: deletedWorkflow.deletedAt
        }
    }

    async previewForm(workflowId: number, userId: number, nodeId: string, fields: unknown, draft?: unknown) {
        const saved = await this.getWorkflowById(workflowId, userId);
        const workflow = workflowSchema.parse(draft ?? saved);
        const form = workflow.nodes.find(node => node.id === nodeId);
        if (form?.type !== "formtrigger" || !form.data.fields) {
            throw new CustomError(400, "Select a form trigger");
        }

        const { values, errors } = validateSubmission(form.data.fields, fields);
        if (Object.keys(errors).length) return { errors };

        // Preview the editor snapshot without changing the saved graph or its schedules.
        const snapshot = { ...workflow, id: workflowId, userId, active: false };
        const run = await enqueueWorkflow(snapshot, "form", { nodeId, fields: values });
        return { run };
    }

    async executeWorkflow(workflowId: number, userId: number) {
        const workflow = await this.getWorkflowById(workflowId, userId);
        return enqueueWorkflow({ ...workflow, userId }, "manual");
    }
}

export const workflowService = new WorkflowService();
