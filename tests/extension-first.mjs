import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { unzipSync } from "fflate";

const origin = process.env.GP_AUTOMATION_ORIGIN ?? "http://localhost:5188";
const profile = await mkdtemp(join(tmpdir(), "gp-extension-first-"));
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
  });
  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker", { timeout: 10000 }));
  const extensionOrigin = worker.url().slice(0, worker.url().lastIndexOf("/"));
  const popup = await context.newPage();
  popup.setDefaultTimeout(10000);
  await popup.goto(extensionOrigin + "/popup.html");
  await popup.getByLabel("Campaign name").fill("Chrome draft QA");
  await popup
    .getByLabel("Description")
    .fill("Prepare the next community announcement.");
  await popup
    .getByLabel("Group URLs (optional)")
    .fill("https://m.facebook.com/groups/12345/?ref=share");
  const due = new Date(Date.now() + 120000);
  const local = new Date(due.getTime() - due.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
  await popup.getByLabel("Reminder (optional)").fill(local);
  const panel = await context.newPage();
  await panel.goto(extensionOrigin + "/sidepanel.html");
  await panel
    .getByRole("button", { name: "Open draft in GroupPilot", exact: true })
    .waitFor();
  assert.equal(
    await panel
      .getByRole("button", { name: "Open side panel", exact: true })
      .isVisible(),
    false,
  );
  assert.equal(
    await panel.getByLabel("Campaign name").inputValue(),
    "Chrome draft QA",
  );
  const pending = context.waitForEvent("page");
  await panel
    .getByRole("button", { name: "Open draft in GroupPilot", exact: true })
    .click();
  const app = await pending;
  app.setDefaultTimeout(12000);
  await app.getByRole("button", { name: "Skip", exact: true }).click();
  await app
    .getByRole("button", { name: "Load Chrome draft", exact: true })
    .click();
  await app.getByText("Chrome draft loaded", { exact: true }).waitFor();
  await app
    .getByText("https://www.facebook.com/groups/12345/", { exact: true })
    .waitFor();
  assert.equal(
    await app.getByLabel("Campaign name").inputValue(),
    "Chrome draft QA",
  );
  assert.equal(
    await app.getByLabel("Execution mode").inputValue(),
    "Live handoff",
  );
  assert.equal(new URL(app.url()).hash, "");
  const alarm = await worker.evaluate(() =>
    chrome.alarms.get("grouppilot-draft-reminder"),
  );
  assert.ok(alarm && alarm.scheduledTime > Date.now());
  const left = await worker.evaluate(() => chrome.storage.session.get(null));
  assert.ok(!Object.keys(left).some((key) => key.startsWith("transfer-")));

  const install = await context.newPage();
  await install.goto(origin + "/extension");
  await install
    .getByRole("heading", { name: "Start a campaign from Chrome" })
    .waitFor();
  const download = await context.request.get(
    origin + "/grouppilot-companion.zip",
  );
  assert.equal(download.status(), 200);
  const archive = unzipSync(new Uint8Array(await download.body()));
  const manifest = JSON.parse(
    new TextDecoder().decode(archive["manifest.json"]),
  );
  assert.deepEqual(manifest.permissions, ["storage", "alarms", "sidePanel"]);
  assert.equal(manifest.side_panel.default_path, "sidepanel.html");
  assert.ok(!manifest.host_permissions && !manifest.content_scripts);
  console.log(
    "Extension-first Chromium test passed: toolbar draft, side panel, reminders, first-use transfer, and downloadable package.",
  );
} finally {
  await context?.close();
  await rm(profile, { recursive: true, force: true });
}
