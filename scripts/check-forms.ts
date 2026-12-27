import { chromium, expect } from "@playwright/test";
import { prisma } from "@n8n/db";
import { authService } from "../apps/backend/src/service/auth.service";

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
const email = crypto.randomUUID() + "@example.test";
const other = await prisma.user.create({ data: { email: crypto.randomUUID() + "@example.test" } });
const button = (name: string) => page.getByRole("button", { name, exact: true });
const dialog = page.getByRole("dialog");
let previews = 0;
page.on("request", request => {
    if (request.method() === "POST" && request.url().includes("/workflow/preview/")) previews++;
});

try {
    await page.goto((process.env.WEB_URL || "http://localhost:3001") + "/signup");
    await page.getByLabel("Name").fill("Form tester");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(crypto.randomUUID());
    await button("Sign up").click();
    await page.getByText("Create workflow").click();
    await expect(page.locator(".node")).toHaveCount(1);
    await button("Add form").dragTo(page.locator(".react-flow__pane"), { targetPosition: { x: 140, y: 150 } });
    await page.getByLabel("Field label", { exact: true }).fill("Work email");
    await button("Add action").click();
    await page.locator(".inspector textarea").fill("Hi {{previousNode.fields.email}}");
    await button("Add action").click();
    await page.getByRole("combobox", { name: "Action", exact: true }).selectOption("WebHookNodeType");
    await button("Save").click();
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.locator(".node")).toHaveCount(4);

    await page.locator(".node").filter({ hasText: "Form" }).click();
    await button("Preview form").click();
    const input = dialog.getByLabel("Work email");
    await input.fill("invalid");
    await button("Run test").click();
    await expect(dialog.getByRole("alert")).toBeVisible();
    expect(previews).toBe(0);

    await input.fill("ada@example.com");
    const submitted = page.waitForRequest(req => req.method() === "POST" && req.url().includes("/workflow/preview/"));
    await button("Run test").click();
    const request = await submitted;
    await expect(dialog.getByRole("status")).toHaveText("Test · COMPLETED", { timeout: 10000 });
    await expect(dialog).toContainText("Hi ada@example.com");
    await expect(dialog).toContainText("Sample webhook response");
    expect(previews).toBe(1);
    await button("Reset").click();
    await expect(dialog.locator("pre")).toHaveCount(0);
    await expect(input).toHaveValue("");

    const second = await browser.newContext();
    const response = await second.request.post(request.url(), {
        headers: { Cookie: "accessToken=" + authService.generateAccessToken(other) },
        data: request.postDataJSON()
    });
    expect(response.status()).toBe(404);
    console.log("Private form preview passed");
} finally {
    await browser.close();
    const owner = await prisma.user.findUnique({ where: { email } });
    if (owner) await prisma.workflow.deleteMany({ where: { userId: owner.id } });
    await prisma.user.deleteMany({ where: { email: { in: [email, other.email] } } });
    await prisma.$disconnect();
}
