type Fields = Record<string, string>;

export function redact<T>(output: T, ...secrets: string[]): T {
    function clean(value: unknown): unknown {
        if (typeof value === "string") {
            return secrets.reduce((text, secret) => secret ? text.replaceAll(secret, "[redacted]") : text, value);
        }
        if (Array.isArray(value)) return value.map(clean);
        if (!value || typeof value !== "object") return value;
        return Object.fromEntries(Object.entries(value).map(([key, item]) => [clean(key), clean(item)]));
    }
    return clean(output) as T;
}

export async function request(url: string, options: RequestInit) {
    const response = await fetch(url, { ...options, signal: AbortSignal.timeout(30000), redirect: "error" })
        .catch(() => { throw new Error("Provider connection failed"); });
    if (!response.ok) throw new Error("Provider returned HTTP " + response.status);
    return response.json().catch(() => { throw new Error("Provider returned invalid JSON"); });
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

export async function complete(provider: string, params: Fields, apiKey: string) {
    const { model, prompt } = params;
    if (!model || !prompt) throw new Error("Model and prompt required");
    const headers = { "Content-Type": "application/json" };
    let content: string | undefined;
    if (provider === "Gemini") {
        const url = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model);
        const response = await request(url + ":generateContent", {
            method: "POST", headers: { ...headers, "x-goog-api-key": apiKey },
            body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
        }) as { candidates?: { content: { parts: { text: string }[] } }[] };
        content = response.candidates?.[0]?.content.parts.map(part => part.text).join("");
    } else {
        const base = provider === "OpenAI" ? "https://api.openai.com" : "https://openrouter.ai/api";
        const response = await request(base + "/v1/chat/completions", {
            method: "POST", headers: { ...headers, Authorization: "Bearer " + apiKey },
            body: JSON.stringify({ model, messages: [{ role: "user", content: prompt }] })
        }) as { choices?: { message: { content: string } }[] };
        content = response.choices?.[0]?.message.content;
    }
    if (!content) throw new Error("Empty AI response");
    return redact({ content, provider, model }, apiKey);
}
