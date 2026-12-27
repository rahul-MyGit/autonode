import { chromium, expect } from "@playwright/test";
import { prisma } from "@n8n/db";

const browser = await chromium.launch({ channel: "chrome" });
const owner = await browser.newPage();
const guest = await browser.newPage({ viewport: { width: 375, height: 760 } });
const email = crypto.randomUUID() + "@example.test";
const button = (name: string) => owner.getByRole("button", { name, exact: true });
const web = process.env.WEB_URL || "http://localhost:3001";
const api = "http://localhost:" + process.env.PORT + "/api/v1";
owner.on("dialog", dialog => dialog.accept());

async function addField(label: string) {
    await button("Add field").click();
    await owner.getByLabel("Field label").fill(label);
    await owner.getByLabel("Output key").fill(label.toLowerCase());
    await owner.getByLabel("Required", { exact: true }).check();
}

try {
    await owner.goto(web + "/signup");
    await owner.getByLabel("Name").fill("Form owner");
    await owner.getByLabel("Email").fill(email);
    await owner.getByLabel("Password").fill(crypto.randomUUID());
    await button("Sign up").click();
    await owner.getByText("Create workflow").click();
    await expect(owner.locator(".node")).toHaveCount(1);
    await button("Add form").click();
    await owner.getByLabel("Thank-you message").fill("We received your issue.");
    await addField("Name");
    await button("Move Name up").click();
    await addField("Issue");
    await owner.getByLabel("Field type").selectOption("textarea");
    await button("Add action").click();
    const message = owner.locator(".inspector textarea");
    await message.fill("{{previousNode.fields.name}} / {{previousNode.fields.email}} / {{previousNode.fields.issue}}");
    await owner.getByLabel("Active", { exact: true }).check();
    await button("Save").click();
    await button("Publish forms").click();
    await expect(owner.getByText("Live v1")).toBeVisible();
    const url = await owner.locator(".publishing input").inputValue();

    await message.fill("Private draft");
    await button("Save").click();
    await expect(owner.getByText("Draft changes")).toBeVisible();
    await guest.goto(url);
    await guest.getByLabel("Name").fill("Ada");
    await guest.getByLabel("Email").fill("ada@example.com");
    await guest.getByLabel("Issue").fill("Missing receipt");
    await guest.getByRole("button", { name: "Submit", exact: true }).dblclick();
    await expect(guest.getByRole("status")).toHaveText("We received your issue.");
    await expect(guest.locator("body")).not.toContainText("ada@example.com");

    const workflowId = Number(owner.url().split("/").at(-1));
    const where = { workflowId };
    await expect.poll(() => prisma.workflowExecution.count({ where: { workflowId, status: "COMPLETED" } })).toBe(1);
    expect(await prisma.workflowExecution.count({ where })).toBe(1);
    const run = await prisma.workflowExecution.findFirstOrThrow({ where });
    expect(JSON.stringify(run.nodeResults)).toContain("Ada / ada@example.com / Missing receipt");
    expect((await guest.request.get(api + "/workflow/executions/" + run.id)).status()).toBe(401);
    expect((await guest.request.get(api + "/publish/" + workflowId)).status()).toBe(401);

    await guest.reload();
    await guest.getByLabel("Name").fill("Grace");
    await guest.getByLabel("Email").fill("grace@example.com");
    await guest.getByLabel("Issue").fill("Follow up");
    await button("Unpublish").click();
    await expect(button("Publish forms")).toBeEnabled();
    await guest.getByRole("button", { name: "Submit", exact: true }).click();
    await expect(guest.getByRole("heading", { name: "Form unavailable" })).toBeVisible();
    await guest.reload();
    await expect(guest.getByRole("heading", { name: "Form unavailable" })).toBeVisible();
    expect(await prisma.workflowExecution.count({ where })).toBe(1);

    await owner.getByText("Execution history", { exact: false }).click();
    await owner.getByText("Public form v1", { exact: false }).click();
    await expect(owner.locator("pre")).toContainText("Ada / ada@example.com / Missing receipt");
    console.log("Public workflow passed");
} finally {
    await browser.close();
    const user = await prisma.user.findUnique({ where: { email } });
    if (user) {
        await prisma.workflow.deleteMany({ where: { userId: user.id } });
        await prisma.user.delete({ where: { email } });
    }
    await prisma.$disconnect();
}
