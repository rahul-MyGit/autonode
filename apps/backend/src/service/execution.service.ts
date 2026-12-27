import { prisma } from "@n8n/db";
import { z } from "zod";

const filters = z.object({
    workflowId: z.coerce.number().int().positive().optional(),
    status: z.enum(["QUEUED", "RUNNING", "COMPLETED", "FAILED", "CANCELLED"]).optional(),
    startDate: z.coerce.date().optional(),
    endDate: z.coerce.date().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().min(0).default(0)
});

function query(userId: number, input: unknown) {
    const { limit, offset, startDate, endDate, ...fields } = filters.parse(input);
    const where = { userId, ...fields, startedAt: { gte: startDate, lte: endDate } };
    return { where, take: limit, skip: offset };
}

export const executionService = {
    async list(userId: number, input: unknown) {
        const options = query(userId, input);
        const [runs, total] = await prisma.$transaction([
            prisma.workflowExecution.findMany({
                ...options, orderBy: [{ startedAt: "desc" }, { id: "desc" }],
                include: { version: { select: { number: true } } },
                omit: { nodeResults: true, metadata: true }
            }),
            prisma.workflowExecution.count({ where: options.where })
        ]);
        return { runs, total };
    },

    details(userId: number, id: string) {
        return prisma.workflowExecution.findUniqueOrThrow({ where: { userId, id } });
    },

    stats(userId: number, input: unknown) {
        const { where } = query(userId, input);
        return prisma.workflowExecution.groupBy({
            where, by: ["status"], _count: true, _avg: { duration: true }
        });
    }
};
