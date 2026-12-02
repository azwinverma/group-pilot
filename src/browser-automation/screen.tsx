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
  Pill,
  Title,
  Upload,
  upload,
  useApp,
  useRows,
} from "../ui";
import {
  communities,
  destination,
  done,
  sandboxUrl,
  type CommunityKey,
} from "./model";
import {
  checkSandboxResult,
  controlBrowserRun,
  launchBrowserRun,
  recordFacebookHandoff,
} from "./queue";
import { connectCompanion } from "./companion";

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
  const selected = destinations
    .filter((item) => item.selected)
    .map((item) => item.url);
  const [urls, setUrls] = useState("");
  const [name, setName] = useState(""),
    [text, setText] = useState(""),
    [image, setImage] = useState<string>(),
    [busy, setBusy] = useState(false);
  const [runId, setRunId] = useState(""),
    [stop, setStop] = useState(false),
    [clock, setClock] = useState(Date.now());
  const [extensionId, setExtensionId] = useState(
    () => localStorage.getItem("gp-browser-companion") ?? "",
  );
  const [connected, setConnected] = useState(false);
  const run = runs.find((item) => item.id === runId) ?? runs[0];
  const targets = all.filter((target) => target.run === run?.id);
  const settled = targets.filter((target) => done(target.state)).length;
  const progress = targets.length
    ? Math.round((settled / targets.length) * 100)
    : 0;
  const waiting = targets.filter(
    (target) => target.state === "AWAITING_USER_ACTION",
  ).length;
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
      const lines = input
        .split(/[\n,]+/)
        .map((value) => value.trim())
        .filter(Boolean);
      if (!lines.length) throw Error("Enter one or more destination URLs.");
      const parsed = lines.map((line) => destination(line, location.origin));
      await db.browserDestinations.bulkPut(
        parsed.map((item) => ({
          ...item,
          id: ws + "|" + item.url,
          ws,
          selected: true,
        })),
      );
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
            { name, text, image },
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
      <div className="grid two">
        <Card className="form">
          <h2>Campaign content</h2>
          <Field label="Campaign name">
            <input
              maxLength={120}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Community announcement"
            />
          </Field>
          <Field label="Description">
            <textarea
              rows={5}
              maxLength={6000}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="Write your post…"
            />
          </Field>
          <Upload
            onFile={(file) =>
              void action(
                async () =>
                  setImage(await upload(ws, file, "Browser campaigns")),
                "Image attached",
              )
            }
          />
          {image && (
            <>
              <div className="post">
                <AssetImage asset={image} alt="Browser campaign attachment" />
              </div>
              <Button className="secondary" onClick={() => setImage(undefined)}>
                Remove attachment
              </Button>
            </>
          )}
          <Button
            disabled={busy || !selected.length || !name.trim() || !text.trim()}
            onClick={launch}
          >
            <Send size={16} /> Start browser campaign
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
                accept=".txt,.csv,text/plain,text/csv"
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
          {destinations.map((item) => (
            <div className="list-row" key={item.url}>
              <label className="check">
                <input
                  type="checkbox"
                  checked={selected.includes(item.url)}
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
              setConnected(false);
            }}
          />
          <Button
            className="secondary"
            onClick={() =>
              void action(async () => {
                await connectCompanion(extensionId.trim());
                setConnected(true);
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
            <div className="actions">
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
              {["running", "paused"].includes(run.status) && (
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
                      <small>Verified sandbox receipt: {target.receipt}</small>
                    )}
                    {target.state === "AWAITING_USER_ACTION" && (
                      <div className="actions">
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
                        {run.image && (
                          <Button
                            className="secondary"
                            onClick={() =>
                              void action(async () => {
                                const file = await db.mediaAssets.get(
                                  run.image!,
                                );
                                if (file?.ws !== ws)
                                  throw Error("Image unavailable.");
                                download(file.name, file.blob);
                              })
                            }
                          >
                            Download image
                          </Button>
                        )}
                        <a
                          className="button secondary"
                          href={target.url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Open Facebook group
                        </a>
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
                    {target.state === "AWAITING_APPROVAL" && target.receipt && (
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
