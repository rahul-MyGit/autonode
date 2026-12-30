import { CustomError } from "@n8n/auth";
import { prisma } from "@n8n/db";
import { queueRun } from "@n8n/queue";
import { validateSubmission, workflowSchema } from "@n8n/zod";
import { reserveSubmission } from "./submission";

export async function resolveForm(token: string) {
    const link = await prisma.publicLink.findFirst({
        where: { token, revokedAt: null, workflow: { active: true, deletedAt: null } },
        include: { version: true, workflow: { select: { userId: true } } }
    });
    if (!link?.version) throw new CustomError(404, "Form unavailable");
    const snapshot = workflowSchema.parse(link.version.snapshot);
    const form = snapshot.nodes.find(node => node.id === link.nodeId && node.type === "formtrigger");
    if (!form?.data.fields) throw new CustomError(404, "Form unavailable");
    return { link: { ...link, version: link.version }, snapshot, form: form.data, fields: form.data.fields };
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
            executionJobId: run.id, userId: link.workflow.userId, versionId: link.version.id,
            mode: "live", triggerBy: "form", triggerData: { nodeId: link.nodeId, fields: values },
            workflow: { ...snapshot, id: link.workflowId }
        });
    },

    async definition(token: string) {
        const { link, form, fields } = await resolveForm(token);
        return { submissionId: crypto.randomUUID(), title: form.label, fields, thankYou: form.thankYou, version: link.version.number };
    }
};
