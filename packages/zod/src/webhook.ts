import { z } from "zod";

export const methods = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
export const types = ["string", "number", "boolean"] as const;

const field = z.strictObject({
    key: z.string().max(64).regex(/^[a-zA-Z][\w-]*$/).refine(key => !["constructor", "prototype"].includes(key)),
    type: z.enum(types),
    required: z.boolean()
});
const rules = z.array(field).max(50).refine(items => new Set(items.map(item => item.key)).size === items.length,
    "Use unique webhook keys");

export const webhookSchema = z.strictObject({
    method: z.enum(methods),
    auth: z.enum(["public", "header", "signed"]),
    strict: z.boolean(),
    query: rules,
    body: rules
}).refine(hook => hook.method !== "GET" || !hook.body.length, "GET only accepts query fields");

export type Webhook = z.infer<typeof webhookSchema>;

export function parseFields(fields: Webhook["body"], input: unknown, strict: boolean, query = false) {
    const shape: Record<string, z.ZodType> = {};
    for (const { key, type, required } of fields) {
        let value: z.ZodType = z.string().min(1);
        if (type === "number") value = query ? z.string().trim().min(1).pipe(z.coerce.number()) : z.number();
        if (type === "boolean") value = query ? z.enum(["true", "false"]).transform(v => v === "true") : z.boolean();
        shape[key] = required ? value : value.optional();
    }
    return (strict ? z.strictObject(shape) : z.object(shape)).parse(input);
}

export const responseSchema = z.strictObject({
    status: z.enum(["200", "201"]),
    fields: z.string().transform(value => value.split(",").map(key => key.trim()))
        .pipe(z.array(z.enum(["message", "label", "content", "status", "ok"])).min(1).max(5)),
    waitMs: z.coerce.number().int().min(0).max(3000)
});
