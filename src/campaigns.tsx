import { useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Check,
  Clock,
  FileDown,
  Image,
  Play,
  Plus,
  Send,
  Users,
  Workflow,
} from "lucide-react";
import {
  db,
  blankDraft,
  counts,
  id,
  industries,
  match,
  now,
  record,
  scenarios,
  topics,
  type Content,
  type Draft,
  type Campaign,
  type Target,
} from "./data";
import { control, launch, removeCampaign } from "./engine";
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
  LinkButton,
  Modal,
  Pill,
  Select,
  Title,
  Upload,
  upload,
  useApp,
  useRows,
} from "./ui";

export function Post({ content }: { content: Content }) {
  return (
    <div className="post">
      <div className="row">
        <span className="avatar">
          <Send size={15} />
        </span>
        <div>
          <strong>{content.name || "Untitled post"}</strong>
          <small>Simulated social preview</small>
        </div>
      </div>
      <p>{content.text || "Your post text will appear here."}</p>
      <AssetImage asset={content.image} alt="Campaign creative" />
    </div>
  );
}
export function useDraft(kind: string) {
  const ws = useApp((s) => s.ws),
    [params] = useSearchParams();
  const requested = params.get("draft");
  const saved = useLiveQuery(
    () =>
      requested ? db.drafts.get(requested) : db.drafts.get(ws + "-" + kind),
    [requested, ws, kind],
  );
  const workspaceDraft =
    saved?.ws === ws && saved.id === (requested ?? ws + "-" + kind)
      ? saved
      : undefined;
  const key = workspaceDraft?.id ?? ws + "-" + kind;
  const profile = useLiveQuery(() => db.profiles.get(ws), [ws]);
  const settings = useLiveQuery(() => db.settings.get(ws), [ws]);
  const brands = useRows(db.brandKits);
  const [local, setLocal] = useState<Draft>();
  const pending = useRef(new Map<string, Draft>());
  const draft =
    local?.id === key
      ? local
      : workspaceDraft
        ? workspaceDraft
        : {
            ...blankDraft(ws, profile?.category, settings?.scenario),
            id: key,
            brand: brands[0]?.id,
          };
  const change = (patch: Partial<Draft>) => {
    const next = { ...(pending.current.get(key) ?? draft), ...patch };
    pending.current.set(key, next);
    setLocal(next);
    void action(() => db.drafts.put(next));
  };
  return { ws, draft, change, profile, brands };
}
export function DraftImage({
  draft,
  change,
}: {
  draft: Draft;
  change: (patch: Partial<Draft>) => void;
}) {
  const media = useRows(db.mediaAssets);
  return (
    <div className="form">
      <Upload
        onFile={(file) =>
          void action(
            async () => change({ image: await upload(draft.ws, file) }),
            "Image uploaded",
          )
        }
      />
      <Field label="Media library">
        <select
          value={draft.image ?? ""}
          onChange={(e) => change({ image: e.target.value || undefined })}
        >
          <option value="">Choose an image</option>
          {media.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </Field>
      {draft.image && (
        <div className="row">
          <Image size={17} />
          <Button
            className="secondary"
            onClick={() => change({ image: undefined })}
          >
            Remove image
          </Button>
        </div>
      )}
    </div>
  );
}
export function Wizard() {
  const { draft, change, profile, brands } = useDraft("campaign"),
    navigate = useNavigate();
  const groups = useRows(db.communities),
    collections = useRows(db.communityCollections),
    templates = useRows(db.templates),
    targets = useRows(db.campaignTargets);
  const [step, setStep] = useState(0),
    [query, setQuery] = useState(""),
    [category, setCategory] = useState("All categories"),
    [onlyRecommended, setOnlyRecommended] = useState(false),
    [review, setReview] = useState<string>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const ranked = groups
    .map((g) => ({ g, ...match(g, draft, profile, targets) }))
    .sort((a, b) => b.score - a.score || a.g.name.localeCompare(b.g.name));
  const eligible = ranked.filter((r) => r.score > 0);
  const picks = eligible.filter((r) => draft.selected.includes(r.g.id));
  const recommended = eligible.filter((r) => r.score >= 44).slice(0, 12);
  const filtered = ranked.filter(
    ({ g, score }) =>
      (!onlyRecommended || score >= 44) &&
      (category === "All categories" || g.category === category) &&
      (g.name + " " + g.tags + " " + g.location)
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const toggle = (key: string) =>
    change({
      selected: draft.selected.includes(key)
        ? draft.selected.filter((s) => s !== key)
        : [...draft.selected, key],
    });
  const brand = brands.find((b) => b.id === draft.brand);
  const applyTemplate = (key: string) => {
    const template = templates.find((t) => t.id === key);
    if (template)
      change({
        text: [template.text, brand?.cta, brand?.hashtags]
          .filter(Boolean)
          .join("\n"),
        category: template.category,
        name: draft.name || template.name,
      });
  };
  const validate = (index: number) =>
    index === 0 && !draft.name.trim()
      ? "Enter a campaign name."
      : index === 0 && !draft.text.trim()
        ? "Enter a campaign description."
        : index === 1 && !picks.length
          ? "Select at least one eligible community."
          : index === 1 && draft.selected.length !== picks.length
            ? "Remove selections that are no longer eligible."
            : index === 2 &&
                draft.date &&
                !(new Date(draft.date).getTime() > now())
              ? "Choose a future schedule."
              : "";
  const next = () => {
    const message = validate(step);
    setError(message);
    if (!message) setStep(step + 1);
  };
  const start = () =>
    void action(async () => {
      const message = [0, 1, 2].map(validate).find(Boolean);
      if (message) throw Error(message);
      setBusy(true);
      try {
        const key = await launch(draft);
        navigate("/app/automation?campaign=" + key);
      } finally {
        setBusy(false);
      }
    }, "Campaign saved");
  return (
    <>
      <Title
        title="Create a campaign"
        sub="Write once, choose an audience, and run a simulated publishing workflow."
        actions={
          <LinkButton to="/app/campaigns" secondary>
            Campaign history
          </LinkButton>
        }
      />
      <div className="stepper">
        {["Content", "Audience", "Configuration", "Review"].map((label, i) => (
          <button
            key={label}
            type="button"
            disabled={i > step}
            className={i === step ? "active" : ""}
            onClick={() => {
              setStep(i);
              setError("");
            }}
          >
            <span>{i < step ? <Check size={14} /> : i + 1}</span>
            {label}
          </button>
        ))}
      </div>
      <div className="grid editor-grid">
        <Card className="form">
          {step === 0 && (
            <>
              <h2>Campaign content</h2>
              <Field label="Campaign name">
                <input
                  value={draft.name}
                  maxLength={120}
                  onChange={(e) => change({ name: e.target.value })}
                  placeholder="e.g. Weekend launch"
                />
              </Field>
              <div className="grid two">
                <Field label="Business category">
                  <Select
                    items={industries}
                    value={draft.category}
                    onChange={(e) => change({ category: e.target.value })}
                  />
                </Field>
                <Field label="Brand kit">
                  <select
                    value={draft.brand ?? ""}
                    onChange={(e) =>
                      change({ brand: e.target.value || undefined })
                    }
                  >
                    <option value="">None</option>
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <Field label="Use a template">
                <select
                  value=""
                  onChange={(e) => applyTemplate(e.target.value)}
                >
                  <option value="">Choose a template</option>
                  {[...templates]
                    .sort(
                      (a, b) =>
                        Number(b.category === draft.category) -
                        Number(a.category === draft.category),
                    )
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                </select>
              </Field>
              <Field label="Description">
                <textarea
                  rows={7}
                  maxLength={6000}
                  placeholder="Write something your communities will find useful…"
                  value={draft.text}
                  onChange={(e) => change({ text: e.target.value })}
                />
              </Field>
              <div className="row spread">
                <small>{draft.text.length} / 6,000 characters</small>
                <div className="row">
                  <Button
                    className="secondary"
                    onClick={() => change({ text: draft.text + " ✨" })}
                  >
                    ✨ Emoji
                  </Button>
                  <Button
                    className="secondary"
                    onClick={() =>
                      change({
                        text:
                          draft.text + " " + (brand?.hashtags || "#Community"),
                      })
                    }
                  >
                    Add hashtags
                  </Button>
                  <Button
                    className="secondary"
                    onClick={() =>
                      change({
                        text:
                          (draft.text ? draft.text + "\n\n" : "") +
                          (brand?.cta || "Message us for details."),
                      })
                    }
                  >
                    Add CTA
                  </Button>
                </div>
              </div>
              <DraftImage draft={draft} change={change} />
            </>
          )}
          {step === 1 && (
            <>
              <h2>Select communities</h2>
              <div className="filters">
                <input
                  aria-label="Find communities"
                  placeholder="Find communities"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <Select
                  aria-label="Filter by category"
                  items={["All categories", ...topics]}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                />
              </div>
              <div className="actions">
                <Button
                  className="secondary"
                  onClick={() => setOnlyRecommended((v) => !v)}
                >
                  {onlyRecommended
                    ? "Show all matches"
                    : "Recommend communities"}
                </Button>
                <Button
                  className="secondary"
                  disabled={!recommended.length}
                  onClick={() =>
                    change({ selected: recommended.map((r) => r.g.id) })
                  }
                >
                  Select recommended
                </Button>
                <Button
                  className="secondary"
                  disabled={!eligible.length}
                  onClick={() =>
                    change({ selected: eligible.map((r) => r.g.id) })
                  }
                >
                  Select all eligible
                </Button>
                <Button
                  className="secondary"
                  disabled={!draft.selected.length}
                  onClick={() => change({ selected: [] })}
                >
                  Clear selection
                </Button>
              </div>
              {collections.length > 0 && (
                <Field label="Select a collection">
                  <select
                    value=""
                    onChange={(e) =>
                      change({
                        selected: [
                          ...new Set([
                            ...draft.selected,
                            ...eligible
                              .filter((r) =>
                                collections
                                  .find((c) => c.id === e.target.value)
                                  ?.communityIds.includes(r.g.id),
                              )
                              .map((r) => r.g.id),
                          ]),
                        ],
                      })
                    }
                  >
                    <option value="">Choose a collection</option>
                    {collections.map((c) => (
                      <option value={c.id} key={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              <div className="audience-list">
                {!filtered.length && (
                  <Empty title="No matching communities">
                    <LinkButton to="/app/accounts" secondary>
                      Manage demo connection
                    </LinkButton>
                  </Empty>
                )}
                {filtered.map(({ g, score, reasons }) => (
                  <div className="list-row" key={g.id}>
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={draft.selected.includes(g.id)}
                        disabled={!score && !draft.selected.includes(g.id)}
                        onChange={() => toggle(g.id)}
                      />
                      <span>
                        <strong>{g.name}</strong>
                        <small>
                          {g.location} · {g.language} ·{" "}
                          {reasons.join(", ") || "Topic available"}
                        </small>
                      </span>
                    </label>
                    <div className="row">
                      <Pill>{score + "%"}</Pill>
                      <button
                        className="plain"
                        onClick={() => setReview(g.id)}
                        title={g.rules}
                      >
                        Rules
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
          {step === 2 && (
            <>
              <h2>Campaign settings</h2>
              <Field label="Start time">
                <Select
                  items={["Run now", "Schedule for later"]}
                  value={draft.date ? "Schedule for later" : "Run now"}
                  onChange={(e) => {
                    const date = new Date(now() + 3600000);
                    change({
                      date:
                        e.target.value === "Run now"
                          ? ""
                          : new Date(
                              date.getTime() - date.getTimezoneOffset() * 60000,
                            )
                              .toISOString()
                              .slice(0, 16),
                    });
                  }}
                />
              </Field>
              {draft.date && (
                <Field label="Scheduled date and time">
                  <input
                    type="datetime-local"
                    value={draft.date}
                    onChange={(e) => change({ date: e.target.value })}
                  />
                </Field>
              )}
              <Field label="Simulation scenario">
                <Select
                  items={scenarios}
                  value={draft.scenario}
                  onChange={(e) => change({ scenario: e.target.value })}
                />
              </Field>
              <Field label="Demo approvals">
                <Select
                  items={[
                    "Follow rules",
                    "Always require approval",
                    "Publish directly",
                  ]}
                  value={draft.approval}
                  onChange={(e) => change({ approval: e.target.value })}
                />
              </Field>
              <Field label="Campaign tags">
                <input
                  value={draft.tags}
                  onChange={(e) => change({ tags: e.target.value })}
                  placeholder="launch, weekend"
                />
              </Field>
              <label className="check">
                <input
                  type="checkbox"
                  checked={draft.duplicate}
                  onChange={(e) => change({ duplicate: e.target.checked })}
                />{" "}
                Prevent duplicate content in selected communities
              </label>
              <Button
                className="secondary"
                onClick={() => setReview("selected")}
              >
                Review promotion rules
              </Button>
            </>
          )}
          {step === 3 && (
            <>
              <h2>Review campaign</h2>
              <div className="list-row">
                <strong>Campaign</strong>
                <span>{draft.name}</span>
              </div>
              <div className="list-row">
                <strong>Communities</strong>
                <span>{picks.length}</span>
              </div>
              <div className="list-row">
                <strong>Scenario</strong>
                <span>{draft.scenario}</span>
              </div>
              <div className="list-row">
                <strong>Start</strong>
                <span>
                  {draft.date
                    ? date(new Date(draft.date).getTime())
                    : "Immediately"}
                </span>
              </div>
              <div className="list-row">
                <strong>Estimate</strong>
                <span>
                  {Math.max(3, Math.ceil(picks.length / 4) * 3)} seconds at
                  standard speed
                </span>
              </div>
              <div className="notice">
                Publishing and approval are simulated. Keep the app open to
                process the queue. {picks.filter((r) => r.g.approval).length}{" "}
                selected communities have approval rules.
              </div>
            </>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <div className="actions">
            {step > 0 && (
              <Button
                className="secondary"
                onClick={() => {
                  setStep(step - 1);
                  setError("");
                }}
              >
                Back
              </Button>
            )}
            {step < 3 ? (
              <Button onClick={next}>Continue</Button>
            ) : (
              <Button disabled={busy} onClick={start}>
                <Play size={16} />
                {draft.date
                  ? "Schedule Demo Campaign"
                  : "Start Automated Demo Campaign"}
              </Button>
            )}
          </div>
        </Card>
        <div className="stack">
          <Card>
            <h2>Post preview</h2>
            <Post content={draft} />
          </Card>
          <Card>
            <h2>Audience summary</h2>
            <p>
              <Users size={17} /> {picks.length} selected communities
            </p>
            <p>
              {picks.reduce((sum, r) => sum + r.g.members, 0).toLocaleString()}{" "}
              sample memberships. Communities may share members.
            </p>
            <small>Changes are saved to this browser.</small>
          </Card>
        </div>
      </div>
      {review && (
        <Modal
          title="Community promotion rules"
          close={() => setReview(undefined)}
        >
          {(review === "selected"
            ? picks
            : filtered.filter(({ g }) => g.id === review)
          ).map(({ g }) => (
            <div className="list-row" key={g.id}>
              <div>
                <strong>{g.name}</strong>
                <small>
                  {g.rules || "No saved rules"}
                  {g.approval ? " · Approval required" : ""}
                </small>
              </div>
            </div>
          ))}
        </Modal>
      )}
    </>
  );
}
export function exportReport(
  campaigns: Campaign[],
  targets: Target[],
  format: "csv" | "json",
) {
  if (format === "json") {
    download(
      "campaign-report.json",
      JSON.stringify(
        campaigns.map((c) => ({
          ...c,
          targets: targets.filter((t) => t.campaign === c.id),
        })),
        null,
        2,
      ),
    );
    return;
  }
  download(
    "campaign-report.csv",
    csv(
      campaigns.flatMap((c) => {
        const selected = targets.filter((t) => t.campaign === c.id);
        return (selected.length ? selected : [null]).map((t) => ({
          campaign: c.name,
          status: c.status,
          created: date(c.created),
          community: t?.name ?? "",
          simulatedOutcome: t?.status ?? "",
          attempts: t?.attempts ?? 0,
        }));
      }),
    ),
    "text/csv",
  );
}
export function Campaigns() {
  const ws = useApp((s) => s.ws),
    campaigns = useRows(db.campaigns),
    drafts = useRows(db.drafts),
    targets = useRows(db.campaignTargets),
    navigate = useNavigate();
  const [query, setQuery] = useState(""),
    [status, setStatus] = useState("All statuses"),
    [category, setCategory] = useState("All categories"),
    [since, setSince] = useState(""),
    [sort, setSort] = useState("Newest"),
    [cards, setCards] = useState(false),
    [remove, setRemove] = useState<{
      id: string;
      name: string;
      draft?: boolean;
    }>();
  const rows = campaigns
    .filter(
      (c) =>
        c.name.toLowerCase().includes(query.toLowerCase()) &&
        (status === "All statuses" || c.status === status) &&
        (category === "All categories" || c.category === category) &&
        (!since || c.created >= new Date(since + "T00:00").getTime()),
    )
    .sort((a, b) =>
      sort === "Most published"
        ? targets.filter((t) => t.campaign === b.id && t.status === "Published")
            .length -
          targets.filter((t) => t.campaign === a.id && t.status === "Published")
            .length
        : b.created - a.created,
    );
  const duplicate = (c: Campaign) =>
    void action(async () => {
      const draft = {
        ...blankDraft(ws, c.category, c.scenario),
        name: c.name + " (copy)",
        text: c.text,
        image: c.image,
        brand: c.brand,
        approval: c.approval,
        tags: c.tags,
      };
      await db.drafts.add(draft);
      await record(ws, "Campaign duplicated", draft.name, draft.id, "draft");
      navigate("/app/new?draft=" + draft.id);
    }, "Draft duplicated");
  const rowActions = (c: Campaign) => (
    <div className="actions">
      <LinkButton to={"/app/automation?campaign=" + c.id} secondary>
        View report
      </LinkButton>
      <Button className="secondary" onClick={() => duplicate(c)}>
        Duplicate
      </Button>
      <Button className="secondary" onClick={() => setRemove(c)}>
        Delete
      </Button>
    </div>
  );
  return (
    <>
      <Title
        title="Campaigns"
        sub="Review scheduled, active, and completed simulations."
        actions={
          <>
            <Button
              className="secondary"
              onClick={() => exportReport(rows, targets, "csv")}
            >
              CSV
            </Button>
            <Button
              className="secondary"
              onClick={() => exportReport(rows, targets, "json")}
            >
              JSON
            </Button>
            <LinkButton to="/app/new">
              <Plus size={16} /> New campaign
            </LinkButton>
          </>
        }
      />
      <Card className="filters">
        <input
          aria-label="Search campaigns"
          placeholder="Search campaigns"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Select
          aria-label="Filter by status"
          items={[
            "All statuses",
            "Running",
            "Paused",
            "Scheduled",
            "Completed",
            "Cancelled",
          ]}
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        />
        <Select
          aria-label="Filter by category"
          items={["All categories", ...industries]}
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        />
        <input
          type="date"
          aria-label="Created on or after"
          value={since}
          onChange={(e) => setSince(e.target.value)}
        />
        <Select
          aria-label="Sort campaigns"
          items={["Newest", "Most published"]}
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        />
        <Button className="secondary" onClick={() => setCards((v) => !v)}>
          {cards ? "Table view" : "Card view"}
        </Button>
      </Card>
      {!rows.length ? (
        <Card>
          <Empty title="No campaigns match these filters">
            <LinkButton to="/app/new" secondary>
              Create a campaign
            </LinkButton>
          </Empty>
        </Card>
      ) : cards ? (
        <div className="grid three">
          {rows.map((c) => (
            <Card key={c.id}>
              <div className="row spread">
                <h2>{c.name}</h2>
                <Pill>{c.status}</Pill>
              </div>
              <p>{date(c.created)}</p>
              {rowActions(c)}
            </Card>
          ))}
        </div>
      ) : (
        <Card className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Campaign</th>
                <th>Status</th>
                <th>Created</th>
                <th>Simulated posts</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id}>
                  <td>
                    <strong>{c.name}</strong>
                    <small>{c.category}</small>
                  </td>
                  <td>
                    <Pill>{c.status}</Pill>
                  </td>
                  <td>{date(c.created)}</td>
                  <td>
                    {
                      targets.filter(
                        (t) => t.campaign === c.id && t.status === "Published",
                      ).length
                    }
                  </td>
                  <td>{rowActions(c)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <Card>
        <h2>Saved drafts</h2>
        {drafts.length ? (
          drafts.map((d) => (
            <div className="list-row" key={d.id}>
              <Link to={"/app/new?draft=" + d.id}>
                {d.name || "Untitled draft"}
              </Link>
              <div className="actions">
                <LinkButton to={"/app/new?draft=" + d.id} secondary>
                  Resume
                </LinkButton>
                <Button
                  className="secondary"
                  onClick={() =>
                    setRemove({
                      id: d.id,
                      name: d.name || "Untitled draft",
                      draft: true,
                    })
                  }
                >
                  Delete
                </Button>
              </div>
            </div>
          ))
        ) : (
          <Empty title="No saved drafts" />
        )}
      </Card>
      {remove && (
        <Confirm
          title={remove.draft ? "Delete draft?" : "Delete campaign?"}
          close={() => setRemove(undefined)}
          run={() =>
            remove.draft
              ? db.drafts.delete(remove.id)
              : removeCampaign(remove.id)
          }
        >
          Remove {remove.name} and its campaign data from this workspace?
        </Confirm>
      )}
    </>
  );
}
export function Automation() {
  const campaigns = useRows(db.campaigns),
    all = useRows(db.campaignTargets),
    logs = useRows(db.activityLogs);
  const [params, setParams] = useSearchParams(),
    [filter, setFilter] = useState("All statuses"),
    [target, setTarget] = useState(""),
    [preview, setPreview] = useState(false),
    [cancel, setCancel] = useState(false);
  const campaign =
    campaigns.find((c) => c.id === params.get("campaign")) ??
    campaigns.find((c) => c.status === "Running") ??
    [...campaigns].sort((a, b) => b.created - a.created)[0];
  const rows = all.filter((t) => t.campaign === campaign?.id);
  const summary = counts(rows);
  const percent = summary.total
    ? Math.round((summary.done / summary.total) * 100)
    : 0;
  const active = rows.find(
    (t) =>
      ![
        "Queued",
        "Published",
        "Awaiting approval",
        "Failed",
        "Skipped",
        "Cancelled",
      ].includes(t.status),
  );
  const detail = rows.find((t) => t.id === target);
  const timeline = logs
    .filter(
      (l) => l.entity === campaign?.id || rows.some((t) => t.id === l.entity),
    )
    .sort((a, b) => b.at - a.at);
  return (
    <>
      <Title
        title="Automation Center"
        sub="Monitor the live queue and inspect simulated publishing outcomes."
        actions={
          <LinkButton to="/app/new">
            <Plus size={16} /> New campaign
          </LinkButton>
        }
      />
      {!campaign ? (
        <Card>
          <Empty title="No campaign in the queue">
            <LinkButton to="/app/new">Create a campaign</LinkButton>
          </Empty>
        </Card>
      ) : (
        <>
          <Card className="command-card">
            <div className="row spread wrap">
              <div>
                <Pill>Simulated publishing</Pill>
                <h2>{campaign.name}</h2>
                <p>
                  {active
                    ? active.status + " · " + active.name
                    : campaign.status === "Scheduled"
                      ? "Starts " + date(campaign.scheduled)
                      : campaign.status === "Running"
                        ? "Queued for processing"
                        : campaign.status}
                </p>
              </div>
              <div
                className="ring"
                style={{
                  background:
                    "conic-gradient(var(--primary) " +
                    percent +
                    "%, var(--border) 0)",
                }}
              >
                <span>{percent}%</span>
              </div>
            </div>
            <div className="actions">
              <select
                aria-label="Select campaign"
                value={campaign.id}
                onChange={(e) => {
                  setParams({ campaign: e.target.value });
                  setFilter("All statuses");
                }}
              >
                {campaigns.map((c) => (
                  <option value={c.id} key={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {campaign.status === "Running" && (
                <Button
                  className="secondary"
                  onClick={() =>
                    void action(() => control(campaign.id, "pause"))
                  }
                >
                  Pause
                </Button>
              )}
              {campaign.status === "Paused" && (
                <Button
                  onClick={() =>
                    void action(() => control(campaign.id, "resume"))
                  }
                >
                  Resume
                </Button>
              )}
              {["Scheduled", "Paused", "Running"].includes(campaign.status) && (
                <Button className="secondary" onClick={() => setCancel(true)}>
                  Cancel campaign
                </Button>
              )}
              {summary.failed > 0 && campaign.status !== "Cancelled" && (
                <Button
                  className="secondary"
                  onClick={() =>
                    void action(() => control(campaign.id, "retry"))
                  }
                >
                  Retry failed
                </Button>
              )}
              <Button className="secondary" onClick={() => setPreview(true)}>
                Content preview
              </Button>
              <Button
                className="secondary"
                onClick={() => exportReport([campaign], rows, "csv")}
              >
                <FileDown size={16} /> Download CSV
              </Button>
              <Button
                className="secondary"
                onClick={() => exportReport([campaign], rows, "json")}
              >
                JSON
              </Button>
            </div>
          </Card>
          <div className="grid seven">
            {Object.entries({
              Targets: summary.total,
              Queued: summary.queued,
              Processing: summary.processing,
              Published: summary.published,
              Approval: summary.approval,
              Failed: summary.failed,
              Skipped: summary.skipped,
            }).map(([label, total]) => (
              <Card key={label}>
                <small>{label}</small>
                <strong className="big-number">{total}</strong>
              </Card>
            ))}
          </div>
          <div className="grid dashboard-charts">
            <Card>
              <div className="row spread wrap">
                <h2>Target queue</h2>
                <Select
                  aria-label="Filter target status"
                  items={[
                    "All statuses",
                    ...new Set(rows.map((t) => t.status)),
                  ]}
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                />
              </div>
              {campaign.status === "Running" && (
                <p>
                  <Clock size={15} /> About{" "}
                  {Math.max(
                    1,
                    Math.ceil((summary.total - summary.done) / 4) * 3,
                  )}{" "}
                  seconds remaining at standard speed
                </p>
              )}
              {rows
                .filter((t) => filter === "All statuses" || t.status === filter)
                .map((t) => (
                  <div className="list-row" key={t.id}>
                    <button className="plain" onClick={() => setTarget(t.id)}>
                      {t.name}
                    </button>
                    <Pill>{t.status}</Pill>
                  </div>
                ))}
            </Card>
            <Card>
              <div className="row spread">
                <h2>Campaign timeline</h2>
                <Workflow size={19} />
              </div>
              {timeline.slice(0, 14).map((l) => (
                <div className="list-row" key={l.id}>
                  <div>
                    <strong>{l.title}</strong>
                    <small>{l.detail}</small>
                  </div>
                  <small>{new Date(l.at).toLocaleTimeString()}</small>
                </div>
              ))}
            </Card>
          </div>
          {preview && (
            <Modal title="Campaign content" close={() => setPreview(false)}>
              <Post content={campaign} />
            </Modal>
          )}
          {detail && (
            <Modal title={detail.name} close={() => setTarget("")}>
              <Pill>{detail.status}</Pill>
              {detail.history.map((entry, i) => (
                <div className="list-row" key={i}>
                  <div>
                    <strong>{entry.state}</strong>
                    {entry.detail && <small>{entry.detail}</small>}
                  </div>
                  <small>{date(entry.at)}</small>
                </div>
              ))}
              <div className="actions">
                {detail.status === "Failed" &&
                  campaign.status !== "Cancelled" && (
                    <Button
                      onClick={() =>
                        void action(() =>
                          control(campaign.id, "retry", detail.id),
                        )
                      }
                    >
                      Retry target
                    </Button>
                  )}
                {detail.status === "Awaiting approval" && (
                  <Button
                    onClick={() =>
                      void action(() =>
                        control(campaign.id, "approve", detail.id),
                      )
                    }
                  >
                    Simulate approval
                  </Button>
                )}
              </div>
            </Modal>
          )}
          {cancel && (
            <Confirm
              title="Cancel campaign?"
              close={() => setCancel(false)}
              run={() => control(campaign.id, "cancel")}
            >
              Stop queued and processing targets. Finished outcomes remain in
              the report.
            </Confirm>
          )}
        </>
      )}
    </>
  );
}
