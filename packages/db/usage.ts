import { prisma } from "./db";

const select = { callLimit: true, callMinutes: true, callsUsed: true, callsSince: true };

function usage(row: { callLimit: number | null; callMinutes: number; callsUsed: number; callsSince: Date }) {
    const reset = new Date(row.callsSince.getTime() + row.callMinutes * 60000);
    const expired = Date.now() >= reset.getTime();
    return {
        limit: row.callLimit, minutes: row.callMinutes,
        used: expired ? 0 : row.callsUsed, reset: expired ? null : reset
    };
}

export async function getUsage(id: number, userId: number) {
    return usage(await prisma.workflow.findUniqueOrThrow({ where: { id, userId, deletedAt: null }, select }));
}

export async function reserveCall(id: number, userId: number) {
    await prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM "Workflow" WHERE id = ${id} AND "userId" = ${userId} FOR UPDATE`;
        const row = await tx.workflow.findUnique({ where: { id, userId, deletedAt: null }, select });
        if (!row) throw new Error("Workflow unavailable");
        const { limit, used, minutes, reset } = usage(row);
        if (limit !== null && used >= limit) {
            throw new Error("Call limit reached (" + limit + " per " + minutes + " minutes)");
        }
        // Usage is independent of the draft's modification time.
        const since = reset ? row.callsSince : new Date();
        await tx.$executeRaw`UPDATE "Workflow" SET "callsUsed" = ${used + 1}, "callsSince" = ${since} WHERE id = ${id}`;
    });
}
