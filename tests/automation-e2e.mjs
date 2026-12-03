import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { unzipSync } from "fflate";
import { executeSandbox } from "../src/browser-automation/adapter.ts";

const origin = process.env.GP_AUTOMATION_ORIGIN ?? "http://localhost:5188";
const artifacts =
  process.env.GP_AUTOMATION_ARTIFACTS ?? "artifacts/browser-automation";
const profile = await mkdtemp(join(tmpdir(), "grouppilot-companion-"));
const extension = resolve("dist-companion");
let context;
try {
  context = await chromium.launchPersistentContext(profile, {
    channel: "chromium",
    executablePath: process.env.GP_CHROMIUM,
    args: [
      "--disable-extensions-except=" + extension,
      "--load-extension=" + extension,
    ],
    viewport: { width: 1280, height: 900 },
    acceptDownloads: true,
  });
  await mkdir(artifacts, { recursive: true });
  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker", { timeout: 10000 }));
  const extensionId = new URL(worker.url()).hostname;
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    return url.origin === origin ? route.continue() : route.abort();
  });
  const sandbox = await context.newPage();
  sandbox.setDefaultTimeout(8000);
  const pick = (selector) => sandbox.locator(selector).first();
  const driver = {
    async goto(url) {
      assert.equal(new URL(url).origin, origin);
      await sandbox.goto(url);
    },
    has: (selector) =>
      pick(selector)
        .count()
        .then((count) => count > 0),
    wait: (selector) => pick(selector).waitFor({ state: "attached" }),
    async fill(selector, value) {
      if (selector === '[name="request"]')
        await pick(selector).evaluate((field, value) => {
          field.value = value;
        }, value);
      else await pick(selector).fill(value);
    },
    async attach(selector, files) {
      await pick(selector).setInputFiles(
        await Promise.all(
          files.map(async (file) => ({
            name: file.name,
            mimeType: file.type,
            buffer: Buffer.from(await file.blob.arrayBuffer()),
          })),
        ),
      );
    },
    click: (selector) => pick(selector).click(),
    attribute: (selector, name) => pick(selector).getAttribute(name),
  };
  await sandbox.goto(origin + "/sandbox.html");
  assert.equal(
    await sandbox.getByRole("heading", { name: "Test sign-in" }).count(),
    1,
  );
  const png = await sandbox.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 32;
    canvas.height = 32;
    canvas.getContext("2d").fillRect(0, 0, 32, 32);
    return canvas.toDataURL().split(",")[1];
  });
  const file = {
    name: "garden.png",
    type: "image/png",
    blob: new Blob([Buffer.from(png, "base64")], { type: "image/png" }),
  };
  const stages = [];
  const post = {
    id: "playwright-garden-0001",
    community: "garden",
    text: "Garden maintenance on Saturday.",
    files: [file],
  };
  const result = await executeSandbox(driver, origin, post, async (state) => {
    stages.push(state);
  });
  assert.equal(result.outcome, "PUBLISHED");
  assert.deepEqual(stages, [
    "CONNECTING_BROWSER",
    "CHECKING_AUTHORIZATION",
    "PREPARING_CONTENT",
    "PROCESSING",
    "SUBMITTED",
  ]);
  await sandbox.getByText(/garden.png/).waitFor();
  await sandbox.screenshot({
    path: join(artifacts, "playwright-published.png"),
  });
  const repeated = await executeSandbox(
    driver,
    origin,
    { ...post, text: "This retry must not overwrite the original text." },
    async () => {},
  );
  assert.deepEqual(repeated, result);
  await sandbox.getByText(/Garden maintenance on Saturday/).waitFor();
  const rejected = await executeSandbox(
    driver,
    origin,
    { ...post, id: "playwright-rejected-01", community: "bulletin" },
    async () => {},
  );
  assert.equal(rejected.outcome, "FAILED");
  await sandbox.screenshot({
    path: join(artifacts, "playwright-rejected.png"),
  });

  const app = await context.newPage();
  app.setDefaultTimeout(12000);
  const errors = [];
  app.on("pageerror", (error) => {
    errors.push(error.message);
    console.error("App error:", error.message);
  });
  const button = (name) => app.getByRole("button", { name, exact: true });
  await app.goto(origin + "/app/browser-automation");
  await button("Skip").click();
  await app
    .getByRole("link", { name: "Browser Automation", exact: true })
    .click();
  await app.getByLabel("Chrome extension ID").fill(extensionId);
  await button("Connect companion").click();
  await app.getByText("Companion connected", { exact: true }).waitFor();
  await button("Add sandbox communities").click();
  await app.getByRole("checkbox", { name: /Community Garden/ }).waitFor();
  await app
    .getByLabel("Destination URLs")
    .fill(
      "https://www.facebook.com/groups/gp-test-group/\nhttps://www.facebook.com/groups/gp-second-group/\nhttps://example.invalid/unsupported",
    );
  await button("Import URLs").click();
  await app.getByRole("checkbox", { name: /gp-test-group/ }).waitFor();
  await app.reload();
  await app.getByRole("checkbox", { name: /gp-test-group/ }).waitFor();
  await app.getByLabel("Campaign name").fill("Browser campaign QA");
  await app
    .getByLabel("Description", { exact: true })
    .fill("Testing local campaign execution.");
  await app.getByLabel("Drop an image or browse files").setInputFiles({
    name: file.name,
    mimeType: file.type,
    buffer: Buffer.from(png, "base64"),
  });
  await app.getByRole("img", { name: "Browser campaign attachment" }).waitFor();
  await button("Start browser campaign").click();
  const moderation = app.getByRole("link", {
    name: "Open moderation receipt",
    exact: true,
  });
  await moderation.waitFor();
  await app
    .getByText(/matching sandbox receipt confirms the test post/)
    .first()
    .waitFor();
  await sandbox.goto(
    origin + (await moderation.getAttribute("href")).replace(origin, ""),
  );
  await sandbox
    .getByRole("button", { name: "Approve as test moderator" })
    .click();
  await sandbox.getByText("Test post published", { exact: true }).waitFor();
  await app
    .getByText("The sandbox receipt confirms moderator approval.", {
      exact: true,
    })
    .first()
    .waitFor();
  await app.getByLabel("Execution mode").selectOption("Live handoff");
  await app.getByLabel("Filter destinations").selectOption("Facebook groups");
  await button("Clear visible selection").click();
  await app.getByText("1 selected for live handoff", { exact: true }).waitFor();
  await button("Select visible destinations").click();
  await app.getByText("3 selected for live handoff", { exact: true }).waitFor();
  await app.getByLabel("Campaign name").fill("Facebook handoff QA");
  await app.getByLabel("Drop an image or browse files").setInputFiles({
    name: "second.png",
    mimeType: file.type,
    buffer: Buffer.from(png, "base64"),
  });
  await app
    .getByRole("img", { name: "Browser campaign attachment 2", exact: true })
    .waitFor();

  await button("Start browser campaign").click();
  const nextGroup = app.getByRole("link", {
    name: "Prepare next Facebook group",
    exact: true,
  });
  await nextGroup.waitFor();
  const firstUrl = await nextGroup.getAttribute("href");
  assert.match(
    firstUrl ?? "",
    /^https:\/\/www.facebook.com\/groups\/gp-(test|second)-group\/$/,
  );
  await context.grantPermissions(["clipboard-read", "clipboard-write"], {
    origin,
  });
  await context.route(
    /^https:\/\/www.facebook.com\/groups\/gp-(test|second)-group\/$/,
    (route) =>
      route.fulfill({
        contentType: "text/html",
        body: "<h1>Controlled Facebook handoff destination</h1>",
      }),
  );
  const opening = app.waitForEvent("popup");
  const attachment = app.waitForEvent("download");
  await nextGroup.click();
  const opened = await opening;
  await opened
    .getByRole("heading", { name: "Controlled Facebook handoff destination" })
    .waitFor();
  const archive = await attachment;
  assert.equal(archive.suggestedFilename(), "Facebook handoff QA-images.zip");
  assert.deepEqual(
    Object.keys(
      unzipSync(new Uint8Array(await readFile(await archive.path()))),
    ),
    ["01-garden.png", "02-second.png"],
  );
  await app
    .getByText(/Description copied.*Attachment download requested/)
    .first()
    .waitFor();
  await opened.close();
  const firstRow = app.locator(".list-row").filter({ hasText: firstUrl });
  await firstRow
    .getByRole("button", { name: "Record manual publication" })
    .click();
  const secondUrl = firstUrl.endsWith("/gp-test-group/")
    ? "https://www.facebook.com/groups/gp-second-group/"
    : "https://www.facebook.com/groups/gp-test-group/";
  await nextGroup.and(app.locator('a[href="' + secondUrl + '"]')).waitFor();
  const secondOpening = app.waitForEvent("popup");
  await nextGroup.click();
  const second = await secondOpening;
  await second
    .getByRole("heading", { name: "Controlled Facebook handoff destination" })
    .waitFor();
  await app
    .getByText(/Use the previously requested campaign images/)
    .first()
    .waitFor();
  await second.close();
  await app
    .locator(".list-row")
    .filter({ hasText: secondUrl })
    .getByRole("button", { name: "Record manual publication" })
    .click();
  await app
    .getByText(/User reports publishing in Facebook/)
    .first()
    .waitFor();
  const pending = app.waitForEvent("download");
  await button("Download execution JSON").click();
  assert.equal((await pending).suggestedFilename(), "browser-execution.json");
  await app.reload();
  await app.getByRole("heading", { name: "Facebook handoff QA" }).waitFor();
  await app.screenshot({ path: join(artifacts, "execution-dashboard.png") });
  const controlledPath = origin + "/sandbox.html";
  const blockSandbox = (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      body: "<p>Holding sandbox readiness for pause and stop testing</p>",
    });
  await app.route(controlledPath, blockSandbox);
  await app.getByLabel("Campaign name").fill("Interrupted browser campaign");
  await app
    .getByLabel("Description", { exact: true })
    .fill("Interrupted test content.");
  await button("Start browser campaign").click();
  await app
    .getByText(/Checking the fictional sandbox session/)
    .first()
    .waitFor();
  await button("Pause execution").click();
  await button("Resume execution").waitFor();
  await app.reload();
  await button("Resume execution").click();
  await button("Pause execution").waitFor();
  await button("Stop execution").click();
  await button("Confirm").click();
  await app.getByText("Stopped", { exact: true }).waitFor();
  await app.getByText("Cancelled", { exact: true }).first().waitFor();
  await app.unroute(controlledPath, blockSandbox);
  await app.getByRole("link", { name: "Settings", exact: true }).click();
  const workspaceDownload = app.waitForEvent("download");
  await button("Export workspace").click();
  const filePath = await (await workspaceDownload).path();
  await app.getByLabel("Import workspace").setInputFiles(filePath);
  await app.getByText("Workspace imported", { exact: true }).first().waitFor();
  await app
    .getByRole("link", { name: "Browser Automation", exact: true })
    .click();
  await app
    .getByLabel("Execution campaign")
    .selectOption({ label: "Browser campaign QA" });
  await app
    .getByText(/Archived test receipt/)
    .first()
    .waitFor();
  assert.equal(
    await app.getByRole("link", { name: "Open moderation receipt" }).count(),
    0,
  );
  assert.equal(
    await app.getByLabel("Campaign name").inputValue(),
    "Interrupted browser campaign",
  );
  await app.getByRole("link", { name: "Share Post", exact: true }).click();
  await app.getByRole("heading", { name: "Share Post", exact: true }).waitFor();
  await app.getByLabel("Campaign name").fill("Share existing post QA");
  await app
    .getByLabel("Facebook post, reel, or video URL", { exact: true })
    .fill("https://m.facebook.com/reel/123456/?ref=share");
  await app
    .getByLabel("Introduction (optional)")
    .fill("An update for our members.");
  await app.getByRole("checkbox", { name: /gp-test-group/ }).check();
  await button("Prepare sharing campaign").click();
  await app.getByRole("heading", { name: "Share existing post QA" }).waitFor();
  const original = app.getByRole("link", {
    name: "Open original post",
    exact: true,
  });
  assert.equal(
    await original.getAttribute("href"),
    "https://www.facebook.com/reel/123456/",
  );
  await app
    .getByRole("link", { name: "Prepare and open Facebook", exact: true })
    .waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Playwright sandbox and real dashboard automation passed, including image upload, duplicate protection, moderation, Facebook handoff, companion handshake, pause/resume/stop, browser draft recovery, and workspace backup/restore.",
  );
} finally {
  await context?.close();
  await rm(profile, { recursive: true, force: true });
}
