import "fake-indexeddb/auto";
import { parseDestinations } from "../src/browser-automation/catalog";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { blankProfile, createWorkspace, db } from "../src/data";
import {
  destination,
  sandboxUrl,
  validTransition,
} from "../src/browser-automation/model";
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
    sandboxUrl(origin, "makers"),
  ];
  await assert.rejects(
    launchBrowserRun(
      ws,
      input,
      [urls[0], "https://www.facebook.com/groups/local-makers/"],
      origin,
    ),
    /separate campaigns/,
  );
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

test("catalog parsing, scheduled campaigns, and immutable attachment snapshots", async () => {
  const ws = await createWorkspace(blankProfile(""));
  const [entry] = parseDestinations(
    'url,name\n"https://m.facebook.com/groups/12345/?ref=share","Example"',
    origin,
  );
  assert.equal(entry.url, "https://www.facebook.com/groups/12345/");
  assert.equal(
    parseDestinations(JSON.stringify([{ url: entry.url }, entry.url]), origin)
      .length,
    1,
  );
  assert.equal(validTransition("SUBMITTED", "PUBLISHED"), true);
  assert.equal(validTransition("AWAITING_USER_ACTION", "PUBLISHED"), false);
  await db.mediaAssets.put({
    id: "original",
    ws,
    name: "original.png",
    folder: "Uploads",
    created: Date.now(),
    blob: new Blob(["snapshot"], { type: "image/png" }),
  });
  const run = await launchBrowserRun(
    ws,
    {
      name: "Scheduled post",
      text: "Scheduled fixture",
      images: ["original"],
      scheduled: Date.now() + 120000,
      tags: "QA",
    },
    [sandboxUrl(origin, "garden")],
    origin,
  );
  await db.mediaAssets.update("original", {
    blob: new Blob(["modified"], { type: "image/png" }),
  });
  const campaign = await db.browserRuns.get(run);
  assert.equal(campaign?.status, "scheduled");
  assert.equal(campaign?.tags, "QA");
  const stored = await db.mediaAssets.get(campaign!.images![0]);
  assert.equal(await stored?.blob.text(), "snapshot");
  await controlBrowserRun(run, "pause");
  await controlBrowserRun(run, "resume");
  assert.equal((await db.browserRuns.get(run))?.status, "scheduled");
});

test("a different introduction cannot requeue the same Facebook post for the same group", async () => {
  const ws = await createWorkspace(blankProfile(""));
  const shareSource = "https://www.facebook.com/reel/98765/";
  const group = "https://www.facebook.com/groups/12345/";
  await launchBrowserRun(
    ws,
    { name: "First", text: "Original introduction", shareSource },
    [group],
    origin,
  );
  await assert.rejects(
    launchBrowserRun(
      ws,
      { name: "Second", text: "Different introduction", shareSource },
      [group],
      origin,
    ),
    /same shared post/,
  );
});
