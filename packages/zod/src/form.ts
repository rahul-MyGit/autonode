import { z } from "zod";

export const fieldTypes = ["text", "email", "number", "textarea", "select", "checkbox"] as const;

const field = z.object({
    id: z.string().min(1).max(100),
    key: z.string().max(64).regex(/^[a-zA-Z][a-zA-Z0-9_]*$/, "Use a letter first, then letters, numbers or underscores")
        .refine(key => !["constructor", "prototype"].includes(key), "Choose another field key"),
    type: z.enum(fieldTypes),
    label: z.string().trim().min(1, "Enter a field label").max(100),
    hint: z.string().max(300).optional(),
    required: z.boolean(),
    options: z.array(z.string().trim().min(1).max(100)).max(100).optional()
}).refine(({ type, options }) => {
    if (type !== "select") return !options?.length;
    return !!options?.length && new Set(options).size === options.length;
}, "Select fields need one or more distinct options");

export const formFields = z.array(field).min(1, "Add a field").max(50)
    .refine(items => new Set(items.map(item => item.id)).size === items.length, "Duplicate field ID")
    .refine(items => new Set(items.map(item => item.key)).size === items.length, "Duplicate field key");

export type FormField = z.infer<typeof field>;
