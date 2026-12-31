import { z } from "zod";

export const transforms = ["keep", "trim", "uppercase", "lowercase", "number"] as const;

export const mappings = z.array(z.strictObject({
    key: z.string().regex(/^[A-Za-z][\w-]{0,63}$/, "Enter a field name")
        .refine(key => !["constructor", "prototype"].includes(key), "Choose another name"),
    source: z.string().min(1, "Choose an input").max(256),
    transform: z.enum(transforms)
})).min(1, "Select a field").max(50)
    .refine(items => new Set(items.map(item => item.key)).size === items.length, "Use unique field names");

export type Mapping = z.infer<typeof mappings>[number];

export function editFields(items: Mapping[], read: (path: string) => unknown) {
    const result: Record<string, unknown> = {};
    for (const { key, source, transform } of mappings.parse(items)) {
        const value = read(source);
        if (value === undefined) throw new Error("Missing output: " + source);
        if (transform === "keep") result[key] = value;
        else if (transform === "number") {
            if (!["number", "string"].includes(typeof value) || !String(value).trim() || !Number.isFinite(Number(value))) {
                throw new Error("Expected a number for " + key);
            }
            result[key] = Number(value);
        } else {
            if (typeof value !== "string") throw new Error("Expected text for " + key);
            if (transform === "trim") result[key] = value.trim();
            if (transform === "uppercase") result[key] = value.toUpperCase();
            if (transform === "lowercase") result[key] = value.toLowerCase();
        }
    }
    return result;
}
