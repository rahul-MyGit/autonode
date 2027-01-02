import { redact, request } from "./providers";

type Part = {
    mimeType: string;
    body?: { data?: string };
    parts?: Part[];
    headers?: { name: string; value: string }[];
};

function text(part: Part): string {
    if (part.mimeType === "text/plain" && part.body?.data) {
        return Buffer.from(part.body.data, "base64url").toString();
    }
    return part.parts?.map(text).filter(Boolean).join("\n") || "";
}

export async function inbox(refreshToken: string, after?: number) {
    const token = await request("https://oauth2.googleapis.com/token", {
        method: "POST", body: new URLSearchParams({
            client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!,
            refresh_token: refreshToken, grant_type: "refresh_token"
        })
    }) as { access_token: string };
    const headers = { Authorization: "Bearer " + token.access_token };
    const base = "https://gmail.googleapis.com/gmail/v1/users/me/messages";
    const query = new URLSearchParams({ labelIds: "INBOX", maxResults: after ? "100" : "1" });
    if (after) query.set("q", "after:" + after);
    const messages = [];
    do {
        const page = await request(base + "?" + query, { headers }) as {
            messages?: { id: string }[]; nextPageToken?: string;
        };
        for (const { id } of page.messages || []) {
            const mail = await request(base + "/" + id, { headers }) as { payload: Part; snippet: string };
            const field = (name: string) => mail.payload.headers?.find(h => h.name === name)?.value;
            messages.push({ id, from: field("From"), subject: field("Subject"), content: text(mail.payload) || mail.snippet });
        }
        if (!after || !page.nextPageToken) break;
        query.set("pageToken", page.nextPageToken);
    } while (true);
    return redact(messages.reverse(), refreshToken, token.access_token);
}
