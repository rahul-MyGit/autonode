import { ApiResponse, asyncHandler } from "@n8n/auth";
import { z } from "zod";
import { formService } from "../service/form.service";

export const getForm = asyncHandler(async (req, res) => {
    const form = await formService.definition(String(req.params.token));
    res.set("Cache-Control", "no-store").json(new ApiResponse(200, "Form", form));
});

const submission = z.strictObject({
    version: z.number().int().positive(),
    submissionId: z.uuid(),
    fields: z.record(z.string(), z.unknown())
});

export const submitForm = asyncHandler(async (req, res) => {
    const { version, submissionId, fields } = submission.parse(req.body);
    const errors = await formService.submit(String(req.params.token), version, submissionId, fields);
    if (errors) {
        res.status(400).json(new ApiResponse(400, "Check the form fields", errors));
        return;
    }
    res.status(202).json(new ApiResponse(202, "Submission received", null));
});
