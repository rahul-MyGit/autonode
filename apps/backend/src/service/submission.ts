import { CustomError } from "@n8n/auth";
import { prisma, type Prisma, type PublicLink } from "@n8n/db";

async function checkRunQuota(tx: Prisma.TransactionClient, userId: number) {
    const since = new Date(Date.now() - 86400000);
    const runs = await tx.workflowExecution.count({
        where: { userId, OR: [{ versionId: { not: null } }, { linkId: { not: null } }], startedAt: { gte: since } }
    });
    if (runs >= 1000) throw new CustomError(429, "This account has reached its daily limit");
}

type Submission = {
    link: PublicLink & { workflow: { userId: number } };
    snapshot: { name: string };
};

export function reserveSubmission({ link, snapshot }: Submission, submissionId: string, triggeredBy: "form" | "webhook" = "form") {
    const { id: linkId, workflowId, versionId, nodeId } = link;
    const { userId } = link.workflow;
    const preview = !!link.expiresAt;
    return prisma.$transaction(async tx => {
        // Serialize the quota check and insertion across all links owned by this user.
        await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
        const live = await tx.publicLink.findFirst({
            where: {
                id: linkId, revokedAt: null, expiresAt: preview ? { gt: new Date() } : null,
                workflow: { active: preview ? undefined : true, deletedAt: null }
            }
        });
        if (!live) throw new CustomError(404, "Link unavailable");
        const existing = await tx.workflowExecution.findUnique({
            where: { linkId_submissionId: { linkId, submissionId } }, select: { id: true, status: true }
        });
        if (existing) return { run: existing, created: false };
        if (live.versionId !== versionId) throw new CustomError(409, "Link changed. Try again.");

        await checkRunQuota(tx, userId);
        const run = await tx.workflowExecution.create({ data: {
            userId, workflowId, workflowName: snapshot.name, versionId, linkId, submissionId,
            triggeredBy, status: "QUEUED", nodeResults: [], metadata: { mode: preview ? "preview" : "live", nodeId }
        } });
        return { run, created: true };
    });
}
