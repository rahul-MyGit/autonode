type Action = { name: string; provider?: string; fields: string[] };
export const actions: Record<string, Action> = {
    RespondNodeType: { name: "Respond to webhook", fields: ["status", "fields", "waitMs"] },
    EditFields: { name: "Edit Fields", fields: [] },
    EchoNodeType: { name: "Echo", fields: ["message"] },
    TelegramNodeType: { name: "Telegram", provider: "Telegram", fields: ["chatId", "message", "parseMode"] },
    WhatsAppNodeType: { name: "WhatsApp", provider: "WhatsApp", fields: ["to", "message"] },
    GmailTrigger: { name: "Read Gmail", provider: "Gmail", fields: [] },
    HttpRequest: { name: "HTTP Request", provider: "HTTP", fields: ["method", "url", "query", "body", "timeoutMs"] },
    WebHookNodeType: { name: "Call webhook", fields: ["url", "method", "headers", "body"] },
    ResendNodeType: { name: "Resend", provider: "Resend", fields: ["from", "to", "subject", "html", "text", "replyTo"] },
    openAiNodeType: { name: "OpenAI", provider: "OpenAI", fields: ["model", "prompt"] },
    openRouterNodeType: { name: "OpenRouter", provider: "OpenRouter", fields: ["model", "prompt"] },
    geminiNodeType: { name: "Gemini", provider: "Gemini", fields: ["model", "prompt"] }
};
