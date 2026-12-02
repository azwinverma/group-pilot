import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Activity,
  CalendarDays,
  CheckCircle2,
  Clock,
  Facebook,
  Grid2X2,
  List,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Star,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  db,
  counts,
  id,
  now,
  record,
  syncAccount,
  topics,
  type Community,
} from "./data";
import {
  action,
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
  useApp,
  useRows,
} from "./ui";

export function Dashboard() {
  const ws = useApp((s) => s.ws);
  const profile = useLiveQuery(() => db.profiles.get(ws), [ws]);
  const setting = useLiveQuery(() => db.settings.get(ws), [ws]);
  const account = useLiveQuery(() => db.connectedAccounts.get(ws), [ws]);
  const groups = useRows(db.communities),
    campaigns = useRows(db.campaigns),
    targets = useRows(db.campaignTargets),
    drafts = useRows(db.drafts),
    logs = useRows(db.activityLogs),
    events = useRows(db.calendarEvents);
  const library = useRows(db.browserDestinations);
  const browserRuns = useRows(db.browserRuns);
  const browserTargets = useRows(db.browserTargets);
  const totals = counts(targets);
  const active = campaigns.filter((c) =>
    ["Running", "Paused"].includes(c.status),
  ).length;
  const completed = campaigns.filter((c) => c.status === "Completed").length;
  const scheduled = campaigns.filter((c) => c.status === "Scheduled");
  const metrics = [
    [
      "Communities",
      groups.length,
      Users,
      groups.filter((g) => g.source).length + " synchronized",
    ],
    [
      "Campaigns",
      campaigns.length,
      Send,
      active + " active · " + completed + " completed",
    ],
    [
      "Simulated posts",
      totals.published,
      CheckCircle2,
      totals.approval + " pending approval",
    ],
    [
      "Time saved (est.)",
      totals.published * 3 + " min",
      Clock,
      "3 minutes per simulated post",
    ],
  ];
  const current = new Date();
  const weekly = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(current);
    day.setDate(day.getDate() - 6 + i);
    const values = campaigns.filter(
      (c) => new Date(c.created).toDateString() === day.toDateString(),
    );
    return {
      name: day.toLocaleDateString(undefined, { weekday: "short" }),
      campaigns: values.length,
    };
  });
  return (
    <>
      <div className="welcome">
        <div className="welcome-pattern" />
        <span className="kicker">WORKSPACE OVERVIEW</span>
        <h1>Good to see you, {profile?.name ?? "there"}.</h1>
        <p>
          Here’s what’s happening across {profile?.business ?? "your workspace"}
          .
        </p>
        <div className="actions">
          <LinkButton
            to={account?.status === "Connected" ? "/app/new" : "/app/accounts"}
          >
            {account?.status === "Connected" ? (
              <Plus size={17} />
            ) : (
              <Facebook size={17} />
            )}{" "}
            {account?.status === "Connected"
              ? "Create a campaign"
              : "Connect demo account"}
          </LinkButton>
          <LinkButton to="/app/communities" secondary>
            Browse communities
          </LinkButton>
        </div>
      </div>
      {setting?.tour && (
        <div className="tour row spread">
          <div>
            <strong>Demo walkthrough</strong>
            <span>
              Connect Facebook, sync communities, then start a campaign.
            </span>
          </div>
          <Button
            className="secondary"
            onClick={() => void db.settings.update(ws, { tour: false })}
          >
            Dismiss
          </Button>
        </div>
      )}
      <div className="grid four metrics">
        {metrics.map(([title, value, Icon, detail]) => {
          const Glyph = Icon as typeof Users;
          return (
            <Card key={String(title)}>
              <div className="row spread">
                <span>{String(title)}</span>
                <span className="metric-icon">
                  <Glyph size={18} />
                </span>
              </div>
              <strong className="big-number">{String(value)}</strong>
              <small>{String(detail)}</small>
            </Card>
          );
        })}
      </div>
      <Card>
        <div className="row spread wrap">
          <div>
            <h2>Browser campaigns</h2>
            <p>Live Facebook handoffs and controlled sandbox results</p>
          </div>
          <LinkButton to="/app/browser-automation" secondary>
            Open Browser Automation
          </LinkButton>
        </div>
        <div className="grid four metrics">
          <div>
            <strong className="big-number">
              {library.filter((item) => item.kind === "facebook").length}
            </strong>
            <small>Facebook groups</small>
          </div>
          <div>
            <strong className="big-number">
              {
                browserRuns.filter((run) =>
                  ["running", "paused", "scheduled"].includes(run.status),
                ).length
              }
            </strong>
            <small>Active or scheduled</small>
          </div>
          <div>
            <strong className="big-number">
              {
                browserTargets.filter(
                  (target) => target.kind === "facebook" && target.userReported,
                ).length
              }
            </strong>
            <small>User-reported Facebook posts</small>
          </div>
          <div>
            <strong className="big-number">
              {
                browserTargets.filter(
                  (target) =>
                    target.kind === "sandbox" && target.state === "PUBLISHED",
                ).length
              }
            </strong>
            <small>Published in sandbox</small>
          </div>
        </div>
      </Card>
      <div className="grid dashboard-charts">
        <Card>
          <div className="row spread">
            <div>
              <h2>Campaign activity</h2>
              <p>Campaigns created over the past seven days</p>
            </div>
            <Pill>Last 7 days</Pill>
          </div>
          <div className="chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={weekly}>
                <defs>
                  <linearGradient
                    id="activity-fill"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="0%" stopColor="#6366f1" stopOpacity=".38" />
                    <stop offset="100%" stopColor="#6366f1" stopOpacity=".03" />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  vertical={false}
                  stroke="var(--border)"
                  strokeDasharray="4 4"
                />
                <XAxis dataKey="name" tickLine={false} axisLine={false} />
                <YAxis
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                  width={26}
                />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="campaigns"
                  stroke="#6366f1"
                  strokeWidth={3}
                  fill="url(#activity-fill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <h2>Campaign status</h2>
          <p>Current status across this workspace</p>
          <div className="chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={[
                  "Running",
                  "Paused",
                  "Scheduled",
                  "Completed",
                  "Cancelled",
                ].map((name) => ({
                  name,
                  total: campaigns.filter((c) => c.status === name).length,
                }))}
              >
                <XAxis
                  dataKey="name"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 10 }}
                />
                <YAxis allowDecimals={false} width={22} />
                <Tooltip />
                <Bar dataKey="total" fill="#7c3aed" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
      <div className="grid dashboard-charts">
        <Card>
          <div className="row spread">
            <h2>Recent campaigns</h2>
            <Link to="/app/campaigns">View all</Link>
          </div>
          {campaigns.length ? (
            campaigns
              .sort((a, b) => b.created - a.created)
              .slice(0, 5)
              .map((c) => (
                <div className="list-row" key={c.id}>
                  <Link to={"/app/automation?campaign=" + c.id}>
                    <strong>{c.name}</strong>
                    <small>{date(c.created)}</small>
                  </Link>
                  <Pill>{c.status}</Pill>
                </div>
              ))
          ) : (
            <Empty title="Your campaigns will appear here">
              <LinkButton to="/app/new" secondary>
                Create a campaign
              </LinkButton>
            </Empty>
          )}
        </Card>
        <Card>
          <div className="row spread">
            <h2>Live activity</h2>
            <Activity size={19} />
          </div>
          {logs
            .sort((a, b) => b.at - a.at)
            .slice(0, 5)
            .map((l) => (
              <div className="list-row" key={l.id}>
                <div>
                  <strong>{l.title}</strong>
                  <small>{l.detail}</small>
                </div>
                <small>
                  {new Date(l.at).toLocaleTimeString(undefined, {
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </small>
              </div>
            ))}
        </Card>
      </div>
      <div className="grid three">
        <Card>
          <Sparkles size={20} />
          <h2>Today’s opportunity</h2>
          <p>
            {drafts.length
              ? "Finish one of your " + drafts.length + " saved drafts."
              : "Plan a campaign that supports " +
                (profile?.goals.toLowerCase() ?? "your goals") +
                "."}
          </p>
          <Link to="/app/today">See recommendations</Link>
        </Card>
        <Card>
          <CalendarDays size={20} />
          <h2>Coming up</h2>
          <p>
            {scheduled.length} scheduled ·{" "}
            {events.filter((e) => e.date >= now()).length} planning events
          </p>
          <Link to="/app/calendar">Open calendar</Link>
        </Card>
        <Card>
          <Activity size={20} />
          <h2>Campaign issues</h2>
          <p>
            {totals.failed} failed · {totals.skipped} skipped · {drafts.length}{" "}
            drafts
          </p>
          <Link to="/app/automation">Open Automation Center</Link>
        </Card>
      </div>
    </>
  );
}
export function Accounts() {
  const ws = useApp((s) => s.ws);
  const account = useLiveQuery(() => db.connectedAccounts.get(ws), [ws]);
  const groups = useRows(db.communities);
  const status = account?.status ?? "Disconnected",
    connected = status === "Connected",
    busy = !["Connected", "Disconnected"].includes(status);
  const [diag, setDiag] = useState(false);
  useEffect(() => {
    if (!busy) return;
    const recover = setTimeout(
      () =>
        void db.connectedAccounts.update(ws, {
          status: account?.syncedAt ? "Connected" : "Disconnected",
        }),
      Math.max(0, 8000 - (now() - (account?.phaseAt ?? 0))),
    );
    return () => clearTimeout(recover);
  }, [busy, ws, account?.syncedAt, account?.phaseAt]);
  return (
    <>
      <Title
        title="Connected accounts"
        sub="Manage the simulated publishing provider for this workspace."
      />
      <Card>
        <h2>Browser companion and Facebook Groups</h2>
        <p>
          Check Chrome connectivity and prepare posts for real group URLs
          through manual handoff. GroupPilot cannot verify a Facebook session
          from a group URL.
        </p>
        <LinkButton to="/app/browser-automation">
          Open connection center
        </LinkButton>
      </Card>
      <Card className="account-card">
        <div className="row spread">
          <span className="social-icon">
            <Facebook size={26} />
          </span>
          <Pill>{status}</Pill>
        </div>
        <h2>Facebook</h2>
        <p>
          Connect a demo profile, synchronize fictional communities, and
          simulate the publishing lifecycle.
        </p>
        <div className="row wrap">
          <Pill>Demo account</Pill>
          <Pill>Simulated integration</Pill>
        </div>
        {(connected || account?.syncedAt) && (
          <div className="account-stat">
            <span className="avatar">GP</span>
            <div>
              <strong>GroupPilot Demo Profile</strong>
              <small>
                {groups.filter((g) => g.source).length} synchronized ·{" "}
                {account?.syncedAt ? date(account.syncedAt) : "Awaiting sync"}
              </small>
            </div>
          </div>
        )}
        {busy && (
          <div className="progress">
            <i className="indeterminate" />
          </div>
        )}
        <div className="actions">
          {connected ? (
            <>
              <Button
                onClick={() =>
                  void action(() => syncAccount(ws), "Communities synchronized")
                }
              >
                <RefreshCw size={16} /> Synchronize groups
              </Button>
              <Button
                className="secondary"
                onClick={() =>
                  void action(async () => {
                    await db.connectedAccounts.update(ws, {
                      status: "Disconnected",
                    });
                    await record(
                      ws,
                      "Demo account disconnected",
                      "Simulated provider",
                      ws,
                      "integration",
                    );
                  })
                }
              >
                Disconnect
              </Button>
            </>
          ) : (
            <Button
              disabled={busy}
              onClick={() =>
                void action(
                  () => syncAccount(ws, true),
                  "Demo account connected",
                )
              }
            >
              <Facebook size={16} />{" "}
              {busy
                ? status
                : account?.syncedAt
                  ? "Reconnect demo account"
                  : "Connect demo Facebook account"}
            </Button>
          )}
          <Button className="secondary" onClick={() => setDiag(true)}>
            Diagnostics
          </Button>
        </div>
      </Card>
      <Card>
        <h2>Future integrations</h2>
        <p>Instagram, LinkedIn, and TikTok</p>
        <Pill>Planned</Pill>
      </Card>
      {diag && (
        <Modal title="Integration diagnostics" close={() => setDiag(false)}>
          <p>
            Provider is local. Connection is {status.toLowerCase()}. Group
            membership and activity figures are synthetic.
          </p>
          <p>
            {groups.filter((g) => g.enabled && g.allowed).length} eligible
            communities · {groups.filter((g) => g.enabled && g.approval).length}{" "}
            require approval
          </p>
        </Modal>
      )}
    </>
  );
}
const blankGroup = (ws: string): Community => ({
  id: id(),
  ws,
  name: "",
  category: topics[0],
  description: "",
  location: "Kathmandu",
  language: "English",
  members: 0,
  activity: "Moderate",
  privacy: "Public",
  allowed: true,
  approval: false,
  rules: "",
  tags: "",
  color: "#4f46e5",
  syncedAt: now(),
  favorite: false,
  enabled: true,
  notes: "",
});
function parseCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [],
    value = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (quoted && text[i + 1] === '"') {
        value += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && ch === ",") {
      row.push(value);
      value = "";
    } else if (!quoted && ch === "\n") {
      rows.push([...row, value.replace(/\r$/, "")]);
      row = [];
      value = "";
    } else value += ch;
  }
  if (row.length || value) rows.push([...row, value.replace(/\r$/, "")]);
  const headers = rows.shift() ?? [];
  return rows.map((values) =>
    Object.fromEntries(headers.map((key, i) => [key, values[i]])),
  );
}
export function Communities() {
  const ws = useApp((s) => s.ws),
    all = useRows(db.communities),
    collections = useRows(db.communityCollections),
    history = useRows(db.campaignTargets),
    campaigns = useRows(db.campaigns);
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(""),
    [category, setCategory] = useState("All categories"),
    [location, setLocation] = useState("All locations"),
    [language, setLanguage] = useState("All languages"),
    [sort, setSort] = useState("Name"),
    [table, setTable] = useState(false),
    [favorite, setFavorite] = useState(false),
    [collection, setCollection] = useState(""),
    [selected, setSelected] = useState<string[]>([]),
    [edit, setEdit] = useState<Community>(),
    [remove, setRemove] = useState<Community>(),
    [collectionName, setCollectionName] = useState<string>();
  const selectedCollection = collections.find((c) => c.id === collection);
  const results = all
    .filter(
      (g) =>
        (!favorite || g.favorite) &&
        (!selectedCollection ||
          selectedCollection.communityIds.includes(g.id)) &&
        (category === "All categories" || g.category === category) &&
        (location === "All locations" || g.location === location) &&
        (language === "All languages" || g.language === language) &&
        (g.name + " " + g.tags + " " + g.description)
          .toLowerCase()
          .includes(q.toLowerCase()),
    )
    .sort((a, b) =>
      sort === "Most members"
        ? b.members - a.members
        : a.name.localeCompare(b.name),
    );
  const toggle = (key: string) =>
    setSelected((previous) =>
      previous.includes(key)
        ? previous.filter((i) => i !== key)
        : [...previous, key],
    );
  const close = () => {
    setEdit(undefined);
    setParams({});
  };
  useEffect(() => {
    const group = all.find((g) => g.id === params.get("group"));
    if (group) setEdit(group);
  }, [params, all]);
  const load = (file: File) =>
    void action(async () => {
      const content = await file.text();
      const parsed: unknown = file.name.toLowerCase().endsWith(".csv")
        ? parseCsv(content)
        : JSON.parse(content);
      if (
        !Array.isArray(parsed) ||
        !parsed.length ||
        parsed.some((g) => !g || typeof g.name !== "string" || !g.name.trim())
      )
        throw Error("Import a CSV or JSON array with community names.");
      const imported = parsed.map((raw) => {
        const base = blankGroup(ws);
        const text = (key: keyof Community) =>
          typeof raw[key] === "string" ? raw[key] : base[key];
        return {
          ...base,
          name: raw.name.trim(),
          category: topics.includes(raw.category)
            ? raw.category
            : base.category,
          description: text("description"),
          location: text("location"),
          language: text("language"),
          activity: text("activity"),
          privacy: text("privacy"),
          rules: text("rules"),
          tags: text("tags"),
          notes: text("notes"),
          members: Math.max(0, Number(raw.members) || 0),
          allowed: raw.allowed !== false && raw.allowed !== "false",
          approval: raw.approval === true || raw.approval === "true",
          enabled: raw.enabled !== false && raw.enabled !== "false",
          favorite: raw.favorite === true || raw.favorite === "true",
        } as Community;
      });
      await db.communities.bulkAdd(imported);
      await record(
        ws,
        "Communities imported",
        imported.length + " community records",
        ws,
        "community",
      );
    }, "Community import complete");
  const save = () =>
    void action(async () => {
      if (!edit?.name.trim()) throw Error("Enter a community name.");
      await db.communities.put(edit);
      await record(ws, "Community saved", edit.name, edit.id, "community");
      close();
    }, "Community saved");
  return (
    <>
      <Title
        title="Communities"
        sub="Manage audience lists and promotion rules. Membership and activity figures are synthetic."
        actions={
          <>
            <label className="button secondary file-button">
              Import
              <input
                type="file"
                accept=".json,.csv"
                aria-label="Import communities"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) load(file);
                  e.currentTarget.value = "";
                }}
              />
            </label>
            <Button
              className="secondary"
              onClick={() =>
                download("communities.csv", csv(results), "text/csv")
              }
            >
              CSV
            </Button>
            <Button
              className="secondary"
              onClick={() =>
                download("communities.json", JSON.stringify(results, null, 2))
              }
            >
              JSON
            </Button>
            <Button onClick={() => setEdit(blankGroup(ws))}>
              <Plus size={16} /> Add community
            </Button>
          </>
        }
      />
      <Card className="filters">
        <input
          placeholder="Search communities or tags"
          aria-label="Search communities"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <Select
          aria-label="Category"
          items={["All categories", ...topics]}
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        />
        <Select
          aria-label="Location"
          items={["All locations", ...new Set(all.map((g) => g.location))]}
          value={location}
          onChange={(e) => setLocation(e.target.value)}
        />
        <Select
          aria-label="Language"
          items={["All languages", ...new Set(all.map((g) => g.language))]}
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
        />
        <Select
          aria-label="Sort"
          items={["Name", "Most members"]}
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        />
        <button
          className={"icon " + (favorite ? "selected" : "")}
          aria-label="Toggle favorites filter"
          aria-pressed={favorite}
          onClick={() => setFavorite((v) => !v)}
        >
          <Star size={18} />
        </button>
        <button
          className="icon"
          aria-label={table ? "Grid view" : "Table view"}
          onClick={() => setTable((v) => !v)}
        >
          {table ? <Grid2X2 size={18} /> : <List size={18} />}
        </button>
      </Card>
      <div className="toolbar">
        <label className="check">
          <input
            type="checkbox"
            checked={
              results.length > 0 &&
              results.every((g) => selected.includes(g.id))
            }
            onChange={(e) =>
              setSelected(
                e.target.checked
                  ? [...new Set([...selected, ...results.map((g) => g.id)])]
                  : selected.filter((i) => !results.some((g) => g.id === i)),
              )
            }
          />{" "}
          {results.length} communities
        </label>
        <select
          aria-label="Community collection"
          value={collection}
          onChange={(e) => setCollection(e.target.value)}
        >
          <option value="">All collections</option>
          {collections.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <Button
          className="secondary"
          disabled={!selected.length && !selectedCollection}
          onClick={() => setCollectionName(selectedCollection?.name ?? "")}
        >
          {selectedCollection
            ? "Edit collection"
            : "Save selected as collection " +
              (selected.length ? "(" + selected.length + ")" : "")}
        </Button>
      </div>
      {!results.length ? (
        <Card>
          <Empty title="No communities found">
            <LinkButton to="/app/accounts" secondary>
              Manage demo connection
            </LinkButton>
          </Empty>
        </Card>
      ) : table ? (
        <Card className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Select</th>
                <th>Community</th>
                <th>Category</th>
                <th>Members (sample)</th>
                <th>Promotion</th>
                <th>Favorite</th>
              </tr>
            </thead>
            <tbody>
              {results.map((g) => (
                <tr key={g.id}>
                  <td>
                    <input
                      aria-label={"Select " + g.name}
                      type="checkbox"
                      checked={selected.includes(g.id)}
                      onChange={() => toggle(g.id)}
                    />
                  </td>
                  <td>
                    <button className="plain" onClick={() => setEdit(g)}>
                      {g.name}
                    </button>
                  </td>
                  <td>{g.category}</td>
                  <td>{g.members.toLocaleString()}</td>
                  <td>
                    <Pill>
                      {g.enabled && g.allowed ? "Eligible" : "Restricted"}
                    </Pill>
                  </td>
                  <td>
                    <button
                      className="icon"
                      aria-label={"Favorite " + g.name}
                      onClick={() =>
                        void db.communities.update(g.id, {
                          favorite: !g.favorite,
                        })
                      }
                    >
                      <Star
                        size={17}
                        fill={g.favorite ? "currentColor" : "none"}
                      />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : (
        <div className="grid three">
          {results.map((g) => (
            <Card key={g.id}>
              <div className="row spread">
                <span className="group-icon" style={{ background: g.color }}>
                  <Users size={18} />
                </span>
                <div className="row">
                  <button
                    className="icon"
                    aria-label={"Favorite " + g.name}
                    onClick={() =>
                      void db.communities.update(g.id, {
                        favorite: !g.favorite,
                      })
                    }
                  >
                    <Star
                      size={17}
                      fill={g.favorite ? "currentColor" : "none"}
                    />
                  </button>
                  <input
                    type="checkbox"
                    aria-label={"Select " + g.name}
                    checked={selected.includes(g.id)}
                    onChange={() => toggle(g.id)}
                  />
                </div>
              </div>
              <button className="plain group-title" onClick={() => setEdit(g)}>
                {g.name}
              </button>
              <p>
                {g.location} · {g.language} · {g.privacy}
              </p>
              <div className="row spread">
                <small>{g.members.toLocaleString()} sample members</small>
                <Pill>
                  {g.enabled && g.allowed ? "Eligible" : "Restricted"}
                </Pill>
              </div>
            </Card>
          ))}
        </div>
      )}
      {edit && (
        <Modal title={edit.name || "Add community"} close={close}>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <div className="grid two">
              {(
                ["name", "location", "language", "tags", "description"] as const
              ).map((k) => (
                <Field key={k} label={k[0].toUpperCase() + k.slice(1)}>
                  <input
                    required={k === "name"}
                    value={edit[k]}
                    onChange={(e) => setEdit({ ...edit, [k]: e.target.value })}
                  />
                </Field>
              ))}
              <Field label="Category">
                <Select
                  items={topics}
                  value={edit.category}
                  onChange={(e) =>
                    setEdit({ ...edit, category: e.target.value })
                  }
                />
              </Field>
              <Field label="Synthetic members">
                <input
                  type="number"
                  min={0}
                  value={edit.members}
                  onChange={(e) =>
                    setEdit({ ...edit, members: Number(e.target.value) })
                  }
                />
              </Field>
              <Field label="Privacy">
                <Select
                  items={["Public", "Private"]}
                  value={edit.privacy}
                  onChange={(e) =>
                    setEdit({ ...edit, privacy: e.target.value })
                  }
                />
              </Field>
              <Field label="Synthetic activity">
                <Select
                  items={["High", "Moderate", "Low"]}
                  value={edit.activity}
                  onChange={(e) =>
                    setEdit({ ...edit, activity: e.target.value })
                  }
                />
              </Field>
            </div>
            <Field label="Promotion rules">
              <textarea
                value={edit.rules}
                onChange={(e) => setEdit({ ...edit, rules: e.target.value })}
              />
            </Field>
            <Field label="Notes">
              <textarea
                value={edit.notes}
                onChange={(e) => setEdit({ ...edit, notes: e.target.value })}
              />
            </Field>
            <div className="row wrap">
              {(
                [
                  ["enabled", "Enabled"],
                  ["allowed", "Promotions allowed"],
                  ["approval", "Approval required"],
                ] as const
              ).map(([k, label]) => (
                <label className="check" key={k}>
                  <input
                    type="checkbox"
                    checked={edit[k]}
                    onChange={(e) =>
                      setEdit({ ...edit, [k]: e.target.checked })
                    }
                  />
                  {label}
                </label>
              ))}
            </div>
            <h3>Campaign history</h3>
            {history
              .filter((t) => t.community === edit.id)
              .map((t) => (
                <div className="list-row" key={t.id}>
                  <Link to={"/app/automation?campaign=" + t.campaign}>
                    {campaigns.find((c) => c.id === t.campaign)?.name ??
                      "Campaign"}
                  </Link>
                  <Pill>{t.status}</Pill>
                </div>
              ))}
            <div className="actions">
              <Button type="submit">Save community</Button>
              {all.some((g) => g.id === edit.id) && (
                <Button
                  type="button"
                  className="danger"
                  onClick={() => setRemove(edit)}
                >
                  Delete community
                </Button>
              )}
            </div>
          </form>
        </Modal>
      )}
      {remove && (
        <Confirm
          title="Delete community?"
          close={() => setRemove(undefined)}
          run={async () => {
            await db.transaction(
              "rw",
              [db.communities, db.communityCollections, db.activityLogs],
              async () => {
                await db.communities.delete(remove.id);
                await db.communityCollections
                  .where("ws")
                  .equals(ws)
                  .modify((c) => {
                    c.communityIds = c.communityIds.filter(
                      (key) => key !== remove.id,
                    );
                  });
                await record(
                  ws,
                  "Community deleted",
                  remove.name,
                  remove.id,
                  "community",
                );
              },
            );
            close();
          }}
        >
          Delete {remove.name} from this workspace?
        </Confirm>
      )}
      {collectionName !== undefined && (
        <Modal
          title={selectedCollection ? "Edit collection" : "Create collection"}
          close={() => setCollectionName(undefined)}
        >
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              void action(async () => {
                if (!collectionName.trim())
                  throw Error("Enter a collection name.");
                await db.communityCollections.put({
                  id: selectedCollection?.id ?? id(),
                  ws,
                  name: collectionName.trim(),
                  communityIds: selected.length
                    ? selected
                    : (selectedCollection?.communityIds ?? []),
                });
                setCollectionName(undefined);
              }, "Collection saved");
            }}
          >
            <Field label="Collection name">
              <input
                required
                value={collectionName}
                onChange={(e) => setCollectionName(e.target.value)}
              />
            </Field>
            <div className="actions">
              <Button>Save collection</Button>
              {selectedCollection && (
                <Button
                  type="button"
                  className="danger"
                  onClick={() =>
                    void action(async () => {
                      await db.communityCollections.delete(
                        selectedCollection.id,
                      );
                      setCollection("");
                      setCollectionName(undefined);
                    })
                  }
                >
                  Delete collection
                </Button>
              )}
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
