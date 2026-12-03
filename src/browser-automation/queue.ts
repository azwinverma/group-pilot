import { facebookShareSource } from "./share-source";
import { db, id, now, record } from "../data";
import {
  authorizeSandbox,
  ExecutionError,
  executeSandbox,
  receiptSelector,
} from "./adapter";
import { controlledBrowser } from "./iframe";
import {
  destination,
  keyPattern,
  moderationChannel,
  done,
  sandboxUrl,
  runImages,
  validTransition,
  type Classification,
  type Run,
  type State,
  type Target,
} from "./model";

const tables = [
  db.browserRuns,
  db.browserTargets,
  db.notifications,
  db.activityLogs,
];
const write = <T>(fn: () => Promise<T>) => db.transaction("rw", tables, fn);
const stopped = new Error("Execution paused or stopped.");
const signature = (text: string) =>
  text.trim().replace(/\s+/g, " ").toLowerCase();

export async function launchBrowserRun(
  ws: string,
  input: Pick<
    Run,
    "name" | "text" | "image" | "images" | "scheduled" | "tags" | "shareSource"
  >,
  urls: string[],
  origin: string,
) {
  const name = input.name.trim(),
    text = input.text.trim();
  if (!name || name.length > 120 || !text || text.length > 6000)
    throw Error(
      "Enter a campaign name and a description within the character limits.",
    );
  const destinations = [
    ...new Map(
      urls.map((url) => {
        const result = destination(url, origin);
        return [result.url, result] as const;
      }),
    ).values(),
  ];
  if (
    destinations.some((item) => item.kind === "sandbox") &&
    destinations.some((item) => item.kind !== "sandbox")
  )
    throw Error(
      "Launch live destinations and sandbox targets in separate campaigns.",
    );
  const shareSource = input.shareSource
    ? facebookShareSource(input.shareSource)
    : undefined;
  if (shareSource && destinations.some((item) => item.kind !== "facebook"))
    throw Error("Choose saved Facebook groups for sharing.");
  if (!destinations.length || destinations.length > 50)
    throw Error("Choose between 1 and 50 destinations.");
  if (
    input.scheduled !== undefined &&
    (!Number.isFinite(input.scheduled) || input.scheduled <= now())
  )
    throw Error("Choose a future schedule.");
  const key = id(),
    created = now();
  await db.transaction(
    "rw",
    [...tables, db.workspaces, db.mediaAssets, db.browserDestinations],
    async () => {
      if (!(await db.workspaces.get(ws)))
        throw Error("Workspace is unavailable.");
      const sources = [...new Set(runImages(input))];
      if (sources.length > 8) throw Error("Attach up to eight images.");
      const media = await db.mediaAssets.bulkGet(sources);
      if (media.some((asset) => !asset || asset.ws !== ws))
        throw Error("Choose an image from this workspace.");
      const saved = await db.browserDestinations
        .where("ws")
        .equals(ws)
        .toArray();
      if (
        destinations.some((item) =>
          saved.some((row) => row.url === item.url && row.enabled === false),
        )
      )
        throw Error(
          "Re-enable the paused destination or remove it from this campaign.",
        );
      const earlier = await db.browserRuns
        .where("ws")
        .equals(ws)
        .filter(
          (run) =>
            (shareSource && run.shareSource === shareSource) ||
            (signature(run.text) === signature(text) &&
              JSON.stringify(run.sources ?? runImages(run)) ===
                JSON.stringify(sources)),
        )
        .toArray();
      if (earlier.length) {
        const previous = await db.browserTargets
          .where("run")
          .anyOf(earlier.map((run) => run.id))
          .toArray();
        if (
          previous.some(
            (target) =>
              (target.userReported ||
                [
                  "PUBLISHED",
                  "AWAITING_APPROVAL",
                  "AWAITING_USER_ACTION",
                  "QUEUED",
                  "VALIDATING",
                  "CONNECTING_BROWSER",
                  "CHECKING_AUTHORIZATION",
                  "PREPARING_CONTENT",
                  "PROCESSING",
                  "SUBMITTED",
                ].includes(target.state)) &&
              destinations.some((item) => item.url === target.url),
          )
        )
          throw Error(
            "Identical content or the same shared post is already queued, ready, or recorded for a selected destination.",
          );
      }
      const snapshots = media.flatMap((asset) =>
        asset
          ? [{ ...asset, id: id(), folder: "Browser campaign snapshots" }]
          : [],
      );
      await db.mediaAssets.bulkAdd(snapshots);
      await db.browserRuns.add({
        id: key,
        ws,
        name,
        text,
        shareSource,
        images: snapshots.map((asset) => asset.id),
        sources,
        created,
        scheduled: input.scheduled,
        tags: input.tags?.trim().slice(0, 180),
        status: input.scheduled ? "scheduled" : "running",
      });
      await db.browserTargets.bulkAdd(
        destinations.map((item) => ({
          ...item,
          name:
            saved.find((destination) => destination.url === item.url)?.name ??
            item.name,
          id: id(),
          ws,
          run: key,
          state: "QUEUED",
          history: [
            {
              at: created,
              state: "QUEUED",
              detail: "Target added to the campaign.",
            },
          ],
        })),
      );
    },
  );
  return key;
}
async function update(
  target: Target,
  state: State,
  detail: string,
  fields: Partial<Target> = {},
) {
  if (!validTransition(target.state, state))
    throw Error(
      "Invalid execution transition from " +
        target.state +
        " to " +
        state +
        ".",
    );
  const at = now();
  await db.browserTargets.update(target.id, {
    state,
    started: target.started ?? at,
    finished: done(state) ? at : undefined,
    history: [...target.history, { state, detail, at }],
    ...fields,
  });
}
async function complete(run: string) {
  const remaining = await db.browserTargets
    .where("run")
    .equals(run)
    .filter((target) => !done(target.state))
    .count();
  if (!remaining) {
    const campaign = await db.browserRuns.get(run);
    if (!campaign || campaign.status === "complete") return;
    await db.browserRuns.update(run, { status: "complete" });
    await record(
      campaign.ws,
      "Browser campaign finished",
      campaign.name,
      run,
      "browser-campaign",
      "browser-automation",
    );
  }
}
async function step(
  key: string,
  state: State,
  detail: string,
  extra?: Partial<Target>,
) {
  await write(async () => {
    const target = await db.browserTargets.get(key);
    if (
      !target ||
      done(target.state) ||
      (await db.browserRuns.get(target.run))?.status !== "running"
    )
      throw stopped;
    await update(target, state, detail, extra);
    await complete(target.run);
  });
}
export async function controlBrowserRun(
  key: string,
  action: "pause" | "resume" | "stop",
) {
  await write(async () => {
    const run = await db.browserRuns.get(key);
    if (!run || run.status === "complete" || run.status === "stopped") return;
    if (action === "stop") {
      const targets = await db.browserTargets
        .where("run")
        .equals(key)
        .filter((target) => !done(target.state))
        .toArray();
      for (const target of targets)
        await update(
          target,
          "CANCELLED",
          "Campaign stopped. A submitted request may already exist in the test sandbox.",
        );
      await db.browserRuns.update(key, { status: "stopped" });
    } else
      await db.browserRuns.update(key, {
        status:
          action === "pause"
            ? "paused"
            : run.scheduled && run.scheduled > now()
              ? "scheduled"
              : "running",
      });
  });
}
export async function checkSandboxResult(key: string) {
  const target = await db.browserTargets.get(key);
  if (
    target?.state !== "AWAITING_APPROVAL" ||
    target.archivedReceipt ||
    !target.receipt ||
    !target.community ||
    target.kind !== "sandbox"
  )
    return;
  const { driver, close } = controlledBrowser(
    location.origin,
    new AbortController().signal,
  );
  try {
    await driver.goto(
      sandboxUrl(location.origin, target.community) +
        "&receipt=" +
        encodeURIComponent(target.receipt),
    );
    await authorizeSandbox(driver, receiptSelector);
    if (
      (await driver.attribute(receiptSelector, "data-receipt")) !==
      target.receipt
    )
      throw Error("Receipt does not match this target.");
    if (
      (await driver.attribute(receiptSelector, "data-outcome")) === "PUBLISHED"
    )
      await write(async () => {
        const current = await db.browserTargets.get(key);
        if (current?.state === "AWAITING_APPROVAL")
          await update(
            current,
            "PUBLISHED",
            "The sandbox receipt confirms moderator approval.",
          );
      });
  } finally {
    close();
  }
}
export async function recordFacebookHandoff(key: string, approved: boolean) {
  await write(async () => {
    const target = await db.browserTargets.get(key);
    if (target?.kind !== "facebook" || target.state !== "AWAITING_USER_ACTION")
      return;
    await update(
      target,
      "UNSUPPORTED",
      approved
        ? "User reports publishing in Facebook. GroupPilot cannot verify that outcome."
        : "Handoff dismissed. Automated Facebook publishing is unsupported.",
      { userReported: approved },
    );
    await complete(target.run);
  });
}
async function process(run: Run, target: Target, signal: AbortSignal) {
  const note = (state: State, detail: string) => step(target.id, state, detail);
  await note("VALIDATING", "Checking destination scope and campaign content.");
  const checked = destination(target.url, location.origin);
  if (checked.kind === "unsupported") {
    await step(
      target.id,
      "UNSUPPORTED",
      "This destination has no authorized publishing adapter.",
      { error: "UNSUPPORTED" },
    );
    return;
  }
  if (checked.kind === "facebook") {
    await note(
      "CHECKING_AUTHORIZATION",
      "Facebook Groups offers no authorized publishing API for this operation.",
    );
    await note(
      "AWAITING_USER_ACTION",
      "Open the selected group in your browser and publish from your signed-in Facebook account.",
    );
    return;
  }
  const media = await db.mediaAssets.bulkGet(runImages(run));
  if (media.some((item) => !item || item.ws !== run.ws))
    throw new ExecutionError("INPUT", "A campaign attachment is unavailable.");
  const { driver, close } = controlledBrowser(location.origin, signal);
  try {
    const result = await executeSandbox(
      driver,
      location.origin,
      {
        id: target.id,
        community: checked.community!,
        text: run.text,
        files: media.flatMap((asset) =>
          asset
            ? [{ name: asset.name, type: asset.blob.type, blob: asset.blob }]
            : [],
        ),
      },
      note,
    );
    const detail =
      result.outcome === "PUBLISHED"
        ? "A matching sandbox receipt confirms the test post."
        : result.outcome === "AWAITING_APPROVAL"
          ? "A matching sandbox receipt confirms the post entered moderation."
          : "The sandbox returned a matching rejection receipt.";
    await step(target.id, result.outcome, detail, {
      receipt: result.receipt,
      error: result.outcome === "FAILED" ? "REJECTED" : undefined,
    });
  } finally {
    close();
  }
}
export function startBrowserQueue(
  onError: (error: unknown) => void = console.error,
) {
  const controller = new AbortController();
  let busy = false;
  const tick = async () => {
    if (busy || controller.signal.aborted || !navigator.locks) return;
    busy = true;
    try {
      await navigator.locks.request(
        "grouppilot-browser-queue",
        { ifAvailable: true },
        async (lock) => {
          if (!lock || controller.signal.aborted) return;
          await write(async () => {
            await db.browserRuns
              .where("status")
              .equals("scheduled")
              .filter((run) => Boolean(run.scheduled && run.scheduled <= now()))
              .modify({ status: "running" });
          });
          const runs = await db.browserRuns
            .where("status")
            .equals("running")
            .sortBy("created");
          for (const run of runs) {
            const target = await db.browserTargets
              .where("run")
              .equals(run.id)
              .filter(
                (t) => !done(t.state) && t.state !== "AWAITING_USER_ACTION",
              )
              .first();
            if (!target) continue;
            const task = new AbortController();
            const stop = () => task.abort(stopped);
            controller.signal.addEventListener("abort", stop, { once: true });
            const monitor = setInterval(() => {
              void db.browserRuns
                .get(run.id)
                .then((current) => {
                  if (current?.status !== "running") stop();
                })
                .catch(stop);
            }, 150);
            try {
              await process(run, target, task.signal);
            } catch (error) {
              if (error !== stopped && !task.signal.aborted) {
                const classification: Classification =
                  error instanceof ExecutionError
                    ? error.classification
                    : "BROWSER";
                const detail =
                  error instanceof Error
                    ? error.message
                    : "The browser could not finish the target.";
                try {
                  await step(target.id, "FAILED", detail, {
                    error: classification,
                  });
                } catch (writeError) {
                  if (writeError !== stopped) throw writeError;
                }
              }
            } finally {
              clearInterval(monitor);
              controller.signal.removeEventListener("abort", stop);
            }
            break;
          }
        },
      );
    } catch (error) {
      onError(error);
    } finally {
      busy = false;
    }
  };
  const moderation =
    typeof BroadcastChannel === "undefined"
      ? null
      : new BroadcastChannel(moderationChannel);
  if (moderation)
    moderation.onmessage = (event) => {
      const receipt = event.data?.receipt;
      if (
        event.data?.type === "moderation-updated" &&
        typeof receipt === "string" &&
        keyPattern.test(receipt)
      )
        void checkSandboxResult(receipt).catch(onError);
    };
  const interval = setInterval(() => void tick(), 300);
  void tick();
  return () => {
    controller.abort(stopped);
    clearInterval(interval);
    moderation?.close();
  };
}
