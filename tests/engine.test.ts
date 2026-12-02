import "fake-indexeddb/auto";
import { after, test } from "node:test";
import assert from "node:assert/strict";
import {
  blankDraft,
  blankProfile,
  createWorkspace,
  db,
  match,
  now,
  scenarios,
  syncAccount,
} from "../src/data";
import { control, launch, removeCampaign, tick } from "../src/engine";

after(async () => {
  await db.delete();
});
test("provider, matching, campaign transactions, controls, and persisted recovery", async () => {
  const ws = await createWorkspace(blankProfile(""));
  await syncAccount(ws, true);
  assert.equal((await db.connectedAccounts.get(ws))?.status, "Connected");
  const groups = await db.communities.where("ws").equals(ws).toArray();
  assert.equal(groups.length, 55);
  const group = groups.find((g) => g.category === "Food" && g.allowed)!;
  await db.communities.update(group.id, {
    favorite: true,
    notes: "Preferred audience",
  });
  await syncAccount(ws);
  assert.equal(await db.communities.where("ws").equals(ws).count(), 55);
  assert.equal(
    (await db.communities.get(group.id))?.notes,
    "Preferred audience",
  );
  assert.ok(
    match(group, { category: "Restaurant", name: group.location, text: "food" })
      .score >
      match(group, {
        category: "Recruitment",
        name: "Hiring",
        text: "developer",
      }).score,
  );
  assert.equal(
    match(
      { ...group, enabled: false },
      { category: "Restaurant", name: "Food", text: "Food" },
    ).score,
    0,
  );
  const draft = {
    ...blankDraft(ws, "Restaurant", scenarios[5]),
    name: "Weekend menu",
    text: "New menu in Kathmandu",
    selected: [group.id],
    approval: "Publish directly",
  };
  await db.drafts.put(draft);
  const campaign = await launch(draft);
  assert.equal(await db.drafts.get(draft.id), undefined);
  await assert.rejects(launch(draft), /Duplicate content/);
  await assert.rejects(launch({ ...draft, selected: ["invalid"] }), /eligible/);
  const targets = () =>
    db.campaignTargets.where("campaign").equals(campaign).toArray();
  await tick();
  assert.equal((await targets())[0].status, "Validating");
  await control(campaign, "pause");
  await db.jobs.where("campaign").equals(campaign).modify({ due: 0 });
  await tick();
  assert.equal((await targets())[0].status, "Validating");
  db.close();
  await db.open();
  assert.equal((await db.campaigns.get(campaign))?.status, "Paused");
  await control(campaign, "resume");
  const drain = async () => {
    for (let i = 0; i < 6; i++) {
      await db.jobs.where("campaign").equals(campaign).modify({ due: 0 });
      await tick();
    }
  };
  await drain();
  assert.equal((await targets())[0].status, "Failed");
  assert.equal((await db.campaigns.get(campaign))?.status, "Completed");
  await control(campaign, "retry", (await targets())[0].id);
  await drain();
  assert.equal((await targets())[0].status, "Published");
  assert.equal((await targets())[0].attempts, 1);
  assert.equal(await db.jobs.where("campaign").equals(campaign).count(), 0);
  const scheduled = await launch({
    ...draft,
    text: "Different content",
    date: new Date(now() + 60000).toISOString(),
  });
  await tick();
  assert.equal((await db.campaigns.get(scheduled))?.status, "Scheduled");
  await db.campaigns.update(scheduled, { scheduled: now() - 100 });
  await db.jobs.where("campaign").equals(scheduled).modify({ due: 0 });
  await tick();
  assert.equal((await db.campaigns.get(scheduled))?.status, "Running");
  await control(scheduled, "cancel");
  assert.equal(
    (await db.campaignTargets.where("campaign").equals(scheduled).first())
      ?.status,
    "Cancelled",
  );
  await removeCampaign(scheduled);
  assert.equal(await db.campaigns.get(scheduled), undefined);
  assert.equal(
    await db.campaignTargets.where("campaign").equals(scheduled).count(),
    0,
  );
});
