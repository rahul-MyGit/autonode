import { CustomError } from "@n8n/auth";
import { prisma } from "@n8n/db";
import { publishedSnapshot } from "./snapshot";

export const publishService = {
    publish(workflowId: number, userId: number) {
        return prisma.$transaction(async tx => {
            await tx.$queryRaw`SELECT id FROM "Workflow" WHERE id = ${workflowId} AND "userId" = ${userId} FOR UPDATE`;
            const draft = await tx.workflow.findUniqueOrThrow({
                where: { id: workflowId, userId, deletedAt: null },
                include: { links: { where: { revokedAt: null } }, versions: { select: { number: true }, orderBy: { number: "desc" }, take: 1 } }
            });
            const { snapshot, forms, credentials } = publishedSnapshot(draft);
            for (const credential of credentials) {
                const match = await tx.credentails.findFirst({ where: { ...credential, userId }, select: { id: true } });
                if (!match) throw new CustomError(400, "Credential unavailable");
            }

            const number = (draft.versions[0]?.number ?? 0) + 1;
            const version = await tx.workflowVersion.create({ data: { workflowId, snapshot, number } });
            await tx.publicLink.updateMany({
                where: { workflowId, revokedAt: null, nodeId: { notIn: forms.map(form => form.id) } },
                data: { revokedAt: new Date() }
            });
            for (const { id: nodeId } of forms) {
                const link = draft.links.find(item => item.nodeId === nodeId);
                const versionId = version.id;
                if (link) await tx.publicLink.update({ where: { id: link.id }, data: { versionId } });
                else await tx.publicLink.create({ data: { workflowId, nodeId, versionId } });
            }
            return { number };
        });
    }
};
