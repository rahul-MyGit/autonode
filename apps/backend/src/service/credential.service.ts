import { prisma, encrypt } from "@n8n/db";
import { httpCredential } from "@n8n/zod";
import { z } from "zod";

export const providers = {
    Telegram: ["botToken"], WhatsApp: ["accountSid", "authToken", "fromNumber"],
    OpenAI: ["apiKey"], OpenRouter: ["apiKey"], Gemini: ["apiKey"],
    HTTP: ["secret"], Webhook: ["secret"], Resend: ["apiKey"], Gmail: []
};

const select = { id: true, name: true, application: true, updatedAt: true };
const input = z.object({
    name: z.string().trim().min(1),
    application: z.enum(providersKeys()),
    data: z.record(z.string(), z.string().min(1))
});

function providersKeys() {
    return Object.keys(providers) as (keyof typeof providers)[];
}

export const credentialService = {
    list(userId: number) {
        return prisma.credentails.findMany({ where: { userId }, select });
    },

    save(userId: number, body: unknown, id?: string) {
        const { name, application, data } = input.parse(body);
        for (const field of providers[application]) z.string().min(1).parse(data[field]);
        if (application === "Webhook") z.string().min(16).max(256).parse(data.secret);
        if (application === "Gmail") z.string().min(1).parse(data.refreshToken);

        const values = { name, application, data: encrypt(application === "HTTP" ? httpCredential.parse(data) : data) };
        if (id) return prisma.credentails.update({ where: { id, userId, application }, data: values, select });
        return prisma.credentails.create({ data: { ...values, userId, createdAt: new Date() }, select });
    },

    remove(userId: number, id: string) {
        return prisma.credentails.delete({ where: { id, userId }, select });
    }
};
