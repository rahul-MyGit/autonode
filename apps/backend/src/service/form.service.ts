import { CustomError } from "@n8n/auth";
import { prisma, type Prisma } from "@n8n/db";
import { queueRun } from "@n8n/queue";
import { validateSubmission, workflowSchema } from "@n8n/zod";

export async function checkRunQuota(tx: Prisma.TransactionClient, userId: number) {
    const since = new Date(Date.now() - 86400000);
    const runs = await tx.workflowExecution.count({
        where: { userId, versionId: { not: null }, startedAt: { gte: since } }
    });
    if (runs >= 1000) throw new CustomError(429, "This form has reached its daily limit");
}

export async function resolveForm(token: string) {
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

type PublishedForm = Awaited<ReturnType<typeof resolveForm>>;

export function reserveSubmission({ link, snapshot }: PublishedForm, submissionId: string) {
    const { id: linkId, workflowId, versionId, nodeId } = link;
    const { userId } = link.workflow;
    return prisma.$transaction(async tx => {
        // Serialize the quota check and insertion across all forms owned by this user.
        await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
        const live = await tx.publicLink.findFirst({
            where: { id: linkId, revokedAt: null, workflow: { active: true, deletedAt: null } }
        });
        if (!live) throw new CustomError(404, "Form unavailable");
        const existing = await tx.workflowExecution.findUnique({
            where: { linkId_submissionId: { linkId, submissionId } }, select: { id: true, status: true }
        });
        if (existing) return { run: existing, created: false };
        if (live.versionId !== versionId) throw new CustomError(409, "Form changed. Reload and try again.");

        await checkRunQuota(tx, userId);
        const run = await tx.workflowExecution.create({ data: {
            userId, workflowId, workflowName: snapshot.name, versionId, linkId, submissionId,
            triggeredBy: "form", status: "QUEUED", nodeResults: [], metadata: { mode: "live", nodeId }
        } });
        return { run, created: true };
    });
}

export const formService = {
    async submit(token: string, version: number, submissionId: string, input: unknown) {
        const current = await resolveForm(token);
        const { link, snapshot, fields } = current;
        if (version !== link.version.number) throw new CustomError(409, "Form changed. Reload and try again.");
        const { values, errors } = validateSubmission(fields, input);
        if (Object.keys(errors).length) return errors;

        const { run, created } = await reserveSubmission(current, submissionId);
        if (!created) return;
        await queueRun({
            executionJobId: run.id, userId: link.workflow.userId, versionId: link.versionId,
            mode: "live", triggerBy: "form", triggerData: { nodeId: link.nodeId, fields: values },
            workflow: { ...snapshot, id: link.workflowId }
        });
    },

    async definition(token: string) {
        const { link, form, fields } = await resolveForm(token);
        return { submissionId: crypto.randomUUID(), title: form.label, fields, thankYou: form.thankYou, version: link.version.number };
    }
};
