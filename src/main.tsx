import { SharePost } from "./browser-automation/share-screen";
import { ExtensionInstall } from "./extension-install";
import {
  captureCompanionTransfer,
  hasCompanionTransfer,
} from "./browser-automation/companion";
import {
  BrowserAutomation,
  BrowserAutomationBoundary,
} from "./browser-automation/screen";
import { startBrowserQueue } from "./browser-automation/queue";
import { lazy, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Routes,
  Route,
  NavLink,
  Navigate,
  Outlet,
  useNavigate,
} from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Toaster, toast } from "sonner";
import {
  Activity,
  BarChart3,
  Bell,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Command,
  Facebook,
  FolderOpen,
  LayoutDashboard,
  Menu,
  Moon,
  Palette,
  PanelLeftClose,
  Plus,
  Search,
  Send,
  Settings2,
  Sparkles,
  Sun,
  Users,
  FileText,
  Image,
  Lightbulb,
  WandSparkles,
  Workflow,
  Clock,
  Zap,
  Globe,
} from "lucide-react";
import { motion } from "motion/react";
import { db, blankProfile, createWorkspace, industries } from "./data";
import { startEngine } from "./engine";
import {
  action,
  Button,
  LinkButton,
  Card,
  Field,
  Logo,
  Modal,
  Pill,
  Select,
  Title,
  useApp,
  useRows,
  date,
  Empty,
  Upload,
  upload,
} from "./ui";
import "@fontsource-variable/inter";
import "@fontsource/noto-sans-devanagari/400.css";
import "./style.css";

const workspace = <K extends keyof typeof import("./workspace")>(key: K) =>
  lazy(() =>
    import("./workspace").then((module) => ({ default: module[key] })),
  );
const campaigns = <K extends "Campaigns" | "Wizard" | "Automation">(key: K) =>
  lazy(() =>
    import("./campaigns").then((module) => ({ default: module[key] })),
  );
const tools = <K extends keyof typeof import("./tools")>(key: K) =>
  lazy(() => import("./tools").then((module) => ({ default: module[key] })));
const Dashboard = workspace("Dashboard"),
  Accounts = workspace("Accounts"),
  Communities = workspace("Communities");
const Campaigns = campaigns("Campaigns"),
  Wizard = campaigns("Wizard"),
  Automation = campaigns("Automation");
const Analytics = tools("Analytics"),
  Calendar = tools("Calendar"),
  ContentStudio = tools("ContentStudio"),
  Intelligence = tools("Intelligence"),
  Templates = tools("Templates"),
  MediaLibrary = tools("MediaLibrary"),
  Brands = tools("Brands"),
  DesignStudio = tools("DesignStudio"),
  MarketingTools = tools("MarketingTools"),
  Opportunities = tools("Opportunities"),
  Settings = tools("Settings"),
  ActivityLogs = tools("ActivityLogs");
const nav = [
  [
    "Workspace",
    [
      ["overview", "Overview", LayoutDashboard],
      ["today", "Today", Sun],
      ["accounts", "Connected Accounts", Facebook],
      ["communities", "Communities", Users],
      ["campaigns", "Campaigns", Send],
      ["automation", "Automation Center", Workflow],
      ["browser-automation", "Browser Automation", Workflow],
      ["calendar", "Calendar", CalendarDays],
    ],
  ],
  [
    "Create",
    [
      ["content", "Content Studio", FileText],
      ["share-post", "Share Post", Send],
      ["ai", "Pilot AI", Sparkles],
      ["templates", "Templates", FolderOpen],
      ["media", "Media Library", Image],
      ["design", "Design Studio", Palette],
    ],
  ],
  [
    "Growth",
    [
      ["analytics", "Analytics", BarChart3],
      ["opportunities", "Opportunities", Lightbulb],
      ["tools", "Marketing Tools", WandSparkles],
    ],
  ],
  [
    "Management",
    [
      ["brands", "Brand Kits", Globe],
      ["settings", "Settings", Settings2],
      ["activity", "Activity Logs", Activity],
    ],
  ],
] as const;
const navItems = nav.flatMap(([, links]) => [...links]);
function Landing() {
  const ws = useApp((s) => s.ws);
  const start = ws ? "/app/overview" : "/onboarding";
  return (
    <div className="landing">
      <header className="landing-nav">
        <NavLink to="/" aria-label="GroupPilot home">
          <Logo />
        </NavLink>
        <nav>
          <a href="#workflow">How it works</a>
          <a href="#features">Features</a>
          <a href="#faq">FAQ</a>
        </nav>
        <div className="actions">
          <LinkButton to="/extension" secondary>
            Install Extension
          </LinkButton>
          <LinkButton to={start}>Try Live Demo</LinkButton>
        </div>
      </header>
      <main>
        <section className="hero">
          <div className="hero-pattern" />
          <div className="hero-copy">
            <span className="eyebrow">
              <span /> Interactive demo environment
            </span>
            <motion.h1
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
            >
              Create smarter.
              <br />
              Reach communities.
              <br />
              <em>Grow consistently.</em>
            </motion.h1>
            <p>
              Create a post, find the right communities, and follow every step
              of a simulated publishing campaign in one workspace.
            </p>
            <div className="actions">
              <LinkButton to={start}>
                <Zap size={17} /> Try Live Demo
              </LinkButton>
              <a className="button secondary" href="#workflow">
                Explore workflow
              </a>
            </div>
            <small>
              <CheckCircle2 size={15} /> No sign-up required. Your demo data
              stays in this browser.
            </small>
          </div>
          <div className="preview card">
            <div className="preview-top">
              <Logo />
              <Pill>Demo preview</Pill>
            </div>
            <div className="preview-inner">
              <span className="kicker">WORKSPACE OVERVIEW</span>
              <h2>Good to see you, Alex</h2>
              <p>Plan content and track your simulated campaigns.</p>
              <div className="grid three">
                {[
                  ["Communities", Users],
                  ["Campaigns", Send],
                  ["Automation", Workflow],
                ].map(([label, Icon]) => {
                  const Glyph = Icon as typeof Users;
                  return (
                    <div className="preview-tile" key={String(label)}>
                      <Glyph size={20} />
                      <strong>{String(label)}</strong>
                    </div>
                  );
                })}
              </div>
              <div className="preview-chart">
                <div className="row spread">
                  <strong>Campaign workflow</strong>
                  <Pill>Simulation</Pill>
                </div>
                {[
                  "Find eligible communities",
                  "Review content and rules",
                  "Track simulated outcomes",
                ].map((step, i) => (
                  <div className="preview-step" key={step}>
                    <span>
                      {i === 2 ? (
                        <Activity size={16} />
                      ) : (
                        <CheckCircle2 size={16} />
                      )}
                    </span>
                    {step}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
        <section id="features" className="marketing-section">
          <span className="kicker">THE WORKSPACE</span>
          <h2>From first draft to campaign report</h2>
          <div className="grid three">
            {[
              [
                Sparkles,
                "Create content",
                "Start with industry templates, brand kits, and local Pilot AI suggestions.",
              ],
              [
                Users,
                "Find the right communities",
                "Compare promotion rules, language, location, and relevance before you pick an audience.",
              ],
              [
                Workflow,
                "Follow every target",
                "Watch validation, submission, and approval outcomes update as the simulated queue runs.",
              ],
            ].map(([Icon, name, description]) => {
              const Glyph = Icon as typeof Users;
              return (
                <Card key={String(name)}>
                  <span className="feature-icon">
                    <Glyph size={22} />
                  </span>
                  <h3>{String(name)}</h3>
                  <p>{String(description)}</p>
                </Card>
              );
            })}
          </div>
        </section>
        <section id="workflow" className="marketing-section tinted">
          <h2>How it works</h2>
          <div className="grid three">
            {[
              "Connect the demo account and sync fictional communities",
              "Write a post and select eligible communities",
              "Start the simulation and export your campaign report",
            ].map((step) => (
              <Card key={step}>
                <CheckCircle2 size={22} />
                <h3>{step}</h3>
              </Card>
            ))}
          </div>
        </section>
        <section className="marketing-section">
          <h2>Built for community-led marketing</h2>
          <div className="grid three">
            {[
              "Local businesses and restaurants",
              "Recruiters and property teams",
              "Creators, agencies, and startups",
            ].map((item) => (
              <Card key={item}>
                <h3>{item}</h3>
              </Card>
            ))}
          </div>
        </section>
        <section id="faq" className="marketing-section tinted">
          <h2>Privacy and frequently asked questions</h2>
          {[
            [
              "Does GroupPilot publish to Facebook?",
              "This demo uses a local simulator. It never contacts Facebook or asks for credentials.",
            ],
            [
              "Where is my data stored?",
              "Your workspace and uploaded images are stored in this browser. You can export or reset the workspace in Settings.",
            ],
            [
              "Will jobs run when I close the browser?",
              "Processing takes place while the app is open. The queue resumes from saved progress when you reopen it.",
            ],
          ].map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </section>
      </main>
      <footer className="landing-nav">
        <Logo />
        <span>Interactive demo environment</span>
        <LinkButton to={start}>Try Live Demo</LinkButton>
      </footer>
    </div>
  );
}
function Onboarding() {
  const navigate = useNavigate(),
    setWs = useApp((s) => s.setWs);
  const base = blankProfile("");
  const form = useForm({ defaultValues: base });
  const [logo, setLogo] = useState<File>(),
    [busy, setBusy] = useState(false);
  const submit = (skip = false) =>
    void action(async () => {
      setBusy(true);
      try {
        const profile = skip ? base : form.getValues();
        const valid = z
          .object({
            name: z.string().trim().min(1),
            business: z.string().trim().min(1),
          })
          .safeParse(profile);
        if (!valid.success)
          throw Error("Enter your display name and business name.");
        const ws = await createWorkspace({ ...profile, ...valid.data }, skip);
        if (logo && !skip) {
          try {
            const asset = await upload(ws, logo, "Brand assets");
            await db.profiles.update(ws, { logo: asset });
            await db.brandKits.where("ws").equals(ws).modify({ logo: asset });
          } catch {
            toast.error(
              "Workspace created. Upload a supported logo in Brand Kits.",
            );
          }
        }
        setWs(ws);
        navigate(
          hasCompanionTransfer()
            ? "/app/browser-automation?mode=live"
            : "/app/overview",
        );
      } finally {
        setBusy(false);
      }
    });
  return (
    <div className="onboarding">
      <NavLink to="/">
        <Logo />
      </NavLink>
      <Card>
        <Pill>Interactive demo</Pill>
        <Title
          title="Set up your workspace"
          sub="Personalize your campaign templates and community recommendations."
        />
        <form className="form" onSubmit={form.handleSubmit(() => submit())}>
          <div className="grid two">
            <Field label="Display name">
              <input required {...form.register("name")} />
            </Field>
            <Field label="Business name">
              <input required {...form.register("business")} />
            </Field>
            <Field label="Business category">
              <Select items={industries} {...form.register("category")} />
            </Field>
            <Field label="Preferred language">
              <Select
                items={["English", "नेपाली"]}
                {...form.register("language")}
              />
            </Field>
            <Field label="Content tone">
              <Select
                items={["Friendly", "Professional", "Energetic", "Concise"]}
                {...form.register("tone")}
              />
            </Field>
            <Field label="Marketing goals">
              <input {...form.register("goals")} />
            </Field>
          </div>
          <Field label="Preferred community categories">
            <input {...form.register("preferences")} />
          </Field>
          <Upload
            label={logo?.name ?? "Upload an optional business logo"}
            onFile={setLogo}
          />
          <div className="actions">
            <Button type="submit" disabled={busy}>
              Start Demo
            </Button>
            <Button
              className="secondary"
              type="button"
              disabled={busy}
              onClick={() => submit(true)}
            >
              Skip
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
function Shell() {
  const navigate = useNavigate(),
    { ws, setWs, theme, toggle } = useApp();
  const workspaces = useLiveQuery(() => db.workspaces.toArray(), []);
  const workspace = useLiveQuery(
    async () => ({ key: ws, exists: Boolean(await db.workspaces.get(ws)) }),
    [ws],
  );
  const profile = useLiveQuery(() => db.profiles.get(ws), [ws]);
  const notifications = useRows(db.notifications).sort((a, b) => b.at - a.at);
  const campaigns = useRows(db.campaigns),
    communities = useRows(db.communities);
  const [collapsed, collapse] = useState(false),
    [mobile, setMobile] = useState(false),
    [panel, setPanel] = useState(""),
    [query, setQuery] = useState("");
  useEffect(() => {
    const keyboard = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPanel((p) => (p === "search" ? "" : "search"));
      }
    };
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  }, []);
  if (!ws) return <Navigate to="/onboarding" replace />;
  if (workspace?.key === ws && !workspace.exists)
    return <Navigate to="/onboarding" replace />;
  const go = (path: string) => {
    navigate(path);
    setPanel("");
    setMobile(false);
  };
  return (
    <div className={"app " + (collapsed ? "is-collapsed" : "")}>
      <aside className={"sidebar " + (mobile ? "mobile-open" : "")}>
        <div className="sidebar-brand row spread">
          <NavLink to="/">
            <Logo />
          </NavLink>
          <button
            className="icon collapse"
            aria-label="Toggle sidebar"
            onClick={() => collapse((v) => !v)}
          >
            <PanelLeftClose size={17} />
          </button>
        </div>
        <label className="workspace-picker">
          <span className="workspace-avatar">
            {profile?.business[0] ?? "G"}
          </span>
          <select
            aria-label="Switch workspace"
            value={ws}
            onChange={(e) => {
              setWs(e.target.value);
              go("/app/overview");
            }}
          >
            {workspaces?.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
          <ChevronDown size={15} />
        </label>
        <nav>
          {nav.map(([label, links]) => (
            <div className="nav-group" key={label}>
              <span>{label}</span>
              {links.map(([path, title, Icon]) => (
                <NavLink
                  key={path}
                  to={"/app/" + path}
                  title={title}
                  onClick={() => setMobile(false)}
                >
                  <Icon size={17} />
                  <span>{title}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">
          <span className="dot" /> Demo environment
        </div>
      </aside>
      {mobile && (
        <button
          className="mobile-scrim"
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <div className="app-main">
        <header className="topbar">
          <button
            className="icon mobile-menu"
            aria-label="Open menu"
            onClick={() => setMobile((v) => !v)}
          >
            <Menu size={22} />
          </button>
          <button
            className="search-button"
            aria-label="Search workspace"
            onClick={() => {
              setQuery("");
              setPanel("search");
            }}
          >
            <Search size={17} />
            <span>Search workspace</span>
            <kbd>
              <Command size={12} /> K
            </kbd>
          </button>
          <div className="top-actions">
            <LinkButton to="/app/new">
              <Plus size={17} />
              <span>New campaign</span>
            </LinkButton>
            <button
              className="icon"
              aria-label="Switch color theme"
              onClick={toggle}
            >
              {theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}
            </button>
            <button
              className="icon bell"
              aria-label="Notifications"
              onClick={() => setPanel("notifications")}
            >
              <Bell size={19} />
              {notifications.some((n) => !n.read) && <span />}
            </button>
            <button
              className="avatar"
              aria-label="User menu"
              onClick={() => setPanel("profile")}
            >
              {profile?.name[0] ?? "A"}
            </button>
          </div>
        </header>
        <main key={ws} className="page">
          <Suspense
            fallback={
              <Card>
                <p role="status">Loading workspace…</p>
              </Card>
            }
          >
            <Outlet />
          </Suspense>
        </main>
      </div>
      {panel === "search" && (
        <Modal title="Search workspace" close={() => setPanel("")}>
          <input
            autoFocus
            placeholder="Search pages, campaigns, and communities"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="search-results">
            {[
              ...navItems.map(([key, label]) => ({
                key,
                label,
                path: "/app/" + key,
              })),
              ...campaigns.map((c) => ({
                key: c.id,
                label: c.name,
                path: "/app/automation?campaign=" + c.id,
              })),
              ...communities.map((c) => ({
                key: c.id,
                label: c.name,
                path: "/app/communities?group=" + c.id,
              })),
            ]
              .filter((item) =>
                item.label.toLowerCase().includes(query.toLowerCase()),
              )
              .slice(0, 12)
              .map((item) => (
                <button key={item.key} onClick={() => go(item.path)}>
                  {item.label}
                </button>
              ))}
          </div>
        </Modal>
      )}
      {panel === "notifications" && (
        <Modal title="Notifications" close={() => setPanel("")}>
          <Button
            className="secondary"
            onClick={() =>
              void action(() =>
                db.notifications.where("ws").equals(ws).modify({ read: true }),
              )
            }
          >
            Mark all as read
          </Button>
          {notifications.length ? (
            notifications.map((n) => (
              <div className="list-row" key={n.id}>
                <button
                  className="plain"
                  onClick={() =>
                    void action(async () => {
                      await db.notifications.update(n.id, { read: true });
                      go("/app/" + n.link);
                    })
                  }
                >
                  <strong>
                    {!n.read && "• "}
                    {n.title}
                  </strong>
                  <small>
                    {n.detail} · {date(n.at)}
                  </small>
                </button>
                <button
                  className="icon"
                  aria-label={"Delete " + n.title}
                  onClick={() => void db.notifications.delete(n.id)}
                >
                  ×
                </button>
              </div>
            ))
          ) : (
            <Empty title="You’re all caught up" />
          )}
        </Modal>
      )}
      {panel === "profile" && (
        <Modal
          title={profile?.name ?? "Demo profile"}
          close={() => setPanel("")}
        >
          <p>{profile?.business}</p>
          <Pill>Demo account</Pill>
          <div className="actions">
            <Button onClick={() => go("/app/settings")}>
              Workspace settings
            </Button>
            <Button className="secondary" onClick={() => go("/")}>
              Product home
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
function App() {
  const theme = useApp((s) => s.theme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  useEffect(() => {
    const timer = startEngine();
    return () => clearInterval(timer);
  }, []);
  useEffect(() => startBrowserQueue(), []);
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/onboarding" element={<Onboarding />} />
        <Route path="/extension" element={<ExtensionInstall />} />
        <Route path="/app" element={<Shell />}>
          <Route index element={<Navigate to="overview" replace />} />
          {(
            [
              ["overview", <Dashboard />],
              ["today", <Opportunities today />],
              ["accounts", <Accounts />],
              ["communities", <Communities />],
              ["campaigns", <Campaigns />],
              ["new", <Wizard />],
              ["automation", <Automation />],
              [
                "browser-automation",
                <BrowserAutomationBoundary>
                  <BrowserAutomation />
                </BrowserAutomationBoundary>,
              ],
              ["calendar", <Calendar />],
              ["content", <ContentStudio />],
              ["share-post", <SharePost />],
              ["ai", <Intelligence />],
              ["templates", <Templates />],
              ["media", <MediaLibrary />],
              ["design", <DesignStudio />],
              ["analytics", <Analytics />],
              ["opportunities", <Opportunities />],
              ["tools", <MarketingTools />],
              ["brands", <Brands />],
              ["settings", <Settings />],
              ["activity", <ActivityLogs />],
            ] as const
          ).map(([path, element]) => (
            <Route key={path} path={path} element={element} />
          ))}
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster
        theme={theme === "dark" ? "dark" : "light"}
        richColors
        position="bottom-right"
      />
    </BrowserRouter>
  );
}
captureCompanionTransfer();
createRoot(document.getElementById("root")!).render(<App />);
