import { expect, test } from "bun:test";
import { fieldTypes, formFields, INodeSchema, type FormField } from "./index";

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
