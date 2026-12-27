import { ApiResponse, asyncHandler } from "@n8n/auth";
import { formService } from "../service/form.service";

export const getForm = asyncHandler(async (req, res) => {
    const form = await formService.definition(String(req.params.token));
    res.set("Cache-Control", "no-store").json(new ApiResponse(200, "Form", form));
});
