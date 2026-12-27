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

export type FormValues = Record<string, string | number | boolean>;

function valueSchema(field: FormField) {
    switch (field.type) {
        case "email": return z.email().max(254);
        case "number": return z.number().finite();
        case "checkbox": return z.boolean();
        case "select": return z.enum(field.options!);
        case "textarea": return z.string().max(5000);
        case "text": return z.string().max(500);
    }
}

export function validateSubmission(fields: FormField[], input: unknown) {
    const values: FormValues = {};
    const errors: Record<string, string> = {};
    if (!input || typeof input !== "object" || Array.isArray(input)) {
        errors._form = "Expected a form submission";
        return { values, errors };
    }

    const data = input as Record<string, unknown>;
    if (Object.keys(data).some(key => !fields.some(field => field.key === key))) {
        errors._form = "Unexpected form fields";
    }

    for (const field of fields) {
        const key = field.key;
        const value = Object.hasOwn(data, key) ? data[key] : undefined;
        if (value === undefined || (typeof value === "string" && !value.trim())) {
            if (field.required) errors[key] = "This field is required";
            continue;
        }
        const result = valueSchema(field).safeParse(value);
        if (result.success) values[key] = result.data;
        else errors[key] = result.error.issues[0]!.message;
    }
    return { values, errors };
}
