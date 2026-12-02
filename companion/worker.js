import { approvedOrigin } from "./approved-origin.js";
import {
  draftKey,
  reminderName,
  transferPattern,
  validateDraft,
} from "./draft-contract.js";

const inFlight = new Set();
function approved(sender) {
  if (!sender.url || sender.origin !== approvedOrigin || sender.frameId !== 0)
    return false;
  try {
    return new URL(sender.url).origin === approvedOrigin;
  } catch {
    return false;
  }
}
chrome.runtime.onMessageExternal.addListener((message, sender, reply) => {
  if (
    !approved(sender) ||
    !message ||
    typeof message !== "object" ||
    Array.isArray(message) ||
    message.version !== 1
  )
    return;
  if (
    Object.keys(message).length === 2 &&
    message.type === "GROUPPILOT_CAPABILITIES"
  ) {
    reply({
      type: "GROUPPILOT_CAPABILITIES",
      version: 1,
      browser: "Chrome",
      facebook: "manual",
      extensionVersion: chrome.runtime.getManifest().version,
    });
    return;
  }
  if (
    Object.keys(message).length !== 3 ||
    message.type !== "GROUPPILOT_TAKE_DRAFT" ||
    typeof message.ticket !== "string" ||
    !transferPattern.test(message.ticket)
  )
    return;
  const key = "transfer-" + message.ticket;
  if (inFlight.has(key)) {
    reply({
      type: "GROUPPILOT_DRAFT",
      version: 1,
      error: "Transfer already in progress.",
    });
    return;
  }
  inFlight.add(key);
  void (async () => {
    try {
      const { [key]: record } = await chrome.storage.session.get(key);
      if (record) await chrome.storage.session.remove(key);
      const draft =
        record?.expiresAt > Date.now() ? validateDraft(record.draft) : null;
      reply(
        draft
          ? { type: "GROUPPILOT_DRAFT", version: 1, draft }
          : {
              type: "GROUPPILOT_DRAFT",
              version: 1,
              error:
                "This draft transfer expired. Reopen it from the companion.",
            },
      );
    } catch {
      reply({
        type: "GROUPPILOT_DRAFT",
        version: 1,
        error: "Unable to transfer the draft.",
      });
    } finally {
      inFlight.delete(key);
    }
  })();
  return true;
});

async function restoreReminder() {
  const result = await chrome.storage.local.get(draftKey);
  const draft = validateDraft(result[draftKey]);
  const timestamp = draft?.schedule ? new Date(draft.schedule).getTime() : 0;
  await chrome.alarms.clear(reminderName);
  if (timestamp > Date.now()) {
    await chrome.alarms.create(reminderName, { when: timestamp });
    await chrome.action.setBadgeText({ text: "" });
  } else await chrome.action.setBadgeText({ text: timestamp > 0 ? "Due" : "" });
}
let reminderUpdates = Promise.resolve();
function syncReminder() {
  reminderUpdates = reminderUpdates.catch(() => {}).then(restoreReminder);
  void reminderUpdates.catch(console.error);
}
chrome.runtime.onStartup.addListener(syncReminder);
chrome.runtime.onInstalled.addListener(syncReminder);
chrome.storage.onChanged.addListener((changes, area) => {
  if (
    area === "local" &&
    changes[draftKey] &&
    changes[draftKey].oldValue?.schedule !==
      changes[draftKey].newValue?.schedule
  )
    syncReminder();
});
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === reminderName) syncReminder();
});
