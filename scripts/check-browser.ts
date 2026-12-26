import { chromium, expect } from "@playwright/test";
import { prisma } from "@n8n/db";

const browser = await chromium.launch({ channel: "chrome" });
const email = crypto.randomUUID() + "@example.test";
const page = await browser.newPage();
page.setDefaultTimeout(10000);
page.on("pageerror", error => console.error(error.message));

try {
    await page.goto(process.env.WEB_URL || "http://localhost:3001");
    await page.getByText("Create an account").click();
    await page.getByLabel("Name").fill("Workflow tester");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(crypto.randomUUID());
    await page.getByRole("button", { name: "Sign up" }).click();
    await page.getByText("Create workflow").click();
    await page.getByLabel("Workflow name").fill("Browser test");
    await page.getByText("Add action").click();
    await page.getByLabel("message", { exact: false }).first().fill("Browser message");
    await page.getByText("Add action").click();
    await page.getByLabel("message", { exact: false }).first().fill("{{previousNode.message}}");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.locator(".node")).toHaveCount(3);
    await page.getByRole("button", { name: "Run", exact: true }).click();
    await expect(page.locator(".inspector > strong")).toHaveText("COMPLETED");
    await page.getByText("Execution history", { exact: false }).click();
    await page.locator(".run").first().click();
    await expect(page.locator("pre")).toContainText("Browser message");
    await page.getByRole("link", { name: "credentials" }).click();
    await page.getByLabel("Name", { exact: true }).fill("Test bot");
    await page.getByLabel("botToken").fill("mock");
    await page.getByText("Save credential").click();
    await page.getByText("Edit", { exact: true }).click();
    await page.getByLabel("Name", { exact: true }).fill("Renamed bot");
    await page.getByLabel("botToken").fill("replacement");
    await page.getByText("Save credential").click();
    await expect(page.getByText("Renamed bot")).toBeVisible();
    page.once("dialog", dialog => dialog.accept());
    await page.getByText("Delete", { exact: true }).click();
    await expect(page.getByText("No credentials saved.")).toBeVisible();
    console.log("Browser signup, edit, save, reload, run, history and credential CRUD passed");
} catch (error) {
    console.error((await page.locator("body").innerText()).slice(0, 600));
    throw error;
} finally {
    await browser.close();
    const user = await prisma.user.findUnique({ where: { email } });
    if (user) {
        await prisma.workflow.deleteMany({ where: { userId: user.id } });
        await prisma.user.delete({ where: { email } });
    }
    await prisma.$disconnect();
}
