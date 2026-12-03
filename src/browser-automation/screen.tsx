import { facebookShareSource } from "./share-source";
import { prepareHandoff } from "./handoff";
import { useBrowserDraft } from "./draft";
import { Component, useEffect, useState, type ReactNode } from "react";
import { Clock, Plug, Send, ShieldCheck } from "lucide-react";
import { db } from "../data";
import {
  action,
  AssetImage,
  Button,
  Card,
  Confirm,
  csv,
  date,
  download,
  Empty,
  Field,
  Modal,
  Select,
  Pill,
  Title,
  Upload,
  upload,
  useApp,
  useRows,
} from "../ui";
import {
  communities,
  type SavedDestination,
  done,
  sandboxUrl,
  runImages,
  type CommunityKey,
} from "./model";
import {
  checkSandboxResult,
  controlBrowserRun,
  launchBrowserRun,
  recordFacebookHandoff,
} from "./queue";
import {
  connectCompanion,
  takeCompanionDraft,
  type CapturedDraft,
  type CompanionReply,
} from "./companion";
import { parseDestinations, relevance } from "./catalog";

export class BrowserAutomationBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <Card>
        <Title
          title="Browser automation could not load"
          sub="Saved execution records remain in this browser."
        />
        <Button onClick={() => location.reload()}>Reload</Button>
      </Card>
    ) : (
      this.props.children
    );
  }
}
const readable = (state: string) =>
  state
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/^./, (value) => value.toUpperCase());
const elapsed = (ms: number) => Math.max(0, Math.round(ms / 1000)) + " s";

export function BrowserAutomation() {
  const ws = useApp((state) => state.ws);
  const runs = useRows(db.browserRuns)
    .filter((run) => run.ws === ws)
    .sort((a, b) => b.created - a.created);
  const all = useRows(db.browserTargets);
  const destinations = useRows(db.browserDestinations);
  const [mode, setMode] = useState(() =>
    new URLSearchParams(location.search).get("mode") === "live"
      ? "Live handoff"
      : "Sandbox",
  );
  const matchesMode = (item: SavedDestination) =>
    mode === "Sandbox" ? item.kind === "sandbox" : item.kind !== "sandbox";
  const selected = destinations
    .filter(
      (item) => item.selected && item.enabled !== false && matchesMode(item),
    )
    .map((item) => item.url);
  const [urls, setUrls] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All destinations");
  const [editing, setEditing] = useState<SavedDestination>();
  const { draft, change, ready } = useBrowserDraft(ws);
  const { name, text, images, schedule, tags } = draft;
  const [captured, setCaptured] = useState<CapturedDraft>();
  useEffect(() => {
    let active = true;
    void action(async () => {
      const item = await takeCompanionDraft();
      if (active && item) setCaptured(item);
    });
    return () => {
      active = false;
    };
  }, []);
  const useCaptured = () =>
    void action(async () => {
      if (!captured || !ready) return;
      const imported = captured.groups.trim()
        ? parseDestinations(captured.groups, location.origin)
        : [];
      if (imported.some((item) => item.kind !== "facebook"))
        throw Error("The Chrome draft contains an invalid Facebook group URL.");
      await db.transaction("rw", db.browserDestinations, async () => {
        if (imported.length)
          await db.browserDestinations
            .where("ws")
            .equals(ws)
            .filter((item) => item.kind === "facebook")
            .modify({ selected: false });
        for (const item of imported) {
          const key = ws + "|" + item.url;
          const existing = await db.browserDestinations.get(key);
          await db.browserDestinations.put({
            ...item,
            ...existing,
            id: key,
            ws,
            selected: true,
          });
        }
      });
      change({
        name: captured.name,
        text: captured.text,
        images: [],
        tags: "",
        schedule: "",
      });
      setMode("Live handoff");
      setCaptured(undefined);
    }, "Chrome draft loaded");

  const shown = destinations.filter(
    (item) =>
      [item.name, item.url, item.category, item.tags]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()) &&
      (filter === "All destinations" ||
        (filter === "Favorites" && item.favorite) ||
        (filter === "Facebook groups" && item.kind === "facebook") ||
        (filter === "Test sandbox" && item.kind === "sandbox")),
  );

  const visibleEligible = shown.filter(
    (item) => item.enabled !== false && matchesMode(item),
  );
  const changeVisibleSelection = (selected: boolean) =>
    void action(async () => {
      await db.browserDestinations
        .where("id")
        .anyOf(visibleEligible.map((item) => item.id))
        .filter((item) => item.ws === ws)
        .modify({ selected });
    });
  const [busy, setBusy] = useState(false);
  const [runId, setRunId] = useState(
      () => new URLSearchParams(location.search).get("campaign") ?? "",
    ),
    [stop, setStop] = useState(false),
    [clock, setClock] = useState(Date.now());
  const [extensionId, setExtensionId] = useState(
    () => localStorage.getItem("gp-browser-companion") ?? "",
  );
  const [companion, setCompanion] = useState<CompanionReply>();
  const connected = Boolean(companion);
  useEffect(() => {
    if (!companion) return;
    const timer = setInterval(() => {
      void connectCompanion(extensionId.trim()).catch(() =>
        setCompanion(undefined),
      );
    }, 15000);
    return () => clearInterval(timer);
  }, [companion, extensionId]);
  const run = runs.find((item) => item.id === runId) ?? runs[0];
  let sourceLink = "";
  if (run?.shareSource) {
    try {
      sourceLink = facebookShareSource(run.shareSource);
    } catch {
      /* Backups can contain invalid legacy URLs. */
    }
  }
  const targets = all.filter((target) => target.run === run?.id);
  const settled = targets.filter((target) => done(target.state)).length;
  const progress = targets.length
    ? Math.round((settled / targets.length) * 100)
    : 0;
  const waiting = targets.filter(
    (target) => target.state === "AWAITING_USER_ACTION",
  ).length;
  const nextTarget =
    targets.find(
      (target) =>
        target.kind === "facebook" &&
        target.state === "AWAITING_USER_ACTION" &&
        !target.handoffPreparedAt,
    ) ??
    targets.find(
      (target) =>
        target.kind === "facebook" && target.state === "AWAITING_USER_ACTION",
    );
  const attachmentsRequested = targets.some(
    (target) => target.handoffAssetsRequested === true,
  );
  const timeline = targets
    .flatMap((target) =>
      target.history.map((entry) => ({ ...entry, target: target.name })),
    )
    .sort((a, b) => b.at - a.at);
  useEffect(() => {
    const timer = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const importUrls = (input: string) =>
    void action(async () => {
      const parsed = parseDestinations(input, location.origin);
      await db.transaction("rw", db.browserDestinations, async () => {
        for (const item of parsed) {
          const key = ws + "|" + item.url;
          const previous = await db.browserDestinations.get(key);
          await db.browserDestinations.put(
            previous ?? { ...item, id: key, ws, selected: true },
          );
        }
      });
      setUrls((current) => (current === input ? "" : current));
    }, "Destinations added");
  const launch = () =>
    void action(async () => {
      if (!navigator.locks)
        throw Error(
          "Use a modern browser in a secure context to run the queue.",
        );
      setBusy(true);
      try {
        setRunId(
          await launchBrowserRun(
            ws,
            {
              name,
              text,
              images,
              tags,
              scheduled: schedule ? new Date(schedule).getTime() : undefined,
            },
            selected,
            location.origin,
          ),
        );
      } finally {
        setBusy(false);
      }
    }, "Campaign queued");
  const report = (format: "json" | "csv") => {
    if (!run) return;
    if (format === "json")
      download(
        "browser-execution.json",
        JSON.stringify({ run, targets }, null, 2),
      );
    else
      download(
        "browser-execution.csv",
        csv(
          targets.map((target) => ({
            campaign: run.name,
            name: target.name,
            url: target.url,
            environment: target.kind,
            state: target.state,
            seconds: target.started
              ? elapsed((target.finished ?? clock) - target.started)
              : "",
            classification: target.error ?? "",
            receipt: target.receipt ?? "",
            userReported: target.userReported ?? false,
            lastDetail: target.history.at(-1)?.detail ?? "",
          })),
        ),
        "text/csv",
      );
  };
  return (
    <>
      <Title
        title="Browser Automation"
        sub="Run a real submission workflow in the controlled sandbox and prepare Facebook group handoffs."
        actions={
          <a
            className="button secondary"
            href="/sandbox.html"
            target="_blank"
            rel="noopener noreferrer"
          >
            Open test sandbox
          </a>
        }
      />
      {captured && (
        <Card>
          <h2>Draft from Chrome</h2>
          <p>
            <strong>{captured.name}</strong> ·{" "}
            {captured.text.length.toLocaleString()} characters
          </p>
          {captured.schedule && (
            <p>
              Chrome reminder · {date(new Date(captured.schedule).getTime())}
            </p>
          )}
          <p>
            Loading this replaces the current campaign draft. Add images or set
            a campaign schedule in the dashboard.
          </p>
          <div className="actions">
            <Button disabled={!ready} onClick={useCaptured}>
              Load Chrome draft
            </Button>
            <Button
              className="secondary"
              onClick={() => setCaptured(undefined)}
            >
              Dismiss
            </Button>
          </div>
        </Card>
      )}
      <div className="grid two">
        <Card className="form">
          <h2>Campaign content</h2>
          <Field label="Execution mode">
            <Select
              items={["Sandbox", "Live handoff"]}
              value={mode}
              onChange={(event) => setMode(event.target.value)}
            />
          </Field>
          <p>
            {mode === "Sandbox"
              ? "Submit and verify posts within the fictional test communities."
              : "Prepare content for real groups and publish yourself in Facebook."}
          </p>
          <Field label="Campaign name">
            <input
              maxLength={120}
              disabled={!ready}
              value={name}
              onChange={(event) => change({ name: event.target.value })}
              placeholder="Community announcement"
            />
          </Field>
          <Field label="Description">
            <textarea
              aria-label="Description"
              rows={5}
              maxLength={6000}
              disabled={!ready}
              value={text}
              onChange={(event) => change({ text: event.target.value })}
              placeholder="Write your post…"
            />
          </Field>
          <Upload
            onFile={(file) =>
              void action(async () => {
                if (images.length >= 8)
                  throw Error("Attach up to eight images.");
                const image = await upload(ws, file, "Browser campaigns");
                change((current) => ({
                  images: [...current.images, image].slice(0, 8),
                }));
              }, "Image attached")
            }
          />
          {images.map((image, index) => (
            <div className="post" key={image}>
              <AssetImage
                asset={image}
                alt={
                  index === 0
                    ? "Browser campaign attachment"
                    : "Browser campaign attachment " + (index + 1)
                }
              />
              <Button
                className="secondary"
                onClick={() =>
                  change((current) => ({
                    images: current.images.filter((item) => item !== image),
                  }))
                }
              >
                Remove attachment
              </Button>
            </div>
          ))}
          <Field label="Campaign tags (optional)">
            <input
              maxLength={180}
              value={tags}
              onChange={(event) => change({ tags: event.target.value })}
            />
          </Field>
          <Field label="Start later (optional)">
            <input
              type="datetime-local"
              value={schedule}
              onChange={(event) => change({ schedule: event.target.value })}
            />
          </Field>
          <Button
            disabled={
              !ready || busy || !selected.length || !name.trim() || !text.trim()
            }
            onClick={launch}
          >
            <Send size={16} />{" "}
            {schedule ? "Schedule browser campaign" : "Start browser campaign"}
          </Button>
        </Card>
        <Card className="form">
          <h2>Destinations</h2>
          <Field label="Destination URLs">
            <textarea
              rows={4}
              value={urls}
              onChange={(event) => setUrls(event.target.value)}
              placeholder="Paste one URL per line"
            />
          </Field>
          <div className="actions">
            <Button className="secondary" onClick={() => importUrls(urls)}>
              Import URLs
            </Button>
            <Button
              className="secondary"
              onClick={() =>
                importUrls(
                  Object.keys(communities)
                    .map((key) =>
                      sandboxUrl(location.origin, key as CommunityKey),
                    )
                    .join("\n"),
                )
              }
            >
              Add sandbox communities
            </Button>
            <label className="button secondary file-button">
              Import URL file
              <input
                aria-label="Import URL file"
                type="file"
                accept=".txt,.csv,.json,text/plain,text/csv,application/json"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file)
                    void action(async () => {
                      if (file.size > 1048576)
                        throw Error("Choose a file under 1 MB.");
                      importUrls(await file.text());
                    });
                  event.target.value = "";
                }}
              />
            </label>
          </div>
          {destinations.length > 0 && (
            <>
              <div className="filters">
                <input
                  aria-label="Search destinations"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search names, URLs, categories, or tags"
                />
                <Select
                  aria-label="Filter destinations"
                  items={[
                    "All destinations",
                    "Favorites",
                    "Facebook groups",
                    "Test sandbox",
                  ]}
                  value={filter}
                  onChange={(event) => setFilter(event.target.value)}
                />
              </div>
              <div className="actions">
                <Button
                  className="secondary"
                  disabled={!visibleEligible.some((item) => !item.selected)}
                  onClick={() => changeVisibleSelection(true)}
                >
                  Select visible destinations
                </Button>
                <Button
                  className="secondary"
                  disabled={!visibleEligible.some((item) => item.selected)}
                  onClick={() => changeVisibleSelection(false)}
                >
                  Clear visible selection
                </Button>
                <small>
                  {selected.length} selected for {mode.toLowerCase()}
                </small>
              </div>
              <div className="actions">
                <Button
                  className="secondary"
                  onClick={() =>
                    download(
                      "destinations.json",
                      JSON.stringify(destinations, null, 2),
                    )
                  }
                >
                  Export destination JSON
                </Button>
                <Button
                  className="secondary"
                  onClick={() =>
                    download(
                      "destinations.csv",
                      csv(
                        destinations.map((item) => ({
                          url: item.url,
                          name: item.name,
                          category: item.category,
                          tags: item.tags,
                          notes: item.notes,
                          rules: item.rules,
                        })),
                      ),
                      "text/csv",
                    )
                  }
                >
                  Export destination CSV
                </Button>
                <Button
                  className="secondary"
                  disabled={!text.trim()}
                  onClick={() =>
                    void action(async () => {
                      const matches = destinations.filter(
                        (item) =>
                          item.enabled !== false &&
                          relevance(item, text).score > 0,
                      );
                      if (!matches.length)
                        throw Error(
                          "No destinations match the current content.",
                        );
                      await db.browserDestinations.bulkPut(
                        destinations.map((item) => ({
                          ...item,
                          selected: matches.some(
                            (match) => match.id === item.id,
                          ),
                        })),
                      );
                    })
                  }
                >
                  Select matching destinations
                </Button>
              </div>
            </>
          )}
          {shown.map((item) => (
            <div className="list-row" key={item.url}>
              <label className="check">
                <input
                  type="checkbox"
                  disabled={item.enabled === false}
                  checked={item.selected && item.enabled !== false}
                  onChange={(event) =>
                    void action(() =>
                      db.browserDestinations.update(item.id, {
                        selected: event.target.checked,
                      }),
                    )
                  }
                />
                <span>
                  <strong>{item.name}</strong>
                  <small>{item.url}</small>
                  {item.category && (
                    <small>
                      {item.category} · {item.tags}
                    </small>
                  )}
                  {relevance(item, text).score > 0 && (
                    <small>
                      Matches {relevance(item, text).reasons.join(", ")} ·{" "}
                      {relevance(item, text).score}/100
                    </small>
                  )}
                </span>
              </label>
              <div className="row wrap">
                {" "}
                <Pill>
                  {item.kind === "sandbox"
                    ? "Test sandbox"
                    : item.kind === "facebook"
                      ? "Manual handoff"
                      : "Unsupported"}
                </Pill>
                <Button className="secondary" onClick={() => setEditing(item)}>
                  {item.enabled === false ? "Disabled · Edit" : "Edit"}
                </Button>
                <Button
                  className="secondary"
                  aria-label={"Remove " + item.name}
                  onClick={() =>
                    void action(() => db.browserDestinations.delete(item.id))
                  }
                >
                  Remove
                </Button>
              </div>
            </div>
          ))}
        </Card>
      </div>
      <Card>
        <div className="row spread wrap">
          <div>
            <h2>
              <Plug size={17} /> Browser connection
            </h2>
            <p>
              The sandbox runs in this browser tab. The companion reports Chrome
              availability and does not inspect Facebook sessions.
            </p>
          </div>
          <Pill>
            {connected ? "Companion connected" : "Companion optional"}
          </Pill>
        </div>
        <div className="actions">
          <input
            aria-label="Chrome extension ID"
            placeholder="Chrome extension ID"
            value={extensionId}
            onChange={(event) => {
              setExtensionId(event.target.value);
              setCompanion(undefined);
            }}
          />
          <Button
            className="secondary"
            onClick={() =>
              void action(async () => {
                setCompanion(await connectCompanion(extensionId.trim()));
                localStorage.setItem(
                  "gp-browser-companion",
                  extensionId.trim(),
                );
              }, "Chrome companion connected")
            }
          >
            Connect companion
          </Button>
        </div>
      </Card>
      {companion && (
        <Card>
          <h2>Connection diagnostics</h2>
          <p>
            Companion {companion.extensionVersion ?? "1.0.0"} · Chrome ·
            Protocol {companion.version}
          </p>
          <p>
            Facebook group handoff is available. Facebook account authorization
            has not been configured.
          </p>
          <Button
            className="secondary"
            onClick={() => {
              setCompanion(undefined);
              localStorage.removeItem("gp-browser-companion");
              setExtensionId("");
            }}
          >
            Disconnect companion
          </Button>
        </Card>
      )}
      {editing && (
        <Modal title="Destination details" close={() => setEditing(undefined)}>
          <form
            className="form"
            onSubmit={(event) => {
              event.preventDefault();
              void action(async () => {
                await db.browserDestinations.put(editing);
                setEditing(undefined);
              }, "Destination saved");
            }}
          >
            <p>{editing.url}</p>
            {(["name", "category", "tags", "notes", "rules"] as const).map(
              (field) => (
                <Field
                  key={field}
                  label={field === "rules" ? "Posting rules" : readable(field)}
                >
                  <input
                    required={field === "name"}
                    value={editing[field] ?? ""}
                    onChange={(event) =>
                      setEditing({ ...editing, [field]: event.target.value })
                    }
                  />
                </Field>
              ),
            )}
            <label className="check">
              <input
                type="checkbox"
                checked={editing.favorite ?? false}
                onChange={(event) =>
                  setEditing({ ...editing, favorite: event.target.checked })
                }
              />{" "}
              Favorite
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={editing.enabled !== false}
                onChange={(event) =>
                  setEditing({ ...editing, enabled: event.target.checked })
                }
              />{" "}
              Available for campaigns
            </label>
            <Button>Save destination</Button>
          </form>
        </Modal>
      )}
      {!run ? (
        <Card>
          <Empty title="Start a campaign to see live execution" />
        </Card>
      ) : (
        <>
          <Card className="command-card">
            <div className="row spread wrap">
              <div>
                <Pill>{readable(run.status)}</Pill>
                <h2>{run.name}</h2>
                {sourceLink && (
                  <p>
                    Existing Facebook post ·{" "}
                    <a
                      href={sourceLink}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open original post
                    </a>
                  </p>
                )}
                <small>
                  {targets.every((target) => target.kind === "sandbox")
                    ? "Sandbox execution"
                    : targets.every((target) => target.kind !== "sandbox")
                      ? "Live handoff"
                      : "Mixed legacy campaign"}
                </small>
                {run.scheduled && <p>Scheduled for {date(run.scheduled)}</p>}
                {run.tags && <small>{run.tags}</small>}
                <p>
                  <Clock size={15} />{" "}
                  {elapsed(
                    (targets.every((target) => done(target.state))
                      ? Math.max(
                          run.created,
                          ...targets.map(
                            (target) => target.finished ?? run.created,
                          ),
                        )
                      : clock) - run.created,
                  )}{" "}
                  · {settled} of {targets.length} settled · {waiting} awaiting
                  your action
                </p>
              </div>
              <div
                className="ring"
                style={{
                  background:
                    "conic-gradient(var(--primary) " +
                    progress +
                    "%, var(--border) 0)",
                }}
              >
                <span>{progress}%</span>
              </div>
            </div>
            {nextTarget && (
              <p className="batch-next">
                <strong>Next group</strong> {nextTarget.name}.{" "}
                {attachmentsRequested
                  ? "Use the images already downloaded for this campaign."
                  : "The first handoff downloads the campaign images."}
              </p>
            )}
            <div className="actions">
              {nextTarget && run.status === "running" && (
                <a
                  className="button"
                  href={nextTarget.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    void action(
                      () =>
                        prepareHandoff(run, nextTarget, attachmentsRequested),
                      "Next group prepared. Review and publish in Facebook.",
                    )
                  }
                >
                  Prepare next Facebook group
                </a>
              )}
              <select
                aria-label="Execution campaign"
                value={run.id}
                onChange={(event) => setRunId(event.target.value)}
              >
                {runs.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
              {run.status === "running" && (
                <Button
                  className="secondary"
                  onClick={() =>
                    void action(() => controlBrowserRun(run.id, "pause"))
                  }
                >
                  Pause execution
                </Button>
              )}
              {run.status === "paused" && (
                <Button
                  onClick={() =>
                    void action(() => controlBrowserRun(run.id, "resume"))
                  }
                >
                  Resume execution
                </Button>
              )}
              {["running", "paused", "scheduled"].includes(run.status) && (
                <Button className="danger" onClick={() => setStop(true)}>
                  Stop execution
                </Button>
              )}
              <Button className="secondary" onClick={() => report("csv")}>
                Download execution CSV
              </Button>
              <Button className="secondary" onClick={() => report("json")}>
                Download execution JSON
              </Button>
            </div>
          </Card>
          <div className="grid dashboard-charts">
            <Card>
              <h2>Execution targets</h2>
              {targets.map((target) => (
                <div className="list-row" key={target.id}>
                  <div>
                    <strong>{target.name}</strong>
                    <small>{target.url}</small>
                    {target.started && (
                      <small>
                        Duration:{" "}
                        {elapsed((target.finished ?? clock) - target.started)}
                      </small>
                    )}
                    <small>{target.history.at(-1)?.detail}</small>
                    {target.error && <small>Error class: {target.error}</small>}
                    {target.receipt && (
                      <small>
                        {target.archivedReceipt
                          ? "Archived test receipt"
                          : "Verified sandbox receipt"}
                        : {target.receipt}
                      </small>
                    )}
                    {target.state === "AWAITING_USER_ACTION" && (
                      <div className="actions">
                        <a
                          className="button"
                          href={target.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() =>
                            void action(
                              () => prepareHandoff(run, target),
                              "Post prepared. Review and publish in Facebook.",
                            )
                          }
                        >
                          Prepare and open Facebook
                        </a>
                        <Button
                          className="secondary"
                          onClick={() =>
                            void action(
                              () => navigator.clipboard.writeText(run.text),
                              "Description copied",
                            )
                          }
                        >
                          Copy description
                        </Button>
                        {runImages(run).map((image, index) => (
                          <Button
                            key={image}
                            className="secondary"
                            onClick={() =>
                              void action(async () => {
                                const file = await db.mediaAssets.get(image);
                                if (file?.ws !== ws)
                                  throw Error("Image unavailable.");
                                download(file.name, file.blob);
                              })
                            }
                          >
                            {index === 0
                              ? "Download image"
                              : "Download image " + (index + 1)}
                          </Button>
                        ))}

                        <Button
                          className="secondary"
                          onClick={() =>
                            void action(() =>
                              recordFacebookHandoff(target.id, true),
                            )
                          }
                        >
                          Record manual publication
                        </Button>
                        <Button
                          className="secondary"
                          onClick={() =>
                            void action(() =>
                              recordFacebookHandoff(target.id, false),
                            )
                          }
                        >
                          Dismiss handoff
                        </Button>
                      </div>
                    )}
                    {target.state === "AWAITING_APPROVAL" &&
                      !target.archivedReceipt &&
                      target.receipt && (
                        <div className="actions">
                          <a
                            className="button secondary"
                            href={
                              target.url +
                              "&receipt=" +
                              encodeURIComponent(target.receipt)
                            }
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Open moderation receipt
                          </a>
                          <Button
                            className="secondary"
                            onClick={() =>
                              void action(() => checkSandboxResult(target.id))
                            }
                          >
                            Check approval
                          </Button>
                        </div>
                      )}
                  </div>
                  <Pill>
                    {target.userReported
                      ? "User-reported"
                      : readable(target.state)}
                  </Pill>
                </div>
              ))}
            </Card>
            <Card>
              <div className="row spread">
                <h2>Execution timeline</h2>
                <ShieldCheck size={19} />
              </div>
              {timeline.slice(0, 30).map((entry, index) => (
                <div className="list-row" key={index}>
                  <div>
                    <strong>{readable(entry.state)}</strong>
                    <small>
                      {entry.target} · {entry.detail}
                    </small>
                  </div>
                  <small>{date(entry.at)}</small>
                </div>
              ))}
            </Card>
          </div>
        </>
      )}
      {stop && run && (
        <Confirm
          title="Stop browser campaign?"
          close={() => setStop(false)}
          run={() => controlBrowserRun(run.id, "stop")}
        >
          Unfinished targets will be cancelled. A test submission that already
          reached the sandbox may remain there.
        </Confirm>
      )}
    </>
  );
}
