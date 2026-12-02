import type {
  Run as BrowserRun,
  Target as BrowserTarget,
  SavedDestination,
  BrowserDraft,
} from "./browser-automation/model";
import Dexie, { type EntityTable } from "dexie";
export const id = () =>
  globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
export const now = () => Date.now();
export const industries = [
  "Small business",
  "Real estate",
  "Restaurant",
  "Online seller",
  "Recruitment",
  "Education consultancy",
  "Content creator",
  "Digital marketing agency",
  "Freelancer",
  "Startup",
];
export const topics = [
  "Business",
  "Buy and sell",
  "Real estate",
  "Food",
  "Jobs",
  "Technology",
  "Startups",
  "Education",
  "Local communities",
  "Marketing",
  "Events",
];
export const scenarios = [
  "Successful campaign",
  "Mixed publishing outcomes",
  "Admin approval required",
  "Community rule conflict",
  "Connection interruption",
  "Retryable failure",
];
export const stages = [
  "Queued",
  "Validating",
  "Preparing content",
  "Uploading image",
  "Submitting",
] as const;
export type TargetStatus =
  | (typeof stages)[number]
  | "Published"
  | "Awaiting approval"
  | "Failed"
  | "Skipped"
  | "Cancelled";
export type CampaignStatus =
  "Scheduled" | "Running" | "Paused" | "Completed" | "Cancelled";
export interface Row {
  id: string;
  ws: string;
}
export interface Profile extends Row {
  name: string;
  business: string;
  category: string;
  goals: string;
  language: string;
  tone: string;
  preferences: string;
  logo?: string;
}
export interface Workspace {
  id: string;
  name: string;
  sample: boolean;
}
export interface Account extends Row {
  status: string;
  syncedAt?: number;
  phaseAt?: number;
}
export interface Community extends Row {
  name: string;
  category: string;
  description: string;
  location: string;
  language: string;
  members: number;
  activity: string;
  privacy: string;
  allowed: boolean;
  approval: boolean;
  rules: string;
  tags: string;
  color: string;
  syncedAt: number;
  favorite: boolean;
  enabled: boolean;
  notes: string;
  source?: string;
}
export interface Collection extends Row {
  name: string;
  communityIds: string[];
}
export interface Content {
  name: string;
  text: string;
  image?: string;
  category: string;
  brand?: string;
}
export interface Draft extends Row, Content {
  selected: string[];
  scenario: string;
  date: string;
  approval: string;
  duplicate: boolean;
  tags: string;
}
export interface Campaign extends Row, Content {
  status: CampaignStatus;
  scenario: string;
  created: number;
  scheduled: number;
  approval: string;
  tags: string;
  finished?: number;
  reminderAt?: number;
}
export interface Target extends Row {
  campaign: string;
  community: string;
  name: string;
  status: TargetStatus;
  attempts: number;
  history: { at: number; state: TargetStatus; detail?: string }[];
}
export interface Job extends Row {
  campaign: string;
  target: string;
  due: number;
}
export interface Template extends Row {
  name: string;
  category: string;
  text: string;
}
export interface Media extends Row {
  name: string;
  folder: string;
  blob: Blob;
  created: number;
}
export interface Brand extends Row {
  name: string;
  description: string;
  logo?: string;
  primary: string;
  secondary: string;
  contact: string;
  website: string;
  cta: string;
  language: string;
  tone: string;
  hashtags: string;
}
export interface CalendarEvent extends Row {
  name: string;
  date: number;
  category: string;
  repeat: boolean;
}
export interface Design extends Row {
  name: string;
  text: string;
  color: string;
  ink: string;
  width: number;
  font: number;
  x: number;
  y: number;
  image?: string;
  brand?: string;
  template?: string;
}
export interface Notice extends Row {
  title: string;
  detail: string;
  at: number;
  link: string;
  read: boolean;
}
export interface Log extends Row {
  title: string;
  detail: string;
  at: number;
  entity: string;
  type: string;
}
export interface Opportunity extends Row {
  key: string;
  state: string;
  until: number;
  snapshot?: { key: string; title: string; detail: string; path: string };
}
export interface Setting extends Row {
  speed: number;
  scenario: string;
  tour: boolean;
  overdue: boolean;
}
class Database extends Dexie {
  browserDrafts!: EntityTable<BrowserDraft, "id">;
  browserDestinations!: EntityTable<SavedDestination, "id">;
  browserRuns!: EntityTable<BrowserRun, "id">;
  browserTargets!: EntityTable<BrowserTarget, "id">;
  workspaces!: EntityTable<Workspace, "id">;
  profiles!: EntityTable<Profile, "id">;
  connectedAccounts!: EntityTable<Account, "id">;
  communities!: EntityTable<Community, "id">;
  communityCollections!: EntityTable<Collection, "id">;
  campaigns!: EntityTable<Campaign, "id">;
  campaignTargets!: EntityTable<Target, "id">;
  jobs!: EntityTable<Job, "id">;
  drafts!: EntityTable<Draft, "id">;
  templates!: EntityTable<Template, "id">;
  mediaAssets!: EntityTable<Media, "id">;
  brandKits!: EntityTable<Brand, "id">;
  calendarEvents!: EntityTable<CalendarEvent, "id">;
  designProjects!: EntityTable<Design, "id">;
  notifications!: EntityTable<Notice, "id">;
  activityLogs!: EntityTable<Log, "id">;
  opportunities!: EntityTable<Opportunity, "id">;
  settings!: EntityTable<Setting, "id">;
  constructor() {
    super("GroupPilot");
    this.version(1).stores({
      workspaces: "id",
      profiles: "id,ws",
      connectedAccounts: "id,ws",
      communities: "id,ws",
      communityCollections: "id,ws",
      campaigns: "id,ws,status,scheduled",
      campaignTargets: "id,ws,campaign,status",
      jobs: "id,ws,campaign,due",
      drafts: "id,ws",
      templates: "id,ws",
      mediaAssets: "id,ws",
      brandKits: "id,ws",
      calendarEvents: "id,ws",
      designProjects: "id,ws",
      notifications: "id,ws",
      activityLogs: "id,ws",
      opportunities: "id,ws",
      settings: "id,ws",
    });
    this.version(2).stores({
      contentVersions: "id,ws,draft,at",
      calendarEvents: "id,ws,date",
    });
    this.version(3).stores({
      browserDestinations: "id,ws",
      browserRuns: "id,ws,status",
      browserTargets: "id,ws,run,state",
    });
    this.version(4).stores({ browserDrafts: "id,ws" });
  }
}
export const db = new Database();
export const defaults = (ws: string): Setting => ({
  id: ws,
  ws,
  speed: 650,
  scenario: scenarios[1],
  tour: true,
  overdue: true,
});
export const blankProfile = (ws: string): Profile => ({
  id: ws,
  ws,
  name: "Alex",
  business: "Northstar Studio",
  category: industries[0],
  goals: "Build awareness",
  language: "English",
  tone: "Friendly",
  preferences: "Business, Marketing",
});
export const blankBrand = (ws: string): Brand => ({
  id: id(),
  ws,
  name: "",
  description: "",
  primary: "#4f46e5",
  secondary: "#7c3aed",
  contact: "",
  website: "",
  cta: "Message us to learn more.",
  language: "English",
  tone: "Friendly",
  hashtags: "",
});
export const blankDraft = (
  ws: string,
  category = industries[0],
  scenario = scenarios[1],
): Draft => ({
  id: id(),
  ws,
  name: "",
  text: "",
  category,
  selected: [],
  scenario,
  date: "",
  approval: "Follow rules",
  duplicate: true,
  tags: "",
});
const templateFixtures = [
  [
    "Product promotion",
    "Online seller",
    "Meet [product], made for [audience]. Get [benefit] with our launch offer. Message us for details.",
  ],
  [
    "Property listing",
    "Real estate",
    "Explore [property] in [location]. Features include [features]. Book a viewing this week.",
  ],
  [
    "Job vacancy",
    "Recruitment",
    "We’re hiring a [role] in [location]. You’ll help us [mission]. Apply by [deadline].",
  ],
  [
    "Restaurant offer",
    "Restaurant",
    "Try our [dish] this [day]. Bring a friend and enjoy [offer]. Reserve your table.",
  ],
  [
    "Education announcement",
    "Education consultancy",
    "Applications for [program] are open. Join our session on [date] to learn about entry requirements.",
  ],
  [
    "Business services",
    "Small business",
    "Need help with [problem]? Our [service] gives you [benefit]. Book a chat.",
  ],
  [
    "Event invitation",
    "Content creator",
    "Join us for [event] on [date] at [venue]. Reserve your spot and invite a friend.",
  ],
  [
    "Festival greeting",
    "Small business",
    "Wishing our community a joyful [festival]. Thank you for being part of our story.",
  ],
  [
    "Customer testimonial",
    "Digital marketing agency",
    "“[quote]” — [customer]. See how we helped with [challenge].",
  ],
];
export async function createWorkspace(
  profile: Omit<Profile, "id" | "ws">,
  sample = false,
) {
  const ws = id();
  await db.transaction(
    "rw",
    [
      db.workspaces,
      db.profiles,
      db.settings,
      db.brandKits,
      db.templates,
      db.calendarEvents,
      db.activityLogs,
    ],
    async () => {
      await db.workspaces.add({ id: ws, name: profile.business, sample });
      await db.profiles.add({ ...profile, id: ws, ws });
      await db.settings.add(defaults(ws));
      await db.brandKits.add({
        ...blankBrand(ws),
        name: profile.business,
        language: profile.language,
        tone: profile.tone,
        logo: profile.logo,
        description: profile.category,
      });
      await db.templates.bulkAdd(
        templateFixtures.map(([name, category, text]) => ({
          id: id(),
          ws,
          name,
          category,
          text,
        })),
      );
      await db.calendarEvents.bulkAdd(
        ["Review campaign results", "Plan next week’s content"].map(
          (name, i) => ({
            id: id(),
            ws,
            name,
            date: now() + (i + 1) * 86400000,
            category: profile.category,
            repeat: i === 1,
          }),
        ),
      );
      await record(ws, "Workspace created", profile.business, ws, "workspace");
    },
  );
  return ws;
}
export async function record(
  ws: string,
  title: string,
  detail: string,
  entity: string,
  type: string,
  link?: string,
) {
  const at = now();
  await db.activityLogs.add({ id: id(), ws, title, detail, entity, type, at });
  if (link)
    await db.notifications.add({
      id: id(),
      ws,
      title,
      detail,
      link,
      at,
      read: false,
    });
}
const names = ["Roundtable", "Exchange", "Collective", "Network", "Forum"];
const places = ["Kathmandu", "Lalitpur", "Pokhara", "Bhaktapur", "Biratnagar"];
const colors = ["#4f46e5", "#0891b2", "#7c3aed", "#c2410c", "#047857"];
export function syntheticCommunities(ws: string): Community[] {
  return topics.flatMap((category, i) =>
    names.map((suffix, j) => {
      const source = "demo-" + i + "-" + j;
      const location = places[(i + j) % places.length];
      return {
        id: ws + "-" + source,
        ws,
        source,
        name: location + " " + category + " " + suffix,
        category,
        description:
          "Fictional " +
          category.toLowerCase() +
          " community serving " +
          location +
          ".",
        location,
        language: j === 2 ? "नेपाली" : "English",
        members: 1100 + ((i * 7931 + j * 3203) % 28000),
        activity: ["High", "Moderate", "Low"][j % 3],
        privacy: j % 2 ? "Private" : "Public",
        allowed: j !== 4,
        approval: j === 1 || j === 3,
        rules:
          j === 4
            ? "Promotional posts are prohibited."
            : "Keep posts relevant and respect member privacy.",
        tags: category.toLowerCase() + ", " + location.toLowerCase(),
        color: colors[j],
        syncedAt: now(),
        favorite: false,
        enabled: true,
        notes: "",
      };
    }),
  );
}
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
export async function syncAccount(ws: string, connect = false) {
  const existing = await db.connectedAccounts.get(ws);
  if (
    existing &&
    !["Connected", "Disconnected"].includes(existing.status) &&
    now() - (existing.phaseAt ?? 0) < 8000
  )
    return;
  const phases = connect
    ? ["Connecting", "Verifying demo account", "Synchronizing communities"]
    : ["Synchronizing communities"];
  try {
    for (const status of phases) {
      await db.transaction(
        "rw",
        [db.workspaces, db.connectedAccounts, db.activityLogs],
        async () => {
          if (!(await db.workspaces.get(ws)))
            throw Error("Workspace was removed.");
          await db.connectedAccounts.put({
            id: ws,
            ws,
            status,
            syncedAt: existing?.syncedAt,
            phaseAt: now(),
          });
          await record(
            ws,
            status,
            "Simulated Facebook provider",
            ws,
            "integration",
          );
        },
      );
      await sleep(430);
    }
    await db.transaction(
      "rw",
      [
        db.workspaces,
        db.communities,
        db.connectedAccounts,
        db.activityLogs,
        db.notifications,
      ],
      async () => {
        if (!(await db.workspaces.get(ws)))
          throw Error("Workspace was removed.");
        for (const incoming of syntheticCommunities(ws)) {
          const saved = await db.communities.get(incoming.id);
          await db.communities.put(
            saved
              ? {
                  ...incoming,
                  allowed: saved.allowed,
                  approval: saved.approval,
                  rules: saved.rules,
                  tags: saved.tags,
                  notes: saved.notes,
                  favorite: saved.favorite,
                  enabled: saved.enabled,
                }
              : incoming,
          );
        }
        await db.connectedAccounts.put({
          id: ws,
          ws,
          status: "Connected",
          syncedAt: now(),
        });
        if (connect)
          await record(
            ws,
            "Demo account connected",
            "Simulated Facebook account",
            ws,
            "integration",
            "accounts",
          );
        await record(
          ws,
          "Community synchronization complete",
          "55 fictional community profiles refreshed.",
          ws,
          "integration",
          "communities",
        );
      },
    );
  } catch (error) {
    await db.transaction(
      "rw",
      [db.workspaces, db.connectedAccounts],
      async () => {
        if (await db.workspaces.get(ws))
          await db.connectedAccounts.put({
            id: ws,
            ws,
            status: existing?.syncedAt ? "Connected" : "Disconnected",
            syncedAt: existing?.syncedAt,
          });
      },
    );
    throw error;
  }
}
const related: Record<string, string[]> = {
  "Small business": ["Business", "Local communities", "Marketing"],
  "Real estate": ["Real estate", "Local communities"],
  Restaurant: ["Food", "Local communities", "Events"],
  "Online seller": ["Buy and sell", "Business"],
  Recruitment: ["Jobs", "Technology"],
  "Education consultancy": ["Education", "Jobs"],
  "Content creator": ["Events", "Marketing"],
  "Digital marketing agency": ["Marketing", "Business"],
  Freelancer: ["Jobs", "Business"],
  Startup: ["Startups", "Technology", "Business"],
};
export function match(
  group: Community,
  draft: Pick<Draft, "name" | "text" | "category">,
  profile?: Profile,
  outcomes: Target[] = [],
) {
  const reasons: string[] = [];
  if (!group.enabled || !group.allowed)
    return { score: 0, reasons: ["Promotions unavailable"] };
  let score = 12;
  const add = (points: number, reason: string) => {
    score += points;
    reasons.push(reason);
  };
  if (related[draft.category]?.includes(group.category))
    add(32, "Industry match");
  const terms =
    (group.category + " " + group.tags).toLowerCase().match(/[\p{L}]{3,}/gu) ??
    [];
  const words = new Set(
    (draft.name + " " + draft.text).toLowerCase().match(/[\p{L}]{3,}/gu),
  );
  const overlap = [...new Set(terms)].filter((word) => words.has(word));
  if (overlap.length)
    add(Math.min(24, overlap.length * 8), "Campaign keywords");
  if (group.language === profile?.language) add(12, "Preferred language");
  if (
    (draft.text + " " + draft.name)
      .toLowerCase()
      .includes(group.location.toLowerCase())
  )
    add(9, "Location match");
  if (profile?.preferences.toLowerCase().includes(group.category.toLowerCase()))
    add(8, "Preferred category");
  if (group.favorite) add(8, "Favorite");
  if (
    outcomes.some((t) => t.community === group.id && t.status === "Published")
  )
    add(8, "Previous simulated publish");
  return { score: Math.min(100, score), reasons };
}
export const terminal = (status: TargetStatus) =>
  !stages.includes(status as (typeof stages)[number]);
export const counts = (targets: Target[]) => ({
  total: targets.length,
  published: targets.filter((t) => t.status === "Published").length,
  approval: targets.filter((t) => t.status === "Awaiting approval").length,
  failed: targets.filter((t) => t.status === "Failed").length,
  skipped: targets.filter((t) => t.status === "Skipped").length,
  queued: targets.filter((t) => t.status === "Queued").length,
  processing: targets.filter(
    (t) => !terminal(t.status) && t.status !== "Queued",
  ).length,
  done: targets.filter((t) => terminal(t.status)).length,
});
