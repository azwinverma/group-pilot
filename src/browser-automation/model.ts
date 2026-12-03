export const moderationChannel = "grouppilot-sandbox-moderation-v1";
export const communities = {
  garden: { name: "Community Garden", outcome: "PUBLISHED" },
  makers: { name: "Makers Circle", outcome: "AWAITING_APPROVAL" },
  bulletin: { name: "Restricted Bulletin", outcome: "FAILED" },
} as const;
export type CommunityKey = keyof typeof communities;
export const states = [
  "QUEUED",
  "VALIDATING",
  "CONNECTING_BROWSER",
  "CHECKING_AUTHORIZATION",
  "PREPARING_CONTENT",
  "AWAITING_USER_ACTION",
  "PROCESSING",
  "SUBMITTED",
  "AWAITING_APPROVAL",
  "PUBLISHED",
  "FAILED",
  "UNSUPPORTED",
  "CANCELLED",
] as const;
export type State = (typeof states)[number];
export type Classification =
  | "INPUT"
  | "AUTHORIZATION"
  | "BROWSER"
  | "VERIFICATION"
  | "REJECTED"
  | "UNSUPPORTED";
export interface Destination {
  kind: "sandbox" | "facebook" | "unsupported";
  url: string;
  name: string;
  community?: CommunityKey;
}
export interface SavedDestination extends Destination {
  id: string;
  ws: string;
  selected: boolean;
  enabled?: boolean;
  favorite?: boolean;
  category?: string;
  tags?: string;
  notes?: string;
  rules?: string;
}
export interface BrowserDraft {
  id: string;
  ws: string;
  name: string;
  text: string;
  images: string[];
  schedule: string;
  tags: string;
}
export interface Run {
  id: string;
  ws: string;
  name: string;
  text: string;
  shareSource?: string;
  image?: string;
  images?: string[];
  sources?: string[];
  created: number;
  scheduled?: number;
  tags?: string;
  status: "scheduled" | "running" | "paused" | "stopped" | "complete";
}
export interface Entry {
  at: number;
  state: State;
  detail: string;
}
export interface Target extends Destination {
  id: string;
  ws: string;
  run: string;
  state: State;
  history: Entry[];
  started?: number;
  finished?: number;
  error?: Classification;
  receipt?: string;
  userReported?: boolean;
  archivedReceipt?: boolean;
  handoffPreparedAt?: number;
  handoffAssetsRequested?: boolean;
}
export const done = (state: State) =>
  [
    "AWAITING_APPROVAL",
    "PUBLISHED",
    "FAILED",
    "UNSUPPORTED",
    "CANCELLED",
  ].includes(state);
export const keyPattern = /^[a-zA-Z0-9_-]{8,100}$/;
export const sandboxUrl = (origin: string, group?: CommunityKey) =>
  origin + "/sandbox.html" + (group ? "?community=" + group : "");
export function destination(value: string, origin: string): Destination {
  const url = new URL(value.trim());
  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password
  )
    throw Error("Use an HTTP or HTTPS URL without embedded credentials.");
  if (url.origin === origin && url.pathname === "/sandbox.html") {
    const key = url.searchParams.get("community") as CommunityKey | null;
    if (!key || !Object.hasOwn(communities, key))
      throw Error("Choose one of the listed sandbox communities.");
    return {
      kind: "sandbox",
      url: sandboxUrl(origin, key),
      name: communities[key].name,
      community: key,
    };
  }
  const match = url.pathname.match(/^\/groups\/([\w.-]+)\/?$/);
  if (
    url.protocol === "https:" &&
    ["facebook.com", "www.facebook.com", "m.facebook.com"].includes(
      url.hostname,
    ) &&
    !url.port &&
    match
  ) {
    return {
      kind: "facebook",
      url: "https://www.facebook.com/groups/" + match[1] + "/",
      name: match[1],
    };
  }
  return { kind: "unsupported", url: url.href, name: url.hostname };
}

export const runImages = (run: Pick<Run, "image" | "images">) =>
  run.images ?? (run.image ? [run.image] : []);

export function validTransition(from: State, to: State): boolean {
  if (to === "CANCELLED") return !done(from);
  if (to === "FAILED") return !done(from) && from !== "AWAITING_USER_ACTION";
  if (to === "VALIDATING")
    return !done(from) && from !== "AWAITING_USER_ACTION";
  const permitted: Partial<Record<State, State[]>> = {
    VALIDATING: ["CONNECTING_BROWSER", "CHECKING_AUTHORIZATION", "UNSUPPORTED"],
    CONNECTING_BROWSER: ["CHECKING_AUTHORIZATION"],
    CHECKING_AUTHORIZATION: ["PREPARING_CONTENT", "AWAITING_USER_ACTION"],
    PREPARING_CONTENT: ["PROCESSING"],
    PROCESSING: ["SUBMITTED"],
    SUBMITTED: ["AWAITING_APPROVAL", "PUBLISHED"],
    AWAITING_APPROVAL: ["PUBLISHED"],
    AWAITING_USER_ACTION: ["UNSUPPORTED"],
  };
  return permitted[from]?.includes(to) ?? false;
}
