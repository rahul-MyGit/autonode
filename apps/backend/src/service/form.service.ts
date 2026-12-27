import { CustomError } from "@n8n/auth";
import { prisma, type Prisma } from "@n8n/db";
import { workflowSchema } from "@n8n/zod";

export async function checkRunQuota(tx: Prisma.TransactionClient, userId: number) {
    const since = new Date(Date.now() - 86400000);
    const runs = await tx.workflowExecution.count({
        where: { userId, versionId: { not: null }, startedAt: { gte: since } }
    });
    if (runs >= 1000) throw new CustomError(429, "This form has reached its daily limit");
}

async function resolveForm(token: string) {
    const link = await prisma.publicLink.findFirst({
        where: { token, revokedAt: null, workflow: { active: true, deletedAt: null } },
        include: { version: true, workflow: { select: { userId: true } } }
    });
    if (!link) throw new CustomError(404, "Form unavailable");
    const snapshot = workflowSchema.parse(link.version.snapshot);
    const form = snapshot.nodes.find(node => node.id === link.nodeId && node.type === "formtrigger");
    if (!form?.data.fields) throw new CustomError(404, "Form unavailable");
    return { link, snapshot, form: form.data, fields: form.data.fields };
}

export const formService = {
    async definition(token: string) {
        const { link, form, fields } = await resolveForm(token);
        return { title: form.label, fields, thankYou: form.thankYou, version: link.version.number };
    }
};
