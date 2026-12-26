type Fields = Record<string, string>;

export async function request(url: string, options: RequestInit) {
    const response = await fetch(url, { ...options, signal: AbortSignal.timeout(30000), redirect: "error" })
        .catch(() => { throw new Error("Provider connection failed"); });
    if (!response.ok) throw new Error("Provider returned HTTP " + response.status);
    return response.json();
}

export function sendMessage(provider: string, params: Fields, credentials: Fields) {
    const { chatId, message, parseMode, to, from, subject, html, text, replyTo } = params;
    const headers = { "Content-Type": "application/json" };
    if (provider === "Telegram") {
        return request("https://api.telegram.org/bot" + credentials.botToken + "/sendMessage", {
            method: "POST", headers, body: JSON.stringify({ chat_id: chatId, text: message, parse_mode: parseMode || undefined })
        });
    }
    if (provider === "WhatsApp") {
        const { accountSid, authToken, fromNumber } = credentials;
        const auth = Buffer.from(accountSid + ":" + authToken).toString("base64");
        const number = (value: string) => "whatsapp:" + value.replace(/^whatsapp:|[\s()-]/g, "");
        return request("https://api.twilio.com/2010-04-01/Accounts/" + accountSid + "/Messages.json", {
            method: "POST", headers: { Authorization: "Basic " + auth },
            body: new URLSearchParams({ From: number(fromNumber!), To: number(to!), Body: message! })
        });
    }
    if (provider === "Resend") {
        return request("https://api.resend.com/emails", {
            method: "POST", headers: { ...headers, Authorization: "Bearer " + credentials.apiKey },
            body: JSON.stringify({ to, from, subject, html, text, reply_to: replyTo })
        });
    }
    throw new Error("Unsupported provider");
}
