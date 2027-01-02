import { CustomError } from "@n8n/auth";
import { loadCredential, prisma } from "@n8n/db";
import { authenticatedRequest } from "@n8n/http";
import { prepareRequest } from "@n8n/zod";

type Fields = Record<string, string>;

async function probe(url: string, headers: Fields = {}, body?: URLSearchParams) {
    const response = await fetch(url, {
        headers, method: body ? "POST" : "GET", body, redirect: "error", signal: AbortSignal.timeout(10000)
    });
    await response.body?.cancel();
    if (!response.ok) throw new CustomError(400, "Connection returned HTTP " + response.status);
}

async function check(provider: string, data: Fields, url?: string) {
    const bearer = { Authorization: "Bearer " + data.apiKey };
    switch (provider) {
        case "HTTP":
            await authenticatedRequest(prepareRequest({
                url: url || data.origin!, method: "GET", timeoutMs: "10000"
            }, value => value), data);
            return;
        case "OpenAI": return probe("https://api.openai.com/v1/models", bearer);
        case "OpenRouter": return probe("https://openrouter.ai/api/v1/key", bearer);
        case "Gemini": return probe("https://generativelanguage.googleapis.com/v1beta/models", { "x-goog-api-key": data.apiKey! });
        case "Telegram": return probe("https://api.telegram.org/bot" + data.botToken + "/getMe");
        case "Resend": return probe("https://api.resend.com/domains", bearer);
        case "WhatsApp": {
            const auth = Buffer.from(data.accountSid + ":" + data.authToken).toString("base64");
            return probe("https://api.twilio.com/2010-04-01/Accounts/" + data.accountSid + ".json", { Authorization: "Basic " + auth });
        }
        case "Gmail": return probe("https://oauth2.googleapis.com/token", {}, new URLSearchParams({
            client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!,
            refresh_token: data.refreshToken!, grant_type: "refresh_token"
        }));
        default: throw new CustomError(400, "Use the webhook tester for incoming requests");
    }
}

export async function testConnection(userId: number, id: string, url?: string) {
    const row = await prisma.credentails.findFirstOrThrow({ where: { userId, id }, select: { application: true } });
    if (!row.application) throw new CustomError(400, "Select a provider");
    try {
        const data = await loadCredential(userId, id, row.application);
        await check(row.application, data, url);
    } catch (error) {
        if (error instanceof CustomError) throw error;
        throw new CustomError(400, "Connection failed. Check the credential, origin and provider permissions.");
    }
}
