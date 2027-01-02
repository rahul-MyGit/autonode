import { isDeepStrictEqual } from "node:util";
import { CustomError } from "@n8n/auth";
import { ZodError } from "zod";
import { workflowSchema } from "@n8n/zod";
import { prisma } from "@n8n/db";
import { publishedSnapshot } from "./snapshot";

export const publishService = {
    async links(workflowId: number, userId: number) {
        const workflow = await prisma.workflow.findUniqueOrThrow({
            where: { id: workflowId, userId, deletedAt: null },
            include: { links: { where: { revokedAt: null, expiresAt: null }, include: { version: true } } }
        });
        const version = workflow.links[0]?.version;
        if (!version || !workflow.active) return { links: [] };

        let changed = true;
        try {
            const { snapshot } = publishedSnapshot(workflow);
            changed = !isDeepStrictEqual(JSON.parse(JSON.stringify(snapshot)), version.snapshot);
        } catch (error) {
            // Incomplete drafts still need access to the live links.
            if (!(error instanceof CustomError || error instanceof ZodError)) throw error;
        }
        const { nodes } = workflowSchema.parse(version.snapshot);
        const links = workflow.links.map(({ id, nodeId, token }) => ({
            id, nodeId, token, webhook: nodes.find(node => node.id === nodeId)?.data.webhook
        }));
        return { links, number: version.number, changed };
    },

    rotate(workflowId: number, userId: number, id: number) {
        return prisma.$transaction(async tx => {
            const link = await tx.publicLink.update({
                where: { id, workflowId, revokedAt: null, expiresAt: null, workflow: { userId, active: true, deletedAt: null } },
                data: { revokedAt: new Date() }
            });
            return tx.publicLink.create({
                data: { workflowId, nodeId: link.nodeId, versionId: link.versionId },
                select: { token: true }
            });
        });
    },

    async unpublish(workflowId: number, userId: number) {
        await prisma.workflow.update({
            where: { id: workflowId, userId, deletedAt: null },
            data: { links: { updateMany: { where: { revokedAt: null }, data: { revokedAt: new Date() } } } }
        });
    },

    testLink(workflowId: number, userId: number, nodeId: string) {
        return prisma.$transaction(async tx => {
            await tx.$queryRaw`SELECT id FROM "Workflow" WHERE id = ${workflowId} AND "userId" = ${userId} FOR UPDATE`;
            const workflow = await tx.workflow.findUniqueOrThrow({ where: { id: workflowId, userId, deletedAt: null } });
            const { snapshot, triggers } = publishedSnapshot(workflow, true);
            if (!triggers.some(node => node.id === nodeId && node.type === "webhooktrigger")) {
                throw new CustomError(400, "Choose a webhook");
            }
            await tx.publicLink.updateMany({
                where: { workflowId, nodeId, expiresAt: { not: null }, revokedAt: null },
                data: { revokedAt: new Date() }
            });
            return tx.publicLink.create({
                data: { workflowId, nodeId, draft: snapshot, expiresAt: new Date(Date.now() + 600000) },
                select: { id: true, token: true, expiresAt: true }
            });
        });
    },

    publish(workflowId: number, userId: number) {
        return prisma.$transaction(async tx => {
            await tx.$queryRaw`SELECT id FROM "Workflow" WHERE id = ${workflowId} AND "userId" = ${userId} FOR UPDATE`;
            const draft = await tx.workflow.findUniqueOrThrow({
                where: { id: workflowId, userId, deletedAt: null },
                include: { links: { where: { revokedAt: null, expiresAt: null } }, versions: { select: { number: true }, orderBy: { number: "desc" }, take: 1 } }
            });
            const { snapshot, triggers, credentials } = publishedSnapshot(draft);
            for (const { nodeId, ...credential } of credentials) {
                const match = await tx.credentails.findFirst({ where: { ...credential, userId }, select: { id: true } });
                if (!match) throw new CustomError(400, "Choose an available " + credential.application + " credential", { nodeId });
            }

            const number = (draft.versions[0]?.number ?? 0) + 1;
            const version = await tx.workflowVersion.create({ data: { workflowId, snapshot, number } });
            await tx.publicLink.updateMany({
                where: { workflowId, revokedAt: null, expiresAt: null, nodeId: { notIn: triggers.map(trigger => trigger.id) } },
                data: { revokedAt: new Date() }
            });
            for (const { id: nodeId } of triggers) {
                const link = draft.links.find(item => item.nodeId === nodeId);
                const versionId = version.id;
                if (link) await tx.publicLink.update({ where: { id: link.id }, data: { versionId } });
                else await tx.publicLink.create({ data: { workflowId, nodeId, versionId } });
            }
            return { number };
        });
    }
};
