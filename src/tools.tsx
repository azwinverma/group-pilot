import { normalizeSavedDestination } from "./browser-automation/catalog";
import {
  done as browserDone,
  states as browserStates,
  type State as BrowserState,
} from "./browser-automation/model";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Link, useNavigate } from "react-router-dom";
import {
  addDays,
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Plus, Sparkles, CalendarDays } from "lucide-react";
import { toast } from "sonner";
import QR from "qrcode";
import {
  db,
  blankBrand,
  blankDraft,
  blankProfile,
  counts,
  createWorkspace,
  defaults,
  id,
  industries,
  now,
  record,
  scenarios,
  syncAccount,
  type Brand,
  type CalendarEvent,
  type Design,
  type Media,
  type Template,
} from "./data";
import { launch, tick } from "./engine";
import { DraftImage, Post, exportReport, useDraft } from "./campaigns";
import {
  action,
  AssetImage,
  Button,
  Card,
  Confirm,
  date,
  download,
  Empty,
  Field,
  LinkButton,
  localDate,
  Modal,
  Pill,
  Select,
  Title,
  Upload,
  upload,
  useApp,
  useObjectUrl,
  useRows,
} from "./ui";

const copy = (text: string) =>
  void action(() => navigator.clipboard.writeText(text), "Copied to clipboard");
export function ContentStudio() {
  const { draft, change, brands, ws } = useDraft("content"),
    templates = useRows(db.templates),
    navigate = useNavigate();
  const brand = brands.find((b) => b.id === draft.brand);
  const duplicate = (campaign = false) =>
    void action(async () => {
      const out = {
        ...draft,
        id: id(),
        name: campaign ? draft.name : draft.name + " (copy)",
      };
      await db.drafts.add(out);
      navigate((campaign ? "/app/new" : "/app/content") + "?draft=" + out.id);
      await record(ws, "Draft saved", out.name, out.id, "draft");
    }, "Draft saved");
  return (
    <>
      <Title
        title="Content Studio"
        sub="Create and preview a community post. Edits are saved as a draft."
        actions={
          <Button onClick={() => duplicate(true)}>Convert into campaign</Button>
        }
      />
      <div className="grid editor-grid">
        <Card className="form">
          <Field label="Post title">
            <input
              value={draft.name}
              onChange={(e) => change({ name: e.target.value })}
            />
          </Field>
          <div className="grid two">
            <Field label="Template">
              <select
                value=""
                onChange={(e) => {
                  const t = templates.find(
                    (item) => item.id === e.target.value,
                  );
                  if (t)
                    change({
                      name: draft.name || t.name,
                      text: [t.text, brand?.cta, brand?.hashtags]
                        .filter(Boolean)
                        .join("\n"),
                      category: t.category,
                    });
                }}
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
            <Field label="Brand kit">
              <select
                value={draft.brand ?? ""}
                onChange={(e) => change({ brand: e.target.value || undefined })}
              >
                <option value="">None</option>
                {brands.map((b) => (
                  <option value={b.id} key={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Description">
            <textarea
              rows={10}
              value={draft.text}
              onChange={(e) => change({ text: e.target.value })}
              placeholder="Write your post…"
            />
          </Field>
          <small>{draft.text.length.toLocaleString()} characters</small>
          <div className="actions">
            {["✨", "📣", "🙌"].map((emoji) => (
              <Button
                className="secondary"
                aria-label={"Insert " + emoji}
                key={emoji}
                onClick={() => change({ text: draft.text + " " + emoji })}
              >
                {emoji}
              </Button>
            ))}
            <Button
              className="secondary"
              onClick={() =>
                change({
                  text:
                    draft.text +
                    "\n" +
                    (brand?.cta || "Message us for details."),
                })
              }
            >
              Insert CTA
            </Button>
            <Button
              className="secondary"
              onClick={() =>
                change({
                  text:
                    draft.text +
                    "\n" +
                    (brand?.hashtags || "#Community #LocalBusiness"),
                })
              }
            >
              Insert hashtags
            </Button>
          </div>
          <DraftImage draft={draft} change={change} />
          <div className="actions">
            <Button className="secondary" onClick={() => copy(draft.text)}>
              Copy
            </Button>
            <Button
              className="secondary"
              onClick={() => download("post.txt", draft.text, "text/plain")}
            >
              Export text
            </Button>
            <Button className="secondary" onClick={() => duplicate()}>
              Duplicate draft
            </Button>
          </div>
        </Card>
        <Card>
          <h2>Live post preview</h2>
          <Post content={draft} />
        </Card>
      </div>
    </>
  );
}
export function Templates() {
  const ws = useApp((s) => s.ws),
    templates = useRows(db.templates),
    navigate = useNavigate();
  const [edit, setEdit] = useState<Template>(),
    [query, setQuery] = useState("");
  const use = (t: Template) =>
    void action(async () => {
      const brand = await db.brandKits.where("ws").equals(ws).first();
      const d = {
        ...blankDraft(ws, t.category),
        name: t.name,
        text: [t.text, brand?.cta, brand?.hashtags].filter(Boolean).join("\n"),
        brand: brand?.id,
      };
      await db.drafts.add(d);
      navigate("/app/content?draft=" + d.id);
    });
  return (
    <>
      <Title
        title="Templates"
        sub="Save reusable snippets and industry-specific post starters."
        actions={
          <Button
            onClick={() =>
              setEdit({
                id: id(),
                ws,
                name: "",
                category: industries[0],
                text: "",
              })
            }
          >
            <Plus size={16} /> New template
          </Button>
        }
      />
      <Card>
        <input
          placeholder="Search templates and categories"
          aria-label="Search templates"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </Card>
      <div className="grid three">
        {templates
          .filter((t) =>
            (t.name + " " + t.category)
              .toLowerCase()
              .includes(query.toLowerCase()),
          )
          .map((t) => (
            <Card key={t.id}>
              <Pill>{t.category}</Pill>
              <h2>{t.name}</h2>
              <p>{t.text}</p>
              <div className="actions">
                <Button onClick={() => use(t)}>Use template</Button>
                <Button className="secondary" onClick={() => setEdit(t)}>
                  Edit
                </Button>
              </div>
            </Card>
          ))}
      </div>
      {edit && (
        <Modal
          title={edit.name || "New template"}
          close={() => setEdit(undefined)}
        >
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              void action(async () => {
                await db.templates.put(edit);
                setEdit(undefined);
              }, "Template saved");
            }}
          >
            <Field label="Name">
              <input
                required
                value={edit.name}
                onChange={(e) => setEdit({ ...edit, name: e.target.value })}
              />
            </Field>
            <Field label="Category">
              <Select
                items={industries}
                value={edit.category}
                onChange={(e) => setEdit({ ...edit, category: e.target.value })}
              />
            </Field>
            <Field label="Template text">
              <textarea
                required
                rows={6}
                value={edit.text}
                onChange={(e) => setEdit({ ...edit, text: e.target.value })}
              />
            </Field>
            <div className="actions">
              <Button>Save template</Button>
              {templates.some((t) => t.id === edit.id) && (
                <Button
                  type="button"
                  className="danger"
                  onClick={() =>
                    void action(async () => {
                      await db.templates.delete(edit.id);
                      setEdit(undefined);
                    })
                  }
                >
                  Delete
                </Button>
              )}
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
const aiModes = [
  "Caption",
  "Marketing hooks",
  "Calls to action",
  "Hashtags",
  "Product description",
  "Tone variations",
  "Short and long variants",
  "Seven-day plan",
  "Content improvement",
  "Community matching",
];
type Prompt = {
  category: string;
  product: string;
  audience: string;
  objective: string;
  tone: string;
  language: string;
  keywords: string;
};
function generate(p: Prompt, mode: string): string {
  const subject = p.product.trim(),
    audience = p.audience.trim() || "your community",
    goal = p.objective.trim() || "start a conversation";
  const tags = [p.category, ...p.keywords.split(/[,\s]+/), subject]
    .map((x) => x.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter(Boolean)
    .map((x) => "#" + x)
    .slice(0, 8)
    .join(" ");
  const hooks: Record<string, string> = {
    Friendly: "Have you tried",
    Professional: "Discover",
    Energetic: "Get ready for",
    Concise: "Introducing",
  };
  const en = hooks[p.tone] ?? "Meet";
  const nepali = p.language === "नेपाली";
  const lead = nepali
    ? "नमस्ते " + audience + "! " + subject + " बारे जान्नुहोस्।"
    : en +
      " " +
      subject +
      "? Built for " +
      audience +
      " who want to " +
      goal +
      ".";
  const cta = nepali
    ? "थप जानकारीका लागि सन्देश पठाउनुहोस्।"
    : p.tone === "Concise"
      ? "Message us for details."
      : "Tell us what matters to you, and message us for details.";
  const example: Record<string, string> = {
    Restaurant: "Share the menu, availability, and booking details.",
    "Real estate": "Include the price, location, and viewing options.",
    Recruitment: "Include the role, requirements, and application deadline.",
    "Education consultancy":
      "Include eligibility, dates, and registration instructions.",
    "Online seller": "Show the product, pricing, and delivery terms.",
  };
  const tip =
    example[p.category] ??
    "Include a specific benefit and one clear next step.";
  if (mode === "Hashtags") return tags;
  if (mode === "Marketing hooks")
    return [
      lead,
      nepali
        ? subject + " किन रोज्ने?"
        : "What could " + subject + " do for " + audience + "?",
      nepali ? cta : "A closer look at " + subject + " for " + audience,
    ].join("\n");
  if (mode === "Calls to action")
    return [
      cta,
      nepali
        ? subject + " बारे आफ्नो प्रश्न लेख्नुहोस्।"
        : "Ask us about " + subject + " in the comments.",
      nepali
        ? subject + " बारे थप जान्नुहोस्।"
        : "Save this for your next step toward " + goal + ".",
    ].join("\n");
  if (mode === "Seven-day plan")
    return [
      "Introduce",
      "Show a benefit of",
      "Share a customer question about",
      "Demonstrate",
      "Invite feedback on",
      "Post a tip about",
      "Follow up on",
    ]
      .map(
        (verb, i) =>
          "Day " +
          (i + 1) +
          " · " +
          verb +
          " " +
          subject +
          " for " +
          audience +
          ". " +
          (i % 2 ? tip : "Goal: " + goal + "."),
      )
      .join("\n");
  if (mode === "Content improvement")
    return [
      "Lead with " + subject + " for " + audience + ".",
      tip,
      "Connect your call to action to the goal: " + goal + ".",
      cta,
    ].join("\n");
  if (mode === "Community matching")
    return (
      "Look for " +
      p.category.toLowerCase() +
      " groups serving " +
      audience +
      " with topics related to " +
      (p.keywords || subject) +
      ". Compare local language and promotion rules, then check the campaign wizard for live relevance scores."
    );
  if (mode === "Tone variations")
    return Object.keys(hooks)
      .map((t) => t + "\n" + generate({ ...p, tone: t }, "Caption"))
      .join("\n\n");
  if (mode === "Short and long variants")
    return lead + "\n\n" + lead + " " + tip + " " + cta + "\n" + tags;
  if (mode === "Product description")
    return subject + "\n" + lead + " " + tip + "\n" + cta;
  return [lead, cta, tags].join("\n\n");
}
export function Intelligence() {
  const ws = useApp((s) => s.ws),
    navigate = useNavigate();
  const profile = useLiveQuery(() => db.profiles.get(ws), [ws]);
  const [input, setInput] = useState<Partial<Prompt>>({}),
    [mode, setMode] = useState(aiModes[0]),
    [output, setOutput] = useState("");
  const params: Prompt = {
    category: profile?.category ?? industries[0],
    audience: "",
    product: "",
    objective: profile?.goals ?? "",
    tone: profile?.tone ?? "Friendly",
    language: profile?.language ?? "English",
    keywords: "",
    ...input,
  };
  const save = (destination?: string) =>
    void action(async () => {
      const brand = await db.brandKits.where("ws").equals(ws).first();
      const draft = {
        ...blankDraft(ws, params.category),
        name: params.product,
        text: output,
        brand: brand?.id,
      };
      await db.drafts.add(draft);
      if (destination) navigate(destination + "?draft=" + draft.id);
    }, "Draft saved");
  return (
    <>
      <Title
        title="Pilot AI"
        sub="Generate marketing ideas with a local, rule-based writing assistant."
      />
      <div className="grid editor-grid">
        <Card>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              setOutput(generate(params, mode));
            }}
          >
            <Pill>Local demo intelligence</Pill>
            <Field label="Output type">
              <Select
                items={aiModes}
                value={mode}
                onChange={(e) => setMode(e.target.value)}
              />
            </Field>
            <Field label="Industry">
              <Select
                items={industries}
                value={params.category}
                onChange={(e) =>
                  setInput({ ...input, category: e.target.value })
                }
              />
            </Field>
            {(["product", "audience", "objective", "keywords"] as const).map(
              (key) => (
                <Field
                  key={key}
                  label={
                    key === "product"
                      ? "Product or service"
                      : key[0].toUpperCase() + key.slice(1)
                  }
                >
                  <input
                    required={key === "product"}
                    value={params[key]}
                    onChange={(e) =>
                      setInput({ ...input, [key]: e.target.value })
                    }
                  />
                </Field>
              ),
            )}
            <div className="grid two">
              <Field label="Tone">
                <Select
                  items={["Friendly", "Professional", "Energetic", "Concise"]}
                  value={params.tone}
                  onChange={(e) => setInput({ ...input, tone: e.target.value })}
                />
              </Field>
              <Field label="Language">
                <Select
                  items={["English", "नेपाली"]}
                  value={params.language}
                  onChange={(e) =>
                    setInput({ ...input, language: e.target.value })
                  }
                />
              </Field>
            </div>
            <Button>
              <Sparkles size={16} /> Generate
            </Button>
          </form>
        </Card>
        <Card>
          <h2>Generated content</h2>
          {output ? (
            <>
              <textarea
                aria-label="Generated content"
                rows={15}
                value={output}
                onChange={(e) => setOutput(e.target.value)}
              />
              <div className="actions">
                <Button className="secondary" onClick={() => copy(output)}>
                  Copy
                </Button>
                <Button className="secondary" onClick={() => save()}>
                  Save draft
                </Button>
                <Button
                  className="secondary"
                  onClick={() => save("/app/content")}
                >
                  Edit in Studio
                </Button>
                <Button onClick={() => save("/app/new")}>Convert</Button>
              </div>
            </>
          ) : (
            <Empty title="Your generated content will appear here" />
          )}
        </Card>
      </div>
    </>
  );
}
export function Analytics() {
  const all = useRows(db.campaigns),
    targets = useRows(db.campaignTargets),
    groups = useRows(db.communities);
  const [range, setRange] = useState("Last 30 days"),
    [since, setSince] = useState(""),
    [until, setUntil] = useState("");
  const duration = range === "Last 7 days" ? 7 : 30;
  const rows = all.filter((c) =>
    range === "Custom"
      ? (!since || c.created >= new Date(since + "T00:00").getTime()) &&
        (!until || c.created <= new Date(until + "T23:59:59.999").getTime())
      : range === "All time" || c.created >= now() - duration * 86400000,
  );
  const filtered = targets.filter((t) => rows.some((c) => c.id === t.campaign)),
    summary = counts(filtered);
  const percent = (num: number, den: number) =>
    den ? Math.round((num / den) * 100) + "%" : "0%";
  const end =
    range === "Custom" && until
      ? new Date(until + "T23:59:59.999").getTime()
      : now();
  const beginning =
    range === "Custom" && since
      ? new Date(since + "T00:00").getTime()
      : range === "Custom" || range === "All time"
        ? rows.reduce(
            (earliest, campaign) => Math.min(earliest, campaign.created),
            end - (duration - 1) * 86400000,
          )
        : end - (duration - 1) * 86400000;
  const span = Math.max(1, Math.ceil((end - beginning) / 86400000));
  const interval = Math.max(1, Math.ceil(span / 30));
  const daily = Array.from({ length: Math.ceil(span / interval) }, (_, i) => {
    const day = addDays(beginning, i * interval);
    day.setHours(0, 0, 0, 0);
    const next = addDays(day, interval).getTime();
    const within = (time: number) => time >= +day && time < next && time <= end;
    return {
      day: format(day, "MMM d"),
      campaigns: rows.filter((c) => within(c.created)).length,
      published: filtered.filter((t) =>
        t.history.some((h) => h.state === "Published" && within(h.at)),
      ).length,
    };
  });
  const compare = (days: number) => {
    const end = now(),
      window = days * 86400000;
    return [
      rows.filter((c) => c.created >= end - window).length,
      rows.filter(
        (c) => c.created >= end - 2 * window && c.created < end - window,
      ).length,
    ];
  };
  const [week, priorWeek] = compare(7),
    [month, priorMonth] = compare(30);
  return (
    <>
      <Title
        title="Analytics"
        sub="Review simulated publishing outcomes and estimated productivity."
        actions={
          <>
            <Button
              className="secondary"
              onClick={() => exportReport(rows, filtered, "csv")}
            >
              Export CSV
            </Button>
            <Button
              className="secondary"
              onClick={() => exportReport(rows, filtered, "json")}
            >
              Export JSON
            </Button>
          </>
        }
      />
      <Card className="filters">
        <Select
          aria-label="Analytics date range"
          items={["Last 7 days", "Last 30 days", "All time", "Custom"]}
          value={range}
          onChange={(e) => setRange(e.target.value)}
        />
        {range === "Custom" && (
          <>
            <Field label="From">
              <input
                type="date"
                value={since}
                onChange={(e) => setSince(e.target.value)}
              />
            </Field>
            <Field label="Through">
              <input
                type="date"
                value={until}
                onChange={(e) => setUntil(e.target.value)}
              />
            </Field>
          </>
        )}
      </Card>
      <div className="grid three">
        {Object.entries({
          Campaigns: rows.length,
          "Simulated posts": summary.published,
          "Campaign completion": percent(
            rows.filter((c) => c.status === "Completed").length,
            rows.length,
          ),
          "Approval pending": percent(summary.approval, summary.total),
          "Simulated failure rate": percent(summary.failed, summary.total),
          "Time saved (est.)": summary.published * 3 + " min",
        }).map(([label, total]) => (
          <Card key={label}>
            <small>{label}</small>
            <strong className="big-number">{total}</strong>
          </Card>
        ))}
      </div>
      <Card>
        <h2>Publishing over time</h2>
        <p>Campaigns and simulated publishes in the selected date range.</p>
        <div className="chart">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={daily}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="day" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="campaigns" fill="#4f46e5" />
              <Bar dataKey="published" fill="#16a34a" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <div className="grid three">
        <Card>
          <h2>Campaign comparisons</h2>
          <p>
            Last 7 days · {week} compared with {priorWeek} in the prior period
          </p>
          <p>
            Last 30 days · {month} compared with {priorMonth} in the prior
            period
          </p>
        </Card>
        <Card>
          <h2>Community categories</h2>
          {[...new Set(groups.map((g) => g.category))].map((k) => (
            <div className="list-row" key={k}>
              {k}
              <strong>{groups.filter((g) => g.category === k).length}</strong>
            </div>
          ))}
        </Card>
        <Card>
          <h2>Content categories</h2>
          {[...new Set(rows.map((c) => c.category))].map((k) => (
            <div className="list-row" key={k}>
              {k}
              <strong>{rows.filter((c) => c.category === k).length}</strong>
            </div>
          ))}
        </Card>
      </div>
      <Card>
        <h2>Community outcomes</h2>
        {!filtered.length ? (
          <Empty title="Run a campaign to see outcomes" />
        ) : (
          [...new Map(filtered.map((t) => [t.community, t.name]))].map(
            ([key, name]) => {
              const t = counts(filtered.filter((t) => t.community === key));
              return (
                <div className="list-row" key={key}>
                  {name}
                  <small>
                    {t.published} published · {t.approval} pending · {t.failed}{" "}
                    failed · {t.skipped} skipped
                  </small>
                </div>
              );
            },
          )
        )}
      </Card>
    </>
  );
}
export function Calendar() {
  const ws = useApp((s) => s.ws),
    events = useRows(db.calendarEvents),
    campaigns = useRows(db.campaigns);
  const [view, setView] = useState("Month"),
    [cursor, setCursor] = useState(new Date()),
    [edit, setEdit] = useState<CalendarEvent>(),
    [category, setCategory] = useState("All categories"),
    [status, setStatus] = useState("All statuses"),
    [drag, setDrag] = useState<{
      id: string;
      offset: number;
      campaign?: boolean;
    }>();
  const weekday = { weekStartsOn: 1 as const };
  const days =
    view === "Week"
      ? eachDayOfInterval({
          start: startOfWeek(cursor, weekday),
          end: endOfWeek(cursor, weekday),
        })
      : eachDayOfInterval({
          start: startOfWeek(startOfMonth(cursor), weekday),
          end: endOfWeek(endOfMonth(cursor), weekday),
        });
  const displayed = events.filter(
    (e) => category === "All categories" || e.category === category,
  );
  const scheduled = campaigns.filter(
    (c) =>
      (c.status === "Scheduled" || c.scheduled > c.created) &&
      (status === "All statuses" || c.status === status) &&
      (category === "All categories" || c.category === category),
  );
  const first = new Date(days[0]);
  first.setHours(0, 0, 0, 0);
  const last = addDays(days[days.length - 1], 1);
  const expanded = displayed.flatMap((e) => {
    const times = [e.date];
    if (e.repeat)
      for (
        let i = Math.max(
          1,
          Math.floor((first.getTime() - e.date) / 604800000) - 1,
        );
        i < Math.max(1, Math.ceil((last.getTime() - e.date) / 604800000) + 1);
        i++
      )
        times.push(addDays(e.date, i * 7).getTime());
    return times
      .filter((time) => time >= first.getTime() && time < last.getTime())
      .map((time) => ({ key: e.id + "-" + time, time, event: e }));
  });
  const newEvent = (day = now()) =>
    setEdit({
      id: id(),
      ws,
      name: "",
      date: day,
      category: industries[0],
      repeat: false,
    });
  const shift = (amount: number) =>
    setCursor(
      view === "Week" ? addDays(cursor, amount * 7) : addMonths(cursor, amount),
    );
  const drop = (day: Date) =>
    void action(async () => {
      if (!drag) return;
      const when = day.getTime() + drag.offset;
      if (drag.campaign) {
        if (when < now()) throw Error("Choose a future schedule.");
        await db.transaction(
          "rw",
          [db.campaigns, db.jobs, db.activityLogs, db.notifications],
          async () => {
            const c = await db.campaigns.get(drag.id);
            if (c?.status !== "Scheduled")
              throw Error("Campaign has already started.");
            await db.campaigns.update(c.id, {
              scheduled: when,
              reminderAt: undefined,
            });
            await db.jobs.where("campaign").equals(c.id).modify({ due: when });
            await record(
              ws,
              "Campaign rescheduled",
              c.name,
              c.id,
              "schedule",
              "calendar",
            );
          },
        );
      } else await db.calendarEvents.update(drag.id, { date: when });
      setDrag(undefined);
    }, "Rescheduled");
  const offset = (time: number) => {
    const day = new Date(time);
    day.setHours(0, 0, 0, 0);
    return time - day.getTime();
  };
  return (
    <>
      <Title
        title="Calendar"
        sub="Plan content and schedule demo campaigns. The scheduler runs while this app is open."
        actions={
          <>
            <LinkButton to="/app/new" secondary>
              Schedule campaign
            </LinkButton>
            <Button onClick={() => newEvent()}>
              <Plus size={16} /> Add event
            </Button>
          </>
        }
      />
      <Card>
        <div className="toolbar">
          <Button className="secondary" onClick={() => shift(-1)}>
            Previous
          </Button>
          <strong>{format(cursor, "MMMM yyyy")}</strong>
          <Button className="secondary" onClick={() => shift(1)}>
            Next
          </Button>
          <Button className="secondary" onClick={() => setCursor(new Date())}>
            Today
          </Button>
          <Select
            aria-label="Calendar view"
            items={["Month", "Week", "Agenda"]}
            value={view}
            onChange={(e) => setView(e.target.value)}
          />
          <Select
            aria-label="Category"
            items={["All categories", ...industries]}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          />
          <Select
            aria-label="Campaign status"
            items={[
              "All statuses",
              "Scheduled",
              "Running",
              "Paused",
              "Completed",
              "Cancelled",
            ]}
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          />
        </div>
        {view === "Agenda" ? (
          <div>
            {[
              ...expanded.map((x) => ({
                ...x,
                name: x.event.name,
                open: () => setEdit(x.event),
              })),
              ...scheduled
                .filter(
                  (c) =>
                    c.scheduled >= first.getTime() &&
                    c.scheduled < last.getTime(),
                )
                .map((c) => ({
                  key: c.id,
                  time: c.scheduled,
                  name: c.name,
                  open: undefined,
                })),
            ]
              .sort((a, b) => a.time - b.time)
              .map((x) => (
                <div className="list-row" key={x.key}>
                  {x.open ? (
                    <button className="plain" onClick={x.open}>
                      {x.name}
                    </button>
                  ) : (
                    <Link to={"/app/automation?campaign=" + x.key}>
                      {x.name}
                    </Link>
                  )}
                  <small>{date(x.time)}</small>
                </div>
              ))}
          </div>
        ) : (
          <div className="calendar-wrap">
            <div className="calendar-grid">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((x) => (
                <strong key={x}>{x}</strong>
              ))}
              {days.map((day) => (
                <div
                  key={+day}
                  className={isSameDay(day, new Date()) ? "today-cell" : ""}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    drop(day);
                  }}
                >
                  <button
                    className="plain"
                    aria-label={"Add event " + format(day, "MMM d")}
                    onClick={() => newEvent(day.getTime() + 32400000)}
                  >
                    {format(day, "d")}
                  </button>
                  {expanded
                    .filter((e) => isSameDay(e.time, day))
                    .map((x) => (
                      <button
                        className="calendar-chip"
                        key={x.key}
                        draggable
                        onDragStart={() =>
                          setDrag({ id: x.event.id, offset: offset(x.time) })
                        }
                        onClick={() => setEdit(x.event)}
                      >
                        {x.event.name}
                      </button>
                    ))}
                  {scheduled
                    .filter((c) => isSameDay(c.scheduled, day))
                    .map((c) => (
                      <Link
                        className="calendar-chip campaign-chip"
                        key={c.id}
                        draggable={c.status === "Scheduled"}
                        onDragStart={() =>
                          setDrag({
                            id: c.id,
                            offset: offset(c.scheduled),
                            campaign: true,
                          })
                        }
                        to={"/app/automation?campaign=" + c.id}
                      >
                        {c.name}
                      </Link>
                    ))}
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>
      <Card>
        <h2>Upcoming reminders</h2>
        {[
          ...expanded
            .filter((x) => x.time >= now())
            .map((x) => ({ key: x.key, name: x.event.name, time: x.time })),
          ...scheduled
            .filter((c) => c.status === "Scheduled")
            .map((c) => ({ key: c.id, name: c.name, time: c.scheduled })),
        ]
          .sort((a, b) => a.time - b.time)
          .slice(0, 5)
          .map((x) => (
            <div className="list-row" key={x.key}>
              {x.name}
              <small>{date(x.time)}</small>
            </div>
          ))}
      </Card>
      {edit && (
        <Modal
          title={edit.name || "Add calendar event"}
          close={() => setEdit(undefined)}
        >
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              void action(async () => {
                await db.calendarEvents.put(edit);
                await record(
                  ws,
                  "Calendar event saved",
                  edit.name,
                  edit.id,
                  "calendar",
                );
                setEdit(undefined);
              }, "Event saved");
            }}
          >
            <Field label="Event name">
              <input
                required
                value={edit.name}
                onChange={(e) => setEdit({ ...edit, name: e.target.value })}
              />
            </Field>
            <Field label="Date and time">
              <input
                type="datetime-local"
                required
                value={Number.isFinite(edit.date) ? localDate(edit.date) : ""}
                onChange={(e) =>
                  setEdit({ ...edit, date: new Date(e.target.value).getTime() })
                }
              />
            </Field>
            <Field label="Category">
              <Select
                items={industries}
                value={edit.category}
                onChange={(e) => setEdit({ ...edit, category: e.target.value })}
              />
            </Field>
            <label className="check">
              <input
                type="checkbox"
                checked={edit.repeat}
                onChange={(e) => setEdit({ ...edit, repeat: e.target.checked })}
              />{" "}
              Repeat weekly
            </label>
            <div className="actions">
              <Button>Save event</Button>
              {events.some((e) => e.id === edit.id) && (
                <Button
                  type="button"
                  className="danger"
                  onClick={() =>
                    void action(async () => {
                      await db.calendarEvents.delete(edit.id);
                      setEdit(undefined);
                    })
                  }
                >
                  Delete event
                </Button>
              )}
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
export function Brands() {
  const ws = useApp((s) => s.ws),
    rows = useRows(db.brandKits),
    [edit, setEdit] = useState<Brand>(),
    [remove, setRemove] = useState<Brand>();
  return (
    <>
      <Title
        title="Brand kits"
        sub="Keep your campaign colors, logo, calls to action, and hashtags in one place."
        actions={
          <Button onClick={() => setEdit(blankBrand(ws))}>
            <Plus size={16} /> New brand kit
          </Button>
        }
      />
      <div className="grid three">
        {rows.map((b) => (
          <Card key={b.id}>
            <div className="row">
              <span className="swatch" style={{ background: b.primary }} />
              <span className="swatch" style={{ background: b.secondary }} />
              <AssetImage
                asset={b.logo}
                className="brand-logo"
                alt={b.name + " logo"}
              />
            </div>
            <h2>{b.name}</h2>
            <p>{b.description}</p>
            <small>
              {b.language} · {b.tone}
            </small>
            <div className="actions">
              <Button className="secondary" onClick={() => setEdit(b)}>
                Edit
              </Button>
              <Button
                className="secondary"
                onClick={() =>
                  void action(
                    () =>
                      db.brandKits.add({
                        ...b,
                        id: id(),
                        name: b.name + " (copy)",
                      }),
                    "Brand duplicated",
                  )
                }
              >
                Duplicate
              </Button>
              <Button className="secondary" onClick={() => setRemove(b)}>
                Delete
              </Button>
            </div>
          </Card>
        ))}
      </div>
      {!rows.length && (
        <Card>
          <Empty title="No brand kits yet" />
        </Card>
      )}
      {edit && (
        <Modal
          title={edit.name || "Create brand kit"}
          close={() => setEdit(undefined)}
        >
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              void action(async () => {
                await db.brandKits.put(edit);
                await record(
                  ws,
                  "Brand kit saved",
                  edit.name,
                  edit.id,
                  "brand",
                );
                setEdit(undefined);
              }, "Brand kit saved");
            }}
          >
            <div className="grid two">
              {(
                [
                  ["name", "Business name"],
                  ["description", "Description"],
                  ["contact", "Contact details"],
                  ["website", "Website"],
                  ["cta", "Default CTA"],
                  ["hashtags", "Default hashtags"],
                  ["language", "Language"],
                  ["tone", "Tone"],
                ] as const
              ).map(([key, label]) => (
                <Field key={key} label={label}>
                  <input
                    required={key === "name"}
                    value={edit[key]}
                    onChange={(e) =>
                      setEdit({ ...edit, [key]: e.target.value })
                    }
                  />
                </Field>
              ))}
              <Field label="Primary color">
                <input
                  type="color"
                  value={edit.primary}
                  onChange={(e) =>
                    setEdit({ ...edit, primary: e.target.value })
                  }
                />
              </Field>
              <Field label="Secondary color">
                <input
                  type="color"
                  value={edit.secondary}
                  onChange={(e) =>
                    setEdit({ ...edit, secondary: e.target.value })
                  }
                />
              </Field>
            </div>
            <Upload
              label="Upload brand logo"
              onFile={(file) =>
                void action(async () => {
                  const logo = await upload(ws, file, "Brand assets");
                  setEdit((current) =>
                    current ? { ...current, logo } : current,
                  );
                })
              }
            />
            <AssetImage
              asset={edit.logo}
              className="brand-logo"
              alt="Brand logo"
            />
            {edit.logo && (
              <Button
                type="button"
                className="secondary"
                onClick={() => setEdit({ ...edit, logo: undefined })}
              >
                Remove logo
              </Button>
            )}
            <Button>Save brand kit</Button>
          </form>
        </Modal>
      )}
      {remove && (
        <Confirm
          title="Delete brand kit?"
          close={() => setRemove(undefined)}
          run={() => db.brandKits.delete(remove.id)}
        >
          Remove {remove.name} from the workspace?
        </Confirm>
      )}
    </>
  );
}
async function transform(
  blob: Blob,
  width: number,
  height: number,
  crop: boolean,
) {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > 4096 ||
    height > 4096
  )
    throw Error("Enter whole-number dimensions between 1 and 4096.");
  const image = await createImageBitmap(blob);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw Error("Canvas is not available.");
    const ratio = (crop ? Math.max : Math.min)(
      width / image.width,
      height / image.height,
    );
    const w = image.width * ratio,
      h = image.height * ratio;
    context.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(Error("Image conversion failed."))),
        "image/webp",
        0.82,
      ),
    );
  } finally {
    image.close();
  }
}
function MediaTile({
  media,
  onEdit,
  onDelete,
  onUse,
}: {
  media: Media;
  onEdit: () => void;
  onDelete: () => void;
  onUse: () => void;
}) {
  const url = useObjectUrl(media.blob);
  return (
    <Card>
      <button
        className="media-preview"
        aria-label={"Preview " + media.name}
        onClick={onEdit}
      >
        {url && <img src={url} alt={media.name} />}
      </button>
      <h2>{media.name}</h2>
      <p>
        {media.folder} · {Math.ceil(media.blob.size / 1024)} KB ·{" "}
        {media.blob.type}
      </p>
      <div className="actions">
        <Button className="secondary" onClick={onEdit}>
          Edit
        </Button>
        <Button className="secondary" onClick={onUse}>
          Use in campaign
        </Button>
        <Button
          className="secondary"
          onClick={() => download(media.name, media.blob)}
        >
          Download
        </Button>
        <Button className="secondary" onClick={onDelete}>
          Delete
        </Button>
      </div>
    </Card>
  );
}
export function MediaLibrary() {
  const ws = useApp((s) => s.ws),
    rows = useRows(db.mediaAssets).filter(
      (asset) => asset.folder !== "Browser campaign snapshots",
    ),
    navigate = useNavigate();
  const [query, setQuery] = useState(""),
    [folder, setFolder] = useState("All folders"),
    [edit, setEdit] = useState<Media>(),
    [remove, setRemove] = useState<Media>(),
    [width, setWidth] = useState(1080),
    [height, setHeight] = useState(1080),
    [fit, setFit] = useState("Contain");
  const save = (e: FormEvent) => {
    e.preventDefault();
    void action(async () => {
      if (!edit) return;
      await db.mediaAssets.put(edit);
      setEdit(undefined);
    }, "Media saved");
  };
  const use = (media: Media) =>
    void action(async () => {
      const profile = await db.profiles.get(ws);
      const draft = { ...blankDraft(ws, profile?.category), image: media.id };
      await db.drafts.add(draft);
      navigate("/app/new?draft=" + draft.id);
    });
  const source = useObjectUrl(edit?.blob);
  return (
    <>
      <Title
        title="Media Library"
        sub="Upload, organize, and resize images stored in this browser."
      />
      <Card>
        <Upload
          onFile={(file) =>
            void action(async () => {
              const key = await upload(
                ws,
                file,
                folder === "All folders" ? "Uploads" : folder,
              );
              await record(ws, "Image uploaded", file.name, key, "media");
            }, "Image uploaded")
          }
        />
      </Card>
      <Card className="filters">
        <input
          aria-label="Search media"
          placeholder="Search files"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Select
          aria-label="Folder"
          items={["All folders", ...new Set(rows.map((r) => r.folder))]}
          value={folder}
          onChange={(e) => setFolder(e.target.value)}
        />
      </Card>
      <div className="grid three">
        {rows
          .filter(
            (r) =>
              (folder === "All folders" || r.folder === folder) &&
              r.name.toLowerCase().includes(query.toLowerCase()),
          )
          .map((m) => (
            <MediaTile
              key={m.id}
              media={m}
              onEdit={() => setEdit(m)}
              onDelete={() => setRemove(m)}
              onUse={() => use(m)}
            />
          ))}
      </div>
      {!rows.length && (
        <Card>
          <Empty title="Upload your first image" />
        </Card>
      )}
      {edit && (
        <Modal title="Edit image" close={() => setEdit(undefined)}>
          <form className="form" onSubmit={save}>
            {source && (
              <img className="edit-image" src={source} alt={edit.name} />
            )}
            <Field label="File name">
              <input
                required
                value={edit.name}
                onChange={(e) => setEdit({ ...edit, name: e.target.value })}
              />
            </Field>
            <Field label="Folder">
              <input
                required
                value={edit.folder}
                onChange={(e) => setEdit({ ...edit, folder: e.target.value })}
              />
            </Field>
            <div className="grid three">
              <Field label="Width">
                <input
                  type="number"
                  min={1}
                  max={4096}
                  value={width}
                  onChange={(e) => setWidth(Number(e.target.value))}
                />
              </Field>
              <Field label="Height">
                <input
                  type="number"
                  min={1}
                  max={4096}
                  value={height}
                  onChange={(e) => setHeight(Number(e.target.value))}
                />
              </Field>
              <Field label="Resize mode">
                <Select
                  items={["Contain", "Center crop"]}
                  value={fit}
                  onChange={(e) => setFit(e.target.value)}
                />
              </Field>
            </div>
            <div className="actions">
              <Button
                type="button"
                className="secondary"
                onClick={() =>
                  void action(async () => {
                    const blob = await transform(
                      edit.blob,
                      width,
                      height,
                      fit === "Center crop",
                    );
                    setEdit({
                      ...edit,
                      blob,
                      name: edit.name.replace(/\.[^.]+$/, "") + ".webp",
                    });
                  }, "Image resized and compressed")
                }
              >
                Resize and compress
              </Button>
              <Button>Save image</Button>
            </div>
          </form>
        </Modal>
      )}
      {remove && (
        <Confirm
          title="Delete image?"
          close={() => setRemove(undefined)}
          run={async () => {
            const referenced = await Promise.all([
              db.browserRuns
                .where("ws")
                .equals(ws)
                .filter(
                  (run) =>
                    run.image === remove.id ||
                    Boolean(run.images?.includes(remove.id)),
                )
                .count(),
              db.drafts
                .where("ws")
                .equals(ws)
                .filter((x) => x.image === remove.id)
                .count(),
              db.campaigns
                .where("ws")
                .equals(ws)
                .filter((x) => x.image === remove.id)
                .count(),
              db.brandKits
                .where("ws")
                .equals(ws)
                .filter((x) => x.logo === remove.id)
                .count(),
              db.designProjects
                .where("ws")
                .equals(ws)
                .filter((x) => x.image === remove.id)
                .count(),
              db.profiles
                .where("ws")
                .equals(ws)
                .filter((x) => x.logo === remove.id)
                .count(),
            ]);
            if (referenced.some(Boolean))
              throw Error(
                "Remove this image from its drafts, campaigns, brand kits, or designs before deleting it.",
              );
            await db.mediaAssets.delete(remove.id);
          }}
        >
          Remove {remove.name} from the media library?
        </Confirm>
      )}
    </>
  );
}
const newDesign = (ws: string): Design => ({
  id: id(),
  ws,
  name: "Untitled design",
  text: "Make your next launch count",
  color: "#4f46e5",
  ink: "#ffffff",
  width: 1080,
  font: 88,
  x: 8,
  y: 58,
  template: "Announcement",
});
export function DesignStudio() {
  const ws = useApp((s) => s.ws),
    projects = useRows(db.designProjects),
    brands = useRows(db.brandKits),
    media = useRows(db.mediaAssets);
  const [draft, setDraft] = useState(() => newDesign(ws));
  const ref = useRef<HTMLCanvasElement>(null);
  const asset = media.find((m) => m.id === draft.image);
  const brand = brands.find((b) => b.id === draft.brand);
  const logo = media.find((m) => m.id === brand?.logo);
  const set = (patch: Partial<Design>) => setDraft((d) => ({ ...d, ...patch }));
  useEffect(() => {
    const canvas = ref.current,
      ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let active = true;
    const paint = async () => {
      const [picture, mark] = await Promise.all([
        asset?.blob ? createImageBitmap(asset.blob) : undefined,
        logo?.blob ? createImageBitmap(logo.blob) : undefined,
      ]);
      try {
        if (!active) return;
        const w = canvas.width,
          h = canvas.height;
        ctx.fillStyle = draft.color;
        ctx.fillRect(0, 0, w, h);
        if (picture) {
          const scale = Math.min(w / picture.width, h / picture.height);
          ctx.globalAlpha = 0.64;
          ctx.drawImage(
            picture,
            (w - picture.width * scale) / 2,
            (h - picture.height * scale) / 2,
            picture.width * scale,
            picture.height * scale,
          );
          ctx.globalAlpha = 1;
        }
        if (mark) {
          const scale = Math.min(140 / mark.width, 110 / mark.height);
          ctx.drawImage(
            mark,
            w * 0.08,
            h * 0.08,
            mark.width * scale,
            mark.height * scale,
          );
        }
        ctx.fillStyle = draft.ink;
        ctx.font = "bold " + draft.font + "px system-ui";
        ctx.textBaseline = "top";
        const x = (w * draft.x) / 100,
          y = (h * draft.y) / 100,
          max = Math.max(10, w - x - w * 0.05);
        const lines: string[] = [];
        for (const paragraph of draft.text.split("\n")) {
          let line = "";
          for (const word of paragraph.split(/\s+/)) {
            if (line && ctx.measureText(line + " " + word).width > max) {
              lines.push(line);
              line = word;
            } else line = line ? line + " " + word : word;
          }
          lines.push(line);
        }
        lines.forEach((line, i) =>
          ctx.fillText(line, x, y + i * draft.font * 1.15, max),
        );
      } finally {
        picture?.close();
        mark?.close();
      }
    };
    void paint().catch(() => toast.error("Could not render the image."));
    return () => {
      active = false;
    };
  }, [draft, asset?.blob, logo?.blob]);
  return (
    <>
      <Title
        title="Design Studio"
        sub="Create a square or landscape campaign graphic and export it as a PNG."
        actions={
          <>
            <Button
              className="secondary"
              onClick={() => setDraft(newDesign(ws))}
            >
              New design
            </Button>
            <Button
              onClick={() =>
                void action(
                  () => db.designProjects.put(draft),
                  "Editable design saved",
                )
              }
            >
              Save design
            </Button>
          </>
        }
      />
      <div className="grid editor-grid">
        <Card className="form">
          <Field label="Saved projects">
            <select
              value={projects.some((p) => p.id === draft.id) ? draft.id : ""}
              onChange={(e) => {
                const project = projects.find((p) => p.id === e.target.value);
                if (project) setDraft(project);
              }}
            >
              <option value="">Choose a saved design</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Design name">
            <input
              value={draft.name}
              onChange={(e) => set({ name: e.target.value })}
            />
          </Field>
          <div className="grid two">
            <Field label="Template">
              <Select
                items={["Announcement", "Offer", "Event"]}
                value={draft.template ?? "Announcement"}
                onChange={(e) => {
                  const template = e.target.value;
                  set({
                    template,
                    text:
                      template === "Offer"
                        ? "A special offer for our community"
                        : template === "Event"
                          ? "You’re invited"
                          : "Make your next launch count",
                    color:
                      template === "Offer"
                        ? "#9a3412"
                        : template === "Event"
                          ? "#0f766e"
                          : "#4f46e5",
                  });
                }}
              />
            </Field>
            <Field label="Format">
              <Select
                items={["Square", "Landscape"]}
                value={draft.width === 1080 ? "Square" : "Landscape"}
                onChange={(e) =>
                  set({ width: e.target.value === "Square" ? 1080 : 1200 })
                }
              />
            </Field>
          </div>
          <Field label="Headline">
            <textarea
              value={draft.text}
              onChange={(e) => set({ text: e.target.value })}
            />
          </Field>
          <div className="grid two">
            <Field label="Background">
              <input
                type="color"
                value={draft.color}
                onChange={(e) => set({ color: e.target.value })}
              />
            </Field>
            <Field label="Text color">
              <input
                type="color"
                value={draft.ink}
                onChange={(e) => set({ ink: e.target.value })}
              />
            </Field>
            {(
              [
                ["font", "Font size", 140],
                ["x", "Horizontal position", 85],
                ["y", "Vertical position", 90],
              ] as const
            ).map(([key, label, max]) => (
              <Field key={key} label={label}>
                <input
                  type="range"
                  min={key === "font" ? 20 : 0}
                  max={max}
                  value={draft[key]}
                  onChange={(e) => set({ [key]: Number(e.target.value) })}
                />
              </Field>
            ))}
          </div>
          <Field label="Brand logo">
            <select
              value={draft.brand ?? ""}
              onChange={(e) => {
                const b = brands.find((x) => x.id === e.target.value);
                set({ brand: b?.id, color: b?.primary ?? draft.color });
              }}
            >
              <option value="">No brand</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Background image">
            <select
              value={draft.image ?? ""}
              onChange={(e) => set({ image: e.target.value || undefined })}
            >
              <option value="">No image</option>
              {media.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </Field>
          <Upload
            onFile={(file) =>
              void action(
                async () =>
                  set({ image: await upload(ws, file, "Design assets") }),
                "Image uploaded",
              )
            }
          />
          {projects.some((p) => p.id === draft.id) && (
            <Button
              className="danger"
              onClick={() =>
                void action(async () => {
                  await db.designProjects.delete(draft.id);
                  setDraft(newDesign(ws));
                }, "Design deleted")
              }
            >
              Delete design
            </Button>
          )}
        </Card>
        <Card>
          <h2>Graphic preview</h2>
          <canvas
            ref={ref}
            width={draft.width}
            height={draft.width === 1080 ? 1080 : 628}
            className="design-canvas"
          />
          <div className="actions">
            <Button
              onClick={() =>
                ref.current?.toBlob((blob) => {
                  if (blob)
                    download((draft.name.trim() || "design") + ".png", blob);
                }, "image/png")
              }
            >
              Export PNG
            </Button>
          </div>
        </Card>
      </div>
    </>
  );
}
const toolModes = [
  "Caption builder",
  "Hashtag organizer",
  "QR code generator",
  "UTM link builder",
  "Product description generator",
  "Job post generator",
  "Real estate description generator",
  "Image resizer",
  "Marketing checklist generator",
];
export function MarketingTools() {
  const [mode, setMode] = useState(toolModes[0]),
    [value, setValue] = useState(""),
    [fields, setFields] = useState({
      audience: "",
      source: "",
      medium: "",
      campaign: "",
    }),
    [out, setOut] = useState(""),
    [file, setFile] = useState<File>(),
    [w, setW] = useState(1080),
    [h, setH] = useState(1080);
  const run = (event: FormEvent) => {
    event.preventDefault();
    void action(async () => {
      const text = value.trim(),
        audience = fields.audience.trim() || "your local community";
      if (mode === "Image resizer") {
        if (!file) throw Error("Choose an image first.");
        download("resized.webp", await transform(file, w, h, false));
        return;
      }
      if (!text) throw Error("Enter a value first.");
      if (mode === "QR code generator")
        setOut(await QR.toDataURL(text, { width: 512, margin: 3 }));
      else if (mode === "UTM link builder") {
        const url = new URL(text);
        if (!["http:", "https:"].includes(url.protocol))
          throw Error("Enter an HTTP or HTTPS link.");
        for (const key of ["source", "medium", "campaign"] as const)
          if (fields[key]) url.searchParams.set("utm_" + key, fields[key]);
        setOut(url.href);
      } else if (mode === "Hashtag organizer")
        setOut(
          [
            ...new Set(
              text
                .split(/[,\s]+/)
                .map((tag) => tag.replace(/[^\p{L}\p{N}_]/gu, "").toLowerCase())
                .filter(Boolean),
            ),
          ]
            .map((tag) => "#" + tag)
            .join(" "),
        );
      else if (mode === "Marketing checklist generator")
        setOut(
          [
            "Define the audience: " + audience,
            "Write the main benefit of " + text,
            "Prepare an image and CTA",
            "Review community promotion rules",
            "Schedule the campaign",
            "Review simulated outcomes",
          ]
            .map((line) => "☐ " + line)
            .join("\n"),
        );
      else {
        const category =
          mode === "Job post generator"
            ? "Recruitment"
            : mode === "Real estate description generator"
              ? "Real estate"
              : mode === "Product description generator"
                ? "Online seller"
                : "Small business";
        setOut(
          generate(
            {
              category,
              product: text,
              audience,
              objective: "learn more",
              tone: "Friendly",
              language: "English",
              keywords: "",
            },
            mode === "Caption builder" ? "Caption" : "Product description",
          ),
        );
      }
    });
  };
  return (
    <>
      <Title
        title="Marketing tools"
        sub="Generate, prepare, and export assets locally."
      />
      <div className="grid editor-grid">
        <Card>
          <form className="form" onSubmit={run}>
            <Field label="Tool">
              <Select
                items={toolModes}
                value={mode}
                onChange={(e) => {
                  setMode(e.target.value);
                  setOut("");
                  setValue("");
                }}
              />
            </Field>
            {mode === "Image resizer" ? (
              <>
                <Upload
                  label={file?.name ?? "Upload a source image"}
                  onFile={setFile}
                />
                <div className="grid two">
                  <Field label="Width">
                    <input
                      type="number"
                      min={1}
                      max={4096}
                      value={w}
                      onChange={(e) => setW(Number(e.target.value))}
                    />
                  </Field>
                  <Field label="Height">
                    <input
                      type="number"
                      min={1}
                      max={4096}
                      value={h}
                      onChange={(e) => setH(Number(e.target.value))}
                    />
                  </Field>
                </div>
              </>
            ) : (
              <>
                <Field
                  label={
                    mode === "UTM link builder"
                      ? "Destination URL"
                      : mode === "QR code generator"
                        ? "Text or URL"
                        : mode === "Hashtag organizer"
                          ? "Hashtags, separated by spaces or commas"
                          : "Product, service, listing, or role"
                  }
                >
                  <input
                    required
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                  />
                </Field>
                {mode === "UTM link builder"
                  ? (["source", "medium", "campaign"] as const).map((key) => (
                      <Field key={key} label={"UTM " + key}>
                        <input
                          value={fields[key]}
                          onChange={(e) =>
                            setFields({ ...fields, [key]: e.target.value })
                          }
                        />
                      </Field>
                    ))
                  : !["QR code generator", "Hashtag organizer"].includes(
                      mode,
                    ) && (
                      <Field label="Audience">
                        <input
                          value={fields.audience}
                          onChange={(e) =>
                            setFields({ ...fields, audience: e.target.value })
                          }
                        />
                      </Field>
                    )}
              </>
            )}
            <Button>
              {mode === "Image resizer" ? "Resize and download" : "Generate"}
            </Button>
          </form>
        </Card>
        <Card>
          <h2>Result</h2>
          {out ? (
            mode === "QR code generator" ? (
              <>
                <img className="qr" src={out} alt="Generated QR code" />
                <a
                  download="grouppilot-qr.png"
                  href={out}
                  className="button secondary"
                >
                  Download QR code
                </a>
              </>
            ) : (
              <>
                <textarea
                  rows={10}
                  aria-label="Tool result"
                  readOnly
                  value={out}
                />
                <div className="actions">
                  <Button className="secondary" onClick={() => copy(out)}>
                    Copy result
                  </Button>
                  <Button
                    className="secondary"
                    onClick={() =>
                      download("marketing-output.txt", out, "text/plain")
                    }
                  >
                    Download text
                  </Button>
                </div>
              </>
            )
          ) : (
            <Empty
              title={
                mode === "Image resizer"
                  ? "Resized files download directly"
                  : "Enter details to generate a result"
              }
            />
          )}
        </Card>
      </div>
    </>
  );
}
export function Opportunities({ today = false }: { today?: boolean }) {
  const ws = useApp((s) => s.ws),
    navigate = useNavigate();
  const profile = useLiveQuery(() => db.profiles.get(ws), [ws]),
    drafts = useRows(db.drafts),
    campaigns = useRows(db.campaigns),
    targets = useRows(db.campaignTargets),
    saved = useRows(db.opportunities),
    events = useRows(db.calendarEvents),
    brands = useRows(db.brandKits),
    logs = useRows(db.activityLogs);
  const next = campaigns
    .filter((c) => c.status === "Scheduled")
    .sort((a, b) => a.scheduled - b.scheduled)[0];
  const issues = targets.filter((t) => t.status === "Failed");
  const nextEvent = events
    .filter((e) => e.date > now())
    .sort((a, b) => a.date - b.date)[0];
  const items = [
    {
      key: "goal-" + profile?.goals,
      title:
        "Plan a " + (profile?.category.toLowerCase() ?? "marketing") + " post",
      detail:
        "Create a post for " +
        (brands[0]?.name ?? profile?.business ?? "your workspace") +
        " that helps you " +
        (profile?.goals.toLowerCase() || "reach your audience") +
        ".",
      path: "/app/content",
    },
    ...(drafts.length
      ? [
          {
            key: "draft-" + drafts[0].id,
            title: "Finish your saved draft",
            detail:
              drafts[0].name || "Open your draft and finish the description.",
            path: "/app/new?draft=" + drafts[0].id,
          },
        ]
      : []),
    ...(next
      ? [
          {
            key: "schedule-" + next.id,
            title: "Review your next scheduled campaign",
            detail: next.name + " · " + date(next.scheduled),
            path: "/app/automation?campaign=" + next.id,
          },
        ]
      : []),
    ...(issues.length
      ? [
          {
            key: "issues-" + issues[0].campaign,
            title: "Review simulated failures",
            detail: issues.length + " failed targets could be retried.",
            path: "/app/automation?campaign=" + issues[0].campaign,
          },
        ]
      : []),
    ...(nextEvent
      ? [
          {
            key: "event-" + nextEvent.id,
            title: "Prepare for " + nextEvent.name,
            detail: date(nextEvent.date),
            path: "/app/calendar",
          },
        ]
      : []),
    ...(!logs.some((l) => l.type === "integration")
      ? [
          {
            key: "connect",
            title: "Sync fictional communities",
            detail:
              "Connect the demo provider to enable community recommendations.",
            path: "/app/accounts",
          },
        ]
      : []),
  ];
  const [view, setView] = useState("Current");
  const mark = (key: string, state: string, days = 0) =>
    void action(
      () =>
        db.opportunities.put({
          id: ws + "-" + key,
          ws,
          key,
          state,
          until: now() + days * 86400000,
          snapshot:
            items.find((item) => item.key === key) ??
            saved.find((entry) => entry.key === key)?.snapshot,
        }),
      state === "saved"
        ? "Opportunity saved"
        : state === "snoozed"
          ? "Snoozed until tomorrow"
          : undefined,
    );
  const visible =
    view === "Saved"
      ? saved
          .filter((entry) => entry.state === "saved")
          .flatMap((entry) => {
            const item =
              items.find((item) => item.key === entry.key) ?? entry.snapshot;
            return item ? [item] : [];
          })
      : items.filter((item) => {
          const entry = saved.find((entry) => entry.key === item.key);
          return (
            entry?.state !== "dismissed" &&
            (entry?.state !== "snoozed" || entry.until <= now())
          );
        });
  return (
    <>
      <Title
        title={today ? "Today" : "Opportunities"}
        sub={
          today
            ? format(new Date(), "EEEE, MMMM d · Your marketing priorities")
            : "Suggestions based on your current workspace."
        }
        actions={
          <Select
            aria-label="Opportunity view"
            items={["Current", "Saved"]}
            value={view}
            onChange={(e) => setView(e.target.value)}
          />
        }
      />
      <div className="grid two">
        {visible.map((item) => (
          <Card key={item.key}>
            <span className="feature-icon">
              <Sparkles size={20} />
            </span>
            <h2>{item.title}</h2>
            <p>{item.detail}</p>
            <div className="actions">
              <LinkButton to={item.path}>Open</LinkButton>
              <Button
                className="secondary"
                onClick={() => mark(item.key, "saved")}
              >
                Save
              </Button>
              <Button
                className="secondary"
                onClick={() => mark(item.key, "snoozed", 1)}
              >
                Snooze
              </Button>
              <Button
                className="secondary"
                onClick={() => mark(item.key, "dismissed")}
              >
                Dismiss
              </Button>
              <Button
                className="secondary"
                onClick={() =>
                  void action(async () => {
                    const d = {
                      ...blankDraft(ws, profile?.category),
                      name: item.title,
                      text: item.detail,
                    };
                    await db.drafts.add(d);
                    navigate("/app/content?draft=" + d.id);
                  }, "Draft created")
                }
              >
                Convert to draft
              </Button>
              <Button
                className="secondary"
                onClick={() =>
                  void action(async () => {
                    const event = {
                      id: id(),
                      ws,
                      name: item.title,
                      date: now() + 86400000,
                      category: profile?.category ?? industries[0],
                      repeat: false,
                    };
                    await db.calendarEvents.add(event);
                    await record(
                      ws,
                      "Opportunity added to calendar",
                      event.name,
                      event.id,
                      "calendar",
                    );
                  }, "Added to calendar")
                }
              >
                Add to calendar
              </Button>
            </div>
          </Card>
        ))}
      </div>
      {!visible.length && (
        <Card>
          <Empty title="No opportunities in this view" />
        </Card>
      )}
    </>
  );
}
export function ActivityLogs() {
  const rows = useRows(db.activityLogs),
    [query, setQuery] = useState(""),
    [type, setType] = useState("All actions");
  const filtered = rows
    .filter(
      (log) =>
        (type === "All actions" || log.type === type) &&
        (log.title + " " + log.detail + " " + log.entity)
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .sort((a, b) => b.at - a.at);
  return (
    <>
      <Title
        title="Activity logs"
        sub="A timestamped record of workspace and simulation activity."
      />
      <Card className="filters">
        <input
          aria-label="Search activity"
          placeholder="Search activity"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Select
          aria-label="Action type"
          items={["All actions", ...new Set(rows.map((l) => l.type))]}
          value={type}
          onChange={(e) => setType(e.target.value)}
        />
      </Card>
      <Card className="table-wrap">
        {!filtered.length ? (
          <Empty title="No matching activity" />
        ) : (
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Action</th>
                <th>Type</th>
                <th>Entity ID</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((l) => (
                <tr key={l.id}>
                  <td>{date(l.at)}</td>
                  <td>
                    <strong>{l.title}</strong>
                    <small>{l.detail}</small>
                  </td>
                  <td>
                    <Pill>{l.type}</Pill>
                  </td>
                  <td>
                    <code>{l.entity}</code>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
const backupTables = [
  "browserDestinations",
  "browserDrafts",
  "browserRuns",
  "browserTargets",
  "profiles",
  "connectedAccounts",
  "communities",
  "communityCollections",
  "campaigns",
  "campaignTargets",
  "jobs",
  "drafts",
  "templates",
  "mediaAssets",
  "brandKits",
  "calendarEvents",
  "designProjects",
  "notifications",
  "activityLogs",
  "opportunities",
  "settings",
] as const;
const blobString = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
async function backup(ws: string) {
  const data = await db.transaction(
    "r",
    [db.workspaces, ...backupTables.map((k) => db.table(k))],
    async () => {
      const workspace = await db.workspaces.get(ws);
      if (!workspace) throw Error("Workspace unavailable.");
      const records = await Promise.all(
        backupTables.map(
          async (key) =>
            [
              key,
              await db.table(key).where("ws").equals(ws).toArray(),
            ] as const,
        ),
      );
      return { workspace, records };
    },
  );
  const records = await Promise.all(
    data.records.map(async ([key, rows]) => [
      key,
      key === "mediaAssets"
        ? await Promise.all(
            rows.map(async (m) => ({ ...m, blob: await blobString(m.blob) })),
          )
        : rows,
    ]),
  );
  download(
    "grouppilot-workspace.json",
    JSON.stringify(
      {
        version: 1,
        workspace: data.workspace,
        tables: Object.fromEntries(records),
      },
      null,
      2,
    ),
  );
}
async function restore(file: File) {
  const data = JSON.parse(await file.text());
  if (
    data?.version !== 1 ||
    typeof data.workspace?.id !== "string" ||
    typeof data.workspace?.name !== "string" ||
    !data.tables
  )
    throw Error("Choose a GroupPilot workspace backup.");
  const source = data.workspace.id,
    ws = id(),
    map = new Map<string, string>([[source, ws]]);
  for (const key of backupTables) {
    if (key.startsWith("browser") && data.tables[key] === undefined)
      data.tables[key] = [];
    const rows = data.tables[key];
    if (
      !Array.isArray(rows) ||
      rows.some(
        (row) => !row || typeof row.id !== "string" || row.ws !== source,
      )
    )
      throw Error("Invalid backup table " + key);
    for (const row of rows) if (!map.has(row.id)) map.set(row.id, id());
  }
  if (data.tables.profiles.length !== 1 || data.tables.settings.length !== 1)
    throw Error("Workspace profile or settings are missing.");
  const refs = [
    "campaign",
    "run",
    "target",
    "community",
    "brand",
    "image",
    "logo",
    "entity",
  ];
  const records = await Promise.all(
    backupTables.map(async (key) => {
      const rows = await Promise.all(
        data.tables[key].map(async (raw: Record<string, unknown>) => {
          const row = { ...raw, id: map.get(String(raw.id))!, ws };
          const indexed: Record<string, unknown> = row;
          for (const ref of refs)
            if (typeof raw[ref] === "string") indexed[ref] = map.get(raw[ref]);
          for (const ref of ["communityIds", "selected", "images", "sources"])
            if (Array.isArray(raw[ref]))
              indexed[ref] = raw[ref]
                .map((key) => map.get(String(key)))
                .filter(Boolean);
          if (
            typeof raw.link === "string" &&
            raw.link.startsWith("automation?campaign=")
          )
            indexed.link =
              "automation?campaign=" + (map.get(raw.link.split("=")[1]) ?? "");
          if (key === "communities" && typeof raw.source === "string")
            row.id = ws + "-" + raw.source;
          if (
            key === "connectedAccounts" &&
            !["Connected", "Disconnected"].includes(String(raw.status))
          )
            indexed.status = "Disconnected";
          if (key === "campaigns" && raw.status === "Running")
            indexed.status = "Paused";
          if (key === "browserDrafts") {
            if (
              typeof raw.name !== "string" ||
              typeof raw.text !== "string" ||
              typeof raw.tags !== "string" ||
              typeof raw.schedule !== "string" ||
              !Array.isArray(raw.images)
            )
              throw Error("Invalid browser draft.");
            row.id = ws;
          }
          if (key === "browserRuns") {
            if (
              typeof raw.name !== "string" ||
              typeof raw.text !== "string" ||
              typeof raw.created !== "number" ||
              ![
                "scheduled",
                "running",
                "paused",
                "stopped",
                "complete",
              ].includes(String(raw.status))
            )
              throw Error("Invalid browser campaign.");
            if (raw.status === "running" || raw.status === "scheduled")
              indexed.status = "paused";
          }
          if (key === "browserDestinations" || key === "browserTargets") {
            const safe = normalizeSavedDestination(raw, location.origin);
            Object.assign(indexed, {
              ...safe,
              name: typeof raw.name === "string" ? raw.name : safe.name,
            });
            if (key === "browserDestinations") {
              row.id = ws + "|" + safe.url;
              indexed.selected = raw.selected === true;
            } else {
              if (
                typeof indexed.run !== "string" ||
                !browserStates.includes(raw.state as BrowserState) ||
                !Array.isArray(raw.history) ||
                raw.history.some(
                  (entry) =>
                    !entry ||
                    typeof entry.at !== "number" ||
                    typeof entry.detail !== "string" ||
                    !browserStates.includes(entry.state),
                )
              )
                throw Error("Invalid browser execution history.");
              if (safe.kind === "sandbox") {
                indexed.archivedReceipt = Boolean(raw.receipt);
                if (!browserDone(raw.state as BrowserState)) {
                  indexed.state = "CANCELLED";
                  indexed.history = [
                    ...raw.history,
                    {
                      at: now(),
                      state: "CANCELLED",
                      detail:
                        "Interrupted test target archived during import. Create a new campaign to run it again.",
                    },
                  ];
                }
              } else if (raw.state === "PUBLISHED") {
                indexed.state = "UNSUPPORTED";
                indexed.receipt = undefined;
              }
            }
          }
          if (key === "mediaAssets") {
            if (
              typeof raw.blob !== "string" ||
              !/^data:image\/[\w.+-]+;base64,/i.test(raw.blob)
            )
              throw Error("Invalid media in backup.");
            const [header, payload] = raw.blob.split(",");
            indexed.blob = new Blob(
              [Uint8Array.from(atob(payload), (char) => char.charCodeAt(0))],
              { type: header.slice(5, -7) },
            );
          }
          return row;
        }),
      );
      return [key, rows] as const;
    }),
  );
  const groupMap = new Map(
    data.tables.communities
      .filter((r: Record<string, unknown>) => typeof r.source === "string")
      .map((r: Record<string, unknown>) => [
        map.get(String(r.id)),
        ws + "-" + r.source,
      ]),
  );
  for (const [, rows] of records)
    for (const row of rows) {
      const index: Record<string, unknown> = row;
      if (groupMap.has(index.community))
        index.community = groupMap.get(index.community);
      for (const k of ["communityIds", "selected"])
        if (Array.isArray(index[k]))
          index[k] = index[k].map((g: unknown) => groupMap.get(g) ?? g);
    }
  const browserRuns = records.find(([key]) => key === "browserRuns")?.[1] ?? [];
  const browserTargets =
    records.find(([key]) => key === "browserTargets")?.[1] ?? [];
  for (const run of browserRuns) {
    const current = run as Record<string, unknown>;
    const targets = browserTargets
      .map((target) => target as Record<string, unknown>)
      .filter((target) => target.run === run.id);
    if (
      current.status === "paused" &&
      targets.every((target) => browserDone(target.state as BrowserState))
    ) {
      current.status = targets.every((target) => target.state === "CANCELLED")
        ? "stopped"
        : "complete";
    }
  }
  await db.transaction(
    "rw",
    [db.workspaces, ...backupTables.map((key) => db.table(key))],
    async () => {
      await db.workspaces.add({
        id: ws,
        name: data.workspace.name + " (imported)",
        sample: Boolean(data.workspace.sample),
      });
      for (const [key, rows] of records) await db.table(key).bulkAdd(rows);
      await record(
        ws,
        "Workspace imported",
        data.workspace.name,
        ws,
        "workspace",
      );
    },
  );
  return ws;
}
export function Settings() {
  const { ws, setWs } = useApp(),
    navigate = useNavigate();
  const settings =
    useLiveQuery(() => db.settings.get(ws), [ws]) ?? defaults(ws);
  const profile =
    useLiveQuery(() => db.profiles.get(ws), [ws]) ?? blankProfile(ws);
  const workspace = useLiveQuery(() => db.workspaces.get(ws), [ws]);
  const [confirm, setConfirm] = useState(""),
    [busy, setBusy] = useState(false);
  const run = (fn: () => Promise<unknown>, message: string) =>
    void action(async () => {
      setBusy(true);
      try {
        await fn();
      } finally {
        setBusy(false);
      }
    }, message);
  const use = (key: string) => {
    setWs(key);
    navigate("/app/overview");
  };
  const saveCategory = (category: string) =>
    void action(async () => {
      await db.profiles.update(ws, { category });
      await record(ws, "Business category changed", category, ws, "workspace");
    }, "Category updated");
  const sample = async (key: string) => {
    const connected = await db.connectedAccounts.get(key);
    if (connected?.status !== "Connected") await syncAccount(key, true);
    const groups = await db.communities
      .where("ws")
      .equals(key)
      .filter((g) => g.allowed && g.enabled)
      .toArray();
    if (!groups.length) throw Error("Sample history requires eligible groups.");
    const n = now();
    const names = [
      "Local business introduction",
      "Community launch update",
      "Weekend promotion",
    ];
    const batch = await Promise.all(
      names.map((name, i) =>
        launch({
          ...blankDraft(key, industries[0], scenarios[i]),
          name,
          text: name + " · Try our latest offer and share your feedback.",
          duplicate: false,
          selected: groups.slice(i * 3, i * 3 + 3).map((g) => g.id),
        }),
      ),
    );
    await Promise.all(
      batch.map((key, i) =>
        db.campaigns.update(key, { created: n - (3 - i) * 86400000 }),
      ),
    );
    await tick();
  };
  const reset = async () => {
    await db.transaction("rw", db.tables, async () => {
      for (const table of db.tables) await table.clear();
    });
    setWs("");
    navigate("/onboarding");
  };
  return (
    <>
      <Title
        title="Demo settings"
        sub="Control the simulation, manage workspace data, and prepare for a presentation."
      />
      <div className="grid two">
        <Card className="form">
          <div className="row spread">
            <h2>Workspace preferences</h2>
            <Pill>
              {workspace?.sample ? "Sample workspace" : "Personal workspace"}
            </Pill>
          </div>
          <Field label="Business category">
            <Select
              items={industries}
              value={profile.category}
              onChange={(e) => saveCategory(e.target.value)}
            />
          </Field>
          <Field label="Default publishing scenario">
            <Select
              items={scenarios}
              value={settings.scenario}
              onChange={(e) =>
                void db.settings.update(ws, { scenario: e.target.value })
              }
            />
          </Field>
          <Field label={"Simulation step duration · " + settings.speed + " ms"}>
            <input
              type="range"
              min={250}
              max={2500}
              step={50}
              value={settings.speed}
              onChange={(e) =>
                void db.settings.update(ws, { speed: Number(e.target.value) })
              }
            />
          </Field>
          <label className="check">
            <input
              type="checkbox"
              checked={settings.tour}
              onChange={(e) =>
                void db.settings.update(ws, { tour: e.target.checked })
              }
            />{" "}
            Show guided demo tour
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={settings.overdue}
              onChange={(e) =>
                void db.settings.update(ws, { overdue: e.target.checked })
              }
            />{" "}
            Automatically start overdue campaigns on reopening
          </label>
        </Card>
        <Card>
          <h2>Demo data</h2>
          <p>
            Load a separate sample workspace or add simulated campaign history
            to this workspace.
          </p>
          <div className="actions">
            <Button
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const key = await createWorkspace(blankProfile(""), true);
                  await sample(key);
                  use(key);
                }, "Sample workspace loaded")
              }
            >
              Load sample workspace
            </Button>
            <Button
              className="secondary"
              disabled={busy}
              onClick={() => run(() => sample(ws), "Sample campaigns queued")}
            >
              Generate sample history
            </Button>
            <LinkButton to="/onboarding" secondary>
              Create clean workspace
            </LinkButton>
          </div>
          <h2>Workspace backup</h2>
          <p>Export records and uploaded images to a portable file.</p>
          <div className="actions">
            <Button
              className="secondary"
              disabled={busy}
              onClick={() => run(() => backup(ws), "Workspace exported")}
            >
              Export workspace
            </Button>
            <label className="button secondary file-button">
              Import workspace
              <input
                type="file"
                accept=".json,application/json"
                aria-label="Import workspace"
                disabled={busy}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file)
                    run(
                      async () => use(await restore(file)),
                      "Workspace imported",
                    );
                  event.currentTarget.value = "";
                }}
              />
            </label>
          </div>
        </Card>
      </div>
      <Card>
        <h2>Reset and cleanup</h2>
        <p>
          A full reset removes workspaces, uploads, campaigns, and local
          activity from this browser.
        </p>
        <div className="actions">
          <Button className="secondary" onClick={() => setConfirm("activity")}>
            Clear demo activity
          </Button>
          <Button className="danger" onClick={() => setConfirm("reset")}>
            Reset entire demo
          </Button>
        </div>
      </Card>
      {confirm && (
        <Confirm
          title={
            confirm === "reset" ? "Reset entire demo?" : "Clear demo activity?"
          }
          close={() => setConfirm("")}
          run={
            confirm === "reset"
              ? reset
              : () =>
                  db.transaction(
                    "rw",
                    [db.activityLogs, db.notifications],
                    async () => {
                      await db.activityLogs.where("ws").equals(ws).delete();
                      await db.notifications.where("ws").equals(ws).delete();
                    },
                  )
          }
        >
          {confirm === "reset"
            ? "All local workspaces and their data will be removed."
            : "Remove notifications and workspace events from Activity Logs."}
        </Confirm>
      )}
    </>
  );
}
