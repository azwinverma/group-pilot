import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const browser = await chromium.launch({
  executablePath: process.env.GP_CHROME,
  headless: true,
});
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    acceptDownloads: true,
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const base = process.env.GP_URL ?? "http://127.0.0.1:4173";
  const nav = (name) =>
    page.getByRole("navigation").getByRole("link", { name, exact: true });
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.goto(base);
  await page.getByRole("link", { name: "Try Live Demo" }).first().click();
  await page.getByLabel("Display name").fill("Morgan");
  await page.getByLabel("Business name").fill("Juniper Bakery");
  await page.getByLabel("Business category").selectOption("Restaurant");
  await button("Start Demo").click();
  await page
    .getByRole("heading", { name: "Good to see you, Morgan." })
    .waitFor();
  await page
    .getByRole("link", { name: "Facebook accounts and groups" })
    .click();
  await button("Add Facebook group").click();
  await page
    .getByLabel("Group URL")
    .fill("https://m.facebook.com/groups/12345/?ref=share");
  await button("Save Facebook group").click();
  await page.getByRole("link", { name: "Open group", exact: true }).waitFor();
  await page.getByText("Sandbox demo account", { exact: true }).click();
  await button("Connect demo Facebook account").click();
  await button("Synchronize groups").waitFor();
  await button("Synchronize groups").click();
  await page.getByText("Communities synchronized", { exact: true }).waitFor();
  await nav("Communities").click();
  await page.getByText("55 communities", { exact: true }).waitFor();
  await page.getByRole("link", { name: "New campaign", exact: true }).click();
  await page.getByLabel("Campaign name").fill("Juniper weekend menu");
  await page
    .getByLabel("Description", { exact: true })
    .fill("Weekend food and restaurant specials for Kathmandu.");
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 32;
    canvas.height = 32;
    canvas.getContext("2d").fillRect(0, 0, 32, 32);
    return canvas.toDataURL().split(",")[1];
  });
  await page.getByLabel("Drop an image or browse files").setInputFiles({
    name: "menu.png",
    mimeType: "image/png",
    buffer: Buffer.from(png, "base64"),
  });
  await page.getByRole("img", { name: "Campaign creative" }).waitFor();
  await page.reload();
  await page.getByRole("img", { name: "Campaign creative" }).waitFor();
  assert.equal(
    await page.getByLabel("Campaign name").inputValue(),
    "Juniper weekend menu",
  );
  await button("Continue").click();
  await button("Recommend communities").click();
  await page.locator(".audience-list input[type=checkbox]").first().check();
  await button("Continue").click();
  await page
    .getByLabel("Simulation scenario")
    .selectOption("Retryable failure");
  await page.getByLabel("Demo approvals").selectOption("Publish directly");
  await button("Continue").click();
  await button("Start Automated Demo Campaign").click();
  await button("Pause").click();
  await button("Resume").waitFor();
  await page.reload();
  await button("Resume").click();
  await button("Retry failed").waitFor();
  await button("Retry failed").click();
  await page.locator(".list-row .pill.published").waitFor();
  const pendingDownload = page.waitForEvent("download");
  await button("Download CSV").click();
  assert.equal(
    (await pendingDownload).suggestedFilename(),
    "campaign-report.csv",
  );
  await nav("Calendar").click();
  await button("Add event").click();
  await page.getByLabel("Event name").fill("Review bakery launch");
  await button("Save event").click();
  await page.getByText("Event saved", { exact: true }).waitFor();
  await page.getByLabel("Calendar view").selectOption("Agenda");
  await button("Review bakery launch").waitFor();
  await nav("Analytics").click();
  await page.getByRole("heading", { name: "Analytics", exact: true }).waitFor();
  await page.getByText("100%", { exact: true }).waitFor();
  await button("Switch color theme").click();
  assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
  await page.setViewportSize({ width: 390, height: 844 });
  await button("Open menu").click();
  await nav("Settings").click();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  const backupDownload = page.waitForEvent("download");
  await button("Export workspace").click();
  const backup = await backupDownload;
  await page.getByLabel("Import workspace").setInputFiles(await backup.path());
  await page.getByText("Workspace imported", { exact: true }).first().waitFor();
  await page
    .getByRole("heading", { name: "Good to see you, Morgan." })
    .waitFor();
  await button("Open menu").click();
  await nav("Campaigns").click();
  await page
    .getByRole("table")
    .getByText("Juniper weekend menu", { exact: true })
    .waitFor();
  await button("Open menu").click();
  await nav("Settings").click();
  await button("Reset entire demo").click();
  await button("Confirm").click();
  await page.getByRole("heading", { name: "Set up your workspace" }).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Browser workflow passed (onboarding, sync, image persistence, queue recovery, retry, report export, calendar, analytics, mobile, theme, workspace backup, reset).",
  );
} finally {
  await browser.close();
}
