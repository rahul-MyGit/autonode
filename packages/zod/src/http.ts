import { z } from "zod";

const reserved = /^(host|connection|content-.*|transfer-encoding|cookie|upgrade|expect|te|trailer|proxy-.*|forwarded|x-forwarded-.*|accept-encoding|constructor|prototype)$/i;

export const httpCredential = z.strictObject({
    origin: z.string().refine(value => {
        const url = URL.parse(value);
        if (url?.protocol !== "https:") return false;
        return value === url.origin || value === url.origin + "/";
    }, "Enter an HTTPS origin without a path").transform(value => new URL(value).origin),
    header: z.string().regex(/^[A-Za-z][A-Za-z0-9-]{0,63}$/).refine(key => !reserved.test(key), "Choose an API key header"),
    secret: z.string().regex(/^[!-~]{1,4096}$/, "Enter a token without spaces")
});

export const httpRequest = z.object({
    method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]),
    url: z.string().refine(value => {
        const url = URL.parse(value);
        return url?.protocol === "https:" && !url.username && !url.password && !url.hash && !value.includes("{{");
    }, "Use a fixed HTTPS URL without credentials"),
    timeoutMs: z.coerce.number().int().min(100).max(30000),
    query: z.string().optional(),
    body: z.string().optional()
}).refine(input => input.method !== "GET" || !input.body?.trim(), "GET cannot have a body");

export function mapJson(text: string, resolve: (value: string) => string) {
    try {
        return JSON.parse(text, (key, value) => {
            if (key.includes("{{")) throw new Error("Keep JSON keys fixed");
            return typeof value === "string" ? resolve(value) : value;
        });
    } catch (error) {
        if (error instanceof SyntaxError) throw new Error("Enter valid JSON with quoted templates");
        throw error;
    }
}

export function prepareRequest(input: Record<string, string>, resolve: (value: string) => string) {
    const { method, url, timeoutMs, query, body } = httpRequest.parse(input);
    const target = new URL(url);
    if (query?.trim()) {
        const values = z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).parse(mapJson(query, resolve));
        for (const [key, value] of Object.entries(values)) target.searchParams.set(key, String(value));
    }
    return { method, url: target, timeoutMs, body: body?.trim() ? JSON.stringify(mapJson(body, resolve)) : undefined };
}
