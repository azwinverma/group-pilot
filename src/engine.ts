import {
  db,
  id,
  now,
  record,
  stages,
  terminal,
  scenarios,
  defaults,
  type Campaign,
  type Draft,
  type Target,
  type TargetStatus,
} from "./data";
const tables = [
  db.campaigns,
  db.campaignTargets,
  db.jobs,
  db.communities,
  db.connectedAccounts,
  db.activityLogs,
  db.notifications,
  db.drafts,
  db.settings,
];
const write = <T>(fn: () => Promise<T>) => db.transaction("rw", tables, fn);
const signature = (value: string) =>
  value.trim().replace(/\s+/g, " ").toLowerCase();
function bucket(value: string) {
  let hash = 2166136261;
  for (const char of value)
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (hash >>> 0) % 100;
}
const link = (campaign: string) => "automation?campaign=" + campaign;
export async function launch(draft: Draft, schedule = true) {
  return write(async () => {
    if (!draft.name.trim() || !draft.text.trim())
      throw Error("Enter a campaign name and description.");
    const groups = (
      await db.communities.bulkGet([...new Set(draft.selected)])
    ).filter(
      (group) => group?.ws === draft.ws && group.enabled && group.allowed,
    );
    if (!groups.length || groups.length !== new Set(draft.selected).size)
      throw Error("Select eligible communities.");
    const account = await db.connectedAccounts.get(draft.ws);
    if (account?.status !== "Connected")
      throw Error("Connect the demo Facebook account first.");
    if (draft.duplicate) {
      const existing = await db.campaigns
        .where("ws")
        .equals(draft.ws)
        .filter(
          (c) =>
            c.status !== "Cancelled" &&
            signature(c.text) === signature(draft.text),
        )
        .toArray();
      for (const campaign of existing)
        if (
          await db.campaignTargets
            .where("campaign")
            .equals(campaign.id)
            .filter((t) => groups.some((g) => g?.id === t.community))
            .count()
        )
          throw Error(
            "Duplicate content targets a community in campaign “" +
              campaign.name +
              "”.",
          );
    }
    const created = now();
    const scheduled =
      schedule && draft.date ? new Date(draft.date).getTime() : created;
    if (
      !Number.isFinite(scheduled) ||
      (draft.date && schedule && scheduled <= created)
    )
      throw Error("Choose a future schedule.");
    const campaign: Campaign = {
      id: id(),
      ws: draft.ws,
      name: draft.name.trim(),
      text: draft.text.trim(),
      category: draft.category,
      brand: draft.brand,
      image: draft.image,
      scenario: draft.scenario,
      approval: draft.approval,
      tags: draft.tags,
      created,
      scheduled,
      status: scheduled > created ? "Scheduled" : "Running",
    };
    await db.campaigns.add(campaign);
    for (const group of groups) {
      if (!group) continue;
      const target: Target = {
        id: id(),
        ws: draft.ws,
        campaign: campaign.id,
        community: group.id,
        name: group.name,
        status: "Queued",
        attempts: 0,
        history: [{ at: created, state: "Queued" }],
      };
      await db.campaignTargets.add(target);
      await db.jobs.add({
        id: target.id,
        ws: draft.ws,
        campaign: campaign.id,
        target: target.id,
        due: scheduled,
      });
    }
    await db.drafts.delete(draft.id);
    await record(
      draft.ws,
      "Campaign created",
      campaign.name,
      campaign.id,
      "campaign",
      link(campaign.id),
    );
    await record(
      draft.ws,
      campaign.status === "Scheduled"
        ? "Campaign scheduled"
        : "Campaign started",
      campaign.name,
      campaign.id,
      "campaign",
      link(campaign.id),
    );
    return campaign.id;
  });
}
async function transition(
  target: Target,
  state: TargetStatus,
  detail?: string,
) {
  await db.campaignTargets.update(target.id, {
    status: state,
    history: [...target.history, { at: now(), state, detail }],
  });
  await record(
    target.ws,
    state,
    target.name + (detail ? " · " + detail : ""),
    target.id,
    "target",
  );
}
async function finish(campaign: Campaign) {
  if (await db.jobs.where("campaign").equals(campaign.id).count()) return;
  await db.campaigns.update(campaign.id, {
    status: "Completed",
    finished: now(),
  });
  const targets = await db.campaignTargets
    .where("campaign")
    .equals(campaign.id)
    .toArray();
  await record(
    campaign.ws,
    "Simulated publishing completed",
    campaign.name,
    campaign.id,
    "campaign",
    link(campaign.id),
  );
  if (targets.some((t) => t.status === "Awaiting approval"))
    await record(
      campaign.ws,
      "Pending approval",
      campaign.name,
      campaign.id,
      "campaign",
      link(campaign.id),
    );
  if (targets.some((t) => t.status === "Failed" || t.status === "Skipped"))
    await record(
      campaign.ws,
      "Campaign issues",
      campaign.name,
      campaign.id,
      "campaign",
      link(campaign.id),
    );
}
export async function tick() {
  await write(async () => {
    const at = now();
    const scheduled = await db.campaigns
      .where("status")
      .equals("Scheduled")
      .toArray();
    for (const campaign of scheduled.filter(
      (c) => !c.reminderAt && c.scheduled > at && c.scheduled - at <= 600000,
    )) {
      await db.campaigns.update(campaign.id, { reminderAt: at });
      await record(
        campaign.ws,
        "Scheduled campaign reminder",
        campaign.name,
        campaign.id,
        "schedule",
        link(campaign.id),
      );
    }
    const due = scheduled.filter((c) => c.scheduled <= at);
    for (const campaign of due) {
      if (
        !(await db.settings.get(campaign.ws))?.overdue &&
        at - campaign.scheduled > 5000
      ) {
        await db.campaigns.update(campaign.id, { status: "Paused" });
        await record(
          campaign.ws,
          "Overdue campaign paused",
          campaign.name,
          campaign.id,
          "schedule",
          link(campaign.id),
        );
        continue;
      }
      await db.campaigns.update(campaign.id, { status: "Running" });
      await record(
        campaign.ws,
        "Scheduled campaign started",
        campaign.name,
        campaign.id,
        "schedule",
        link(campaign.id),
      );
    }
    const jobs = await db.jobs.where("due").belowOrEqual(at).toArray();
    const processed = new Map<string, number>();
    for (const job of jobs) {
      const campaign = await db.campaigns.get(job.campaign);
      if (
        campaign?.status !== "Running" ||
        (processed.get(job.campaign) ?? 0) >= 4
      )
        continue;
      processed.set(job.campaign, (processed.get(job.campaign) ?? 0) + 1);
      const target = await db.campaignTargets.get(job.target);
      if (!target || terminal(target.status)) {
        await db.jobs.delete(job.id);
        await finish(campaign);
        continue;
      }
      const group = await db.communities.get(target.community);
      const account = await db.connectedAccounts.get(target.ws);
      const stage = stages.indexOf(target.status as (typeof stages)[number]);
      const seed = bucket(campaign.name + "|" + (group?.name ?? target.name));
      const scenario = scenarios.indexOf(campaign.scenario);
      let state: TargetStatus;
      let detail: string | undefined;
      if (
        !group?.enabled ||
        !group.allowed ||
        (scenario === 3 && stage >= 1 && seed < 65)
      ) {
        state = "Skipped";
        detail = "Community promotion rules";
      } else if (
        account?.status !== "Connected" ||
        (scenario === 4 && stage >= 1 && target.attempts === 0)
      ) {
        state = "Failed";
        detail = "Simulated connection interruption";
      } else if (stage === stages.length - 1) {
        if (
          target.attempts === 0 &&
          (scenario === 5 || (scenario === 1 && seed < 26))
        ) {
          state = "Failed";
          detail = "Simulated retryable provider failure";
        } else
          state =
            campaign.approval === "Always require approval" ||
            scenario === 2 ||
            (campaign.approval === "Follow rules" && group.approval)
              ? "Awaiting approval"
              : "Published";
      } else
        state =
          stages[stage + 1] === "Uploading image" && !campaign.image
            ? "Submitting"
            : stages[stage + 1];
      await transition(target, state, detail);
      if (terminal(state)) {
        await db.jobs.delete(job.id);
        await finish(campaign);
      } else
        await db.jobs.update(job.id, {
          due: at + ((await db.settings.get(job.ws)) ?? defaults(job.ws)).speed,
        });
    }
  });
}
export async function control(
  campaignId: string,
  action: "pause" | "resume" | "cancel" | "retry" | "approve",
  targetId?: string,
) {
  await write(async () => {
    const c = await db.campaigns.get(campaignId);
    if (!c) return;
    const targets = await db.campaignTargets
      .where("campaign")
      .equals(c.id)
      .toArray();
    if (action === "pause" && c.status === "Running")
      await db.campaigns.update(c.id, { status: "Paused" });
    else if (action === "resume" && c.status === "Paused")
      await db.campaigns.update(c.id, { status: "Running" });
    else if (
      action === "cancel" &&
      ["Running", "Paused", "Scheduled"].includes(c.status)
    ) {
      for (const t of targets.filter((t) => !terminal(t.status)))
        await transition(t, "Cancelled");
      await db.jobs.where("campaign").equals(c.id).delete();
      await db.campaigns.update(c.id, { status: "Cancelled", finished: now() });
    } else if (action === "retry" && c.status !== "Cancelled") {
      const eligible = targets.filter(
        (t) => t.status === "Failed" && (!targetId || t.id === targetId),
      );
      if (!eligible.length) return;
      for (const t of eligible) {
        await transition(t, "Queued", "Retry requested");
        await db.campaignTargets.update(t.id, { attempts: t.attempts + 1 });
        await db.jobs.put({
          id: t.id,
          ws: c.ws,
          campaign: c.id,
          target: t.id,
          due: now(),
        });
      }
      await db.campaigns.update(c.id, {
        status: c.status === "Paused" ? "Paused" : "Running",
        finished: undefined,
      });
    } else if (action === "approve") {
      const target = targets.find(
        (t) => t.id === targetId && t.status === "Awaiting approval",
      );
      if (!target) return;
      await transition(target, "Published", "Simulated moderator approval");
    } else return;
    const titles = {
      pause: "Campaign paused",
      resume: "Campaign resumed",
      cancel: "Campaign cancelled",
      retry: "Campaign retry queued",
      approve: "Simulated approval recorded",
    };
    await record(c.ws, titles[action], c.name, c.id, "campaign", link(c.id));
  });
}
export async function removeCampaign(campaign: string) {
  return write(async () => {
    const c = await db.campaigns.get(campaign);
    if (!c) return;
    await db.jobs.where("campaign").equals(campaign).delete();
    await db.campaignTargets.where("campaign").equals(campaign).delete();
    await db.campaigns.delete(campaign);
    await record(c.ws, "Campaign deleted", c.name, c.id, "campaign");
  });
}
export function startEngine() {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      await tick();
    } catch (error) {
      console.error("Demo queue tick", error);
    } finally {
      running = false;
    }
  };
  void run();
  return setInterval(run, 400);
}
