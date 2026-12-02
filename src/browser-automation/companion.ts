export type CompanionReply = {
  type: "GROUPPILOT_CAPABILITIES";
  version: 1;
  browser: "Chrome";
  facebook: "manual";
  extensionVersion?: string;
};
type Runtime = {
  lastError?: { message?: string };
  sendMessage: (
    extensionId: string,
    message: unknown,
    callback: (reply: unknown) => void,
  ) => void;
};
export function connectCompanion(extensionId: string): Promise<CompanionReply> {
  if (!/^[a-p]{32}$/.test(extensionId))
    return Promise.reject(
      Error("Enter the 32-letter extension ID from chrome://extensions."),
    );
  const runtime = (
    globalThis as typeof globalThis & { chrome?: { runtime?: Runtime } }
  ).chrome?.runtime;
  if (!runtime?.sendMessage)
    return Promise.reject(
      Error("Chrome did not expose extension messaging to this page."),
    );
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () =>
        reject(
          Error(
            "The companion did not respond. Check its installation and approved origin.",
          ),
        ),
      3500,
    );
    try {
      runtime.sendMessage(
        extensionId,
        { type: "GROUPPILOT_CAPABILITIES", version: 1 },
        (raw) => {
          clearTimeout(timeout);
          if (runtime.lastError) {
            reject(
              Error(
                "Companion unavailable. Check the extension ID and approved deployment origin.",
              ),
            );
            return;
          }
          const reply = raw as Partial<CompanionReply> | null;
          if (
            reply?.type === "GROUPPILOT_CAPABILITIES" &&
            reply.version === 1 &&
            reply.browser === "Chrome" &&
            reply.facebook === "manual"
          )
            resolve(reply as CompanionReply);
          else
            reject(
              Error("The companion returned an invalid capability response."),
            );
        },
      );
    } catch (error) {
      clearTimeout(timeout);
      reject(error);
    }
  });
}

export type CapturedDraft = {
  name: string;
  text: string;
  groups: string;
  schedule: string;
};
const pendingKey = "gp-companion-transfer";
const ticketPattern = /^([a-p]{32}):([a-f0-9-]{36})$/;

export function captureCompanionTransfer() {
  const prefix = "#companion=";
  if (
    location.pathname !== "/app/browser-automation" ||
    !location.hash.startsWith(prefix)
  )
    return;
  const value = location.hash.slice(prefix.length);
  if (ticketPattern.test(value)) sessionStorage.setItem(pendingKey, value);
  history.replaceState(history.state, "", location.pathname + location.search);
}
export const hasCompanionTransfer = () =>
  Boolean(sessionStorage.getItem(pendingKey));

export function takeCompanionDraft(): Promise<CapturedDraft | undefined> {
  const value = sessionStorage.getItem(pendingKey);
  const ticket = value?.match(ticketPattern);
  if (!ticket) return Promise.resolve(undefined);
  sessionStorage.removeItem(pendingKey);
  const runtime = (
    globalThis as typeof globalThis & { chrome?: { runtime?: Runtime } }
  ).chrome?.runtime;
  if (!runtime?.sendMessage)
    return Promise.reject(
      Error("Open the draft from the GroupPilot Chrome companion."),
    );
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () =>
        reject(
          Error(
            "The companion did not respond. Open the draft again from Chrome.",
          ),
        ),
      3500,
    );
    try {
      runtime.sendMessage(
        ticket[1],
        { type: "GROUPPILOT_TAKE_DRAFT", version: 1, ticket: ticket[2] },
        (raw) => {
          clearTimeout(timeout);
          const response = raw as {
            type?: string;
            version?: number;
            draft?: Partial<CapturedDraft>;
          } | null;
          if (
            runtime.lastError ||
            response?.type !== "GROUPPILOT_DRAFT" ||
            response.version !== 1
          ) {
            reject(Error("Could not contact this Chrome companion."));
            return;
          }
          const draft = response.draft;
          if (
            !draft ||
            typeof draft.name !== "string" ||
            !draft.name.trim() ||
            draft.name.length > 120 ||
            typeof draft.text !== "string" ||
            !draft.text.trim() ||
            draft.text.length > 6000 ||
            typeof draft.groups !== "string" ||
            draft.groups.length > 12000 ||
            typeof draft.schedule !== "string" ||
            (draft.schedule &&
              !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(draft.schedule))
          ) {
            reject(
              Error(
                "This draft is unavailable. Reopen it from the Chrome companion.",
              ),
            );
            return;
          }
          resolve({
            name: draft.name,
            text: draft.text,
            groups: draft.groups,
            schedule: draft.schedule,
          });
        },
      );
    } catch (error) {
      clearTimeout(timeout);
      reject(error);
    }
  });
}
