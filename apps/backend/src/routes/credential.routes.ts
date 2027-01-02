import { checkCredential } from "../controllers/credential.controller";
import { Router } from "express";
import { ApiResponse, asyncHandler } from "@n8n/auth";
import { credentialService, providers } from "../service/credential.service";
import { isProtected } from "../middleware/auth.middleware";

const router = Router();
router.use(isProtected);
router.post("/test/:id", checkCredential);
router.get("/get-all", (req, res) => res.json(new ApiResponse(200, "Providers", providers)));

router.get("/all", asyncHandler(async (req, res) => {
    const credentials = await credentialService.list(req.user!.id);
    res.json(new ApiResponse(200, "Credentials", credentials));
}));

router.post("/create", asyncHandler(async (req, res) => {
    const credential = await credentialService.save(req.user!.id, req.body);
    res.status(201).json(new ApiResponse(201, "Created", credential));
}));

router.put("/update/:id", asyncHandler(async (req, res) => {
    const credential = await credentialService.save(req.user!.id, req.body, String(req.params.id));
    res.json(new ApiResponse(200, "Updated", credential));
}));

router.delete("/:id", asyncHandler(async (req, res) => {
    await credentialService.remove(req.user!.id, String(req.params.id));
    res.json(new ApiResponse(200, "Deleted", null));
}));

export default router;
