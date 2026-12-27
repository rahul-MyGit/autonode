import { expect, test } from "bun:test";
import { fieldTypes, formFields, validateSubmission, INodeSchema, type FormField } from "./index.js";

const email: FormField = { id: "a", key: "email", type: "email", label: "Email", required: true };
const node = { id: "start", position: { x: 0, y: 0 }, type: "formtrigger", data: { label: "Contact" } };

test("form fields round-trip independently of action parameters", () => {
    const fields = fieldTypes.map(type => ({
        ...email, key: type, id: type, type, ...(type === "select" ? { options: ["A", "B"] } : {})
    }));
    const form = { ...node, data: { ...node.data, fields } };
    expect(INodeSchema.parse(form)).toEqual(form);
    expect(INodeSchema.safeParse(node).success).toBe(false);
    for (const type of ["manualtrigger", "emailtrigger", "webhooktrigger", "scheduletrigger", "action"]) {
        const old = { ...node, type, data: { label: type, parameters: { message: "Hello" } } };
        expect(INodeSchema.parse(old)).toEqual(old);
    }
});

test("rejects ambiguous field IDs, keys and choices", () => {
    for (const other of [{ id: "b" }, { key: "address" }]) {
        expect(formFields.safeParse([email, { ...email, ...other }]).success).toBe(false);
    }
    for (const options of [[], ["a", " a "], [""]]) {
        expect(formFields.safeParse([{ ...email, type: "select", options }]).success).toBe(false);
    }
});

const fields = formFields.parse([
    email,
    { ...email, id: "b", key: "quantity", type: "number" },
    { ...email, id: "c", key: "updates", type: "checkbox" },
    { ...email, id: "d", key: "topic", type: "select", options: ["Support", "Sales"] },
    { ...email, id: "e", key: "details", type: "textarea", required: false }
]);

test("preserves false and zero, omitting optional blanks", () => {
    const values = { email: "user@example.com", quantity: 0, updates: false, topic: "Sales" };
    expect(validateSubmission(fields, { ...values, details: " " })).toEqual({ values, errors: {} });
});

test("reports all invalid inputs, including extra keys", () => {
    const bad = { email: "bad", updates: "false", topic: "Other", details: "x".repeat(5001), owner: 7 };
    const { errors } = validateSubmission(fields, bad);
    expect(Object.keys(errors).sort()).toEqual(["_form", "details", "email", "quantity", "topic", "updates"]);
    expect(validateSubmission(fields, null).errors._form).toBeDefined();
    expect(validateSubmission(fields, { quantity: Infinity }).errors.quantity).toBeDefined();
});
