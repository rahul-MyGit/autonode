import { chromium, expect } from "@playwright/test";
import { prisma } from "@n8n/db";

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
page.setDefaultTimeout(7000);
const email = crypto.randomUUID() + "@example.test";
const button = (name: string) => page.getByRole("button", { name, exact: true });
const label = (name: string) => page.getByLabel(name, { exact: true });
const action = page.getByRole("combobox", { name: "Action", exact: true });

try {
    await page.goto(process.env.WEB_URL + "/signup");
    await label("Name").fill("Account owner");
    await label("Email").fill(email);
    await label("Password").fill(crypto.randomUUID());
    await button("Sign up").click();
    await page.getByText("Create workflow").click();
    await button("Add form").click();
    await button("Add action").click();
    await action.selectOption("EditFields");
    await button("Select field").click();
    await label("Output name").fill("contact");
    await page.getByRole("combobox", { name: "Transform" }).selectOption("uppercase");
    await expect(page.locator("pre")).toContainText("ADA@EXAMPLE.COM");

    const form = page.locator(".node").filter({ hasText: "Form" });
    const edit = page.locator(".node").filter({ hasText: "Edit Fields" });
    await form.click();
    await button("Add action").click();
    const first = await edit.boundingBox();
    const second = await page.locator(".node").filter({ hasText: "Echo" }).boundingBox();
    expect(second!.y).toBeGreaterThan(first!.y + first!.height);

    await form.click();
    page.once("dialog", dialog => dialog.accept());
    await label("Output key").fill("address");
    await label("Active").check();
    await button("Save").click();
    await button("Publish forms").click();
    await expect(page.locator(".invalid .node")).toHaveText(/Edit Fields/);
    await expect(page.locator(".publishing [role=alert]")).toContainText('Choose a new input for "contact"');
    await page.getByRole("combobox", { name: "Input", exact: true }).selectOption({ label: "Form · fields.address" });
    await expect(page.locator(".invalid")).toHaveCount(0);
    await button("Save").click();
    await button("Publish forms").click();
    await expect(page.getByText("Live v1")).toBeVisible();

    await button("Add action").click();
    await action.selectOption("HttpRequest");
    await button("New credential").click();
    await label("Name").fill("Support API");
    await label("HTTPS origin").fill("https://api.example.com");
    const secret = crypto.randomUUID();
    await label("secret").fill(secret);
    await button("Save credential").click();
    await expect(page.getByText("Credential saved")).toBeVisible();
    await label("url").fill("https://api.example.com/orders");
    await page.getByRole("combobox", { name: "method", exact: true }).selectOption("POST");
    await label("Insert output into body").selectOption({ label: "Edit Fields · contact" });
    expect(await page.getByRole("textbox", { name: "body", exact: true }).inputValue()).toContain(".contact}}");
    await button("Save").click();
    await page.getByText("Saved", { exact: true }).waitFor();
    await page.getByText("Call limit", { exact: false }).click();
    await label("Max calls").fill("5");
    await button("Save limit").click();
    await expect(page.getByText("Limit saved")).toBeVisible();
    await page.reload();
    await expect(page.locator(".node")).toHaveCount(5);
    await expect(page.locator("summary")).toContainText("0 / 5");
    await page.locator(".node").filter({ hasText: "Form" }).click();
    await button("Preview form").click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Email").fill("ada@example.com");
    await button("Run test").click();
    await expect(dialog.getByRole("status")).toHaveText("Test · COMPLETED");
    await expect(dialog).toContainText("ADA@EXAMPLE.COM");
    await expect(dialog).toContainText("Sample HTTP response");
    const id = Number(page.url().split("/").at(-1));
    const workflow = await prisma.workflow.findUniqueOrThrow({ where: { id } });
    expect(workflow.callsUsed).toBe(0);
    expect(workflow.nodes.some(node => JSON.stringify(node).includes("credentialId"))).toBe(true);
    expect(JSON.stringify(workflow)).not.toContain(secret);
    console.log("Inline credentials, field mapping and preview passed");
} finally {
    await browser.close();
    const user = await prisma.user.findUnique({ where: { email } });
    if (user) {
        await prisma.workflow.deleteMany({ where: { userId: user.id } });
        await prisma.user.delete({ where: { email } });
    }
    await prisma.$disconnect();
}
