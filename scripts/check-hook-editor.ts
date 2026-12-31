import { chromium, expect } from "@playwright/test";
import { prisma } from "@n8n/db";

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ permissions: ["clipboard-read", "clipboard-write"] });
const email = crypto.randomUUID() + "@example.test";
const button = (name: string) => page.getByRole("button", { name, exact: true });
const label = (name: string) => page.getByLabel(name, { exact: true });

try {
    await page.goto(process.env.WEB_URL + "/signup");
    await label("Name").fill("Webhook owner");
    await label("Email").fill(email);
    await label("Password").fill(crypto.randomUUID());
    await button("Sign up").click();
    await page.getByText("Create workflow").click();
    await label("Add trigger").selectOption({ label: "webhook" });
    await button("Add body field").click();
    await label("body key").fill("item");
    await button("Add action").click();
    await page.locator(".inspector textarea").fill("{{previousNode.body.item}}");
    await button("Save").click();
    await page.locator(".node").filter({ hasText: "webhook" }).click();
    await button("Create test URL").click();
    const test = await label("Test URL").inputValue();
    await button("Copy curl").click();
    const sample = await page.evaluate(() => navigator.clipboard.readText());
    expect(sample).toContain(test);
    expect(sample).toContain('"item":"example"');

    const client = await browser.newContext();
    const post = (url: string, data: object) => client.request.post(url, { data });
    expect((await post(test, {})).status()).toBe(400);
    await button("Inspect request").click();
    await expect(page.locator("pre")).toContainText("invalid_type");
    expect((await post(test, { item: "receipt" })).status()).toBe(202);
    await button("Inspect request").click();
    await expect(page.locator("pre")).toContainText("receipt");

    await label("Active").check();
    await button("Save").click();
    await button("Publish workflow").click();
    await expect(label("Test URL")).toHaveCount(0);
    const live = await page.locator(".publishing input").inputValue();
    expect(live).not.toBe(test);
    const response = await post(live, { item: "book" });
    expect(response.status()).toBe(202);
    expect(Object.keys(await response.json())).toEqual(["receipt"]);
    await page.getByText("Execution history", { exact: false }).click();
    await expect(page.getByText("Webhook v1", { exact: false })).toBeVisible();
    console.log("Webhook editor passed");
} finally {
    await browser.close();
    const user = await prisma.user.findUnique({ where: { email } });
    if (user) {
        await prisma.workflow.deleteMany({ where: { userId: user.id } });
        await prisma.user.delete({ where: { email } });
    }
    await prisma.$disconnect();
}
