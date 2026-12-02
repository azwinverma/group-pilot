import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { blankProfile, createWorkspace, db } from "../src/data";
import { destination, sandboxUrl } from "../src/browser-automation/model";
import {
  controlBrowserRun,
  launchBrowserRun,
} from "../src/browser-automation/queue";

const origin = "https://demo.example";
after(async () => {
  await db.delete();
});
test("destination policy canonicalizes exact external group URLs and isolates sandbox scope", () => {
  assert.deepEqual(
    destination(
      "https://m.facebook.com/groups/local-makers/?tracking=1",
      origin,
    ),
    {
      kind: "facebook",
      name: "local-makers",
      url: "https://www.facebook.com/groups/local-makers/",
    },
  );
  assert.equal(
    destination("https://facebook.com.evil.example/groups/makers", origin).kind,
    "unsupported",
  );
  assert.equal(
    destination("https://other.example/sandbox.html?community=garden", origin)
      .kind,
    "unsupported",
  );
  assert.equal(
    destination(sandboxUrl(origin, "garden"), origin).kind,
    "sandbox",
  );
  assert.throws(
    () => destination(sandboxUrl(origin) + "?community=toString", origin),
    /listed sandbox/,
  );
  assert.throws(
    () => destination("javascript:alert(1)", origin),
    /HTTP or HTTPS/,
  );
  assert.throws(
    () => destination("https://user:secret@www.facebook.com/groups/x", origin),
    /embedded credentials/,
  );
});
test("browser queue persists and recovers reservations, rejects duplicates and cancels unfinished targets", async () => {
  const ws = await createWorkspace(blankProfile(""));
  const input = { name: "Launch", text: "Hello community" };
  const urls = [
    sandboxUrl(origin, "garden"),
    sandboxUrl(origin, "garden"),
    "https://www.facebook.com/groups/local-makers/",
  ];
  const run = await launchBrowserRun(ws, input, urls, origin);
  const targets = () => db.browserTargets.where("run").equals(run).toArray();
  assert.equal((await targets()).length, 2);
  await assert.rejects(
    launchBrowserRun(
      ws,
      { ...input, text: " hello   community " },
      urls,
      origin,
    ),
    /Identical content/,
  );
  await controlBrowserRun(run, "pause");
  db.close();
  await db.open();
  assert.equal((await db.browserRuns.get(run))?.status, "paused");
  await controlBrowserRun(run, "resume");
  assert.equal((await db.browserRuns.get(run))?.status, "running");
  await controlBrowserRun(run, "stop");
  assert.ok(
    (await targets()).every(
      (target) => target.state === "CANCELLED" && target.history.length === 2,
    ),
  );
  await assert.rejects(
    launchBrowserRun(ws, { ...input, image: "missing" }, urls, origin),
    /image from this workspace/,
  );
});
