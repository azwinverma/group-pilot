import { approvedOrigin } from "./approved-origin.js";
import {
  draftKey,
  initialDraft,
  validateDraft,
  validateGroups,
} from "./draft-contract.js";

const form = document.querySelector("form");
const status = document.getElementById("status");
const submit = document.getElementById("transfer");
const panel = document.getElementById("side-panel");
let latest,
  writes = Promise.resolve();
const dashboard = approvedOrigin + "/app/browser-automation";
document.getElementById("workspace").href = dashboard + "?mode=live";
document.getElementById("sandbox").href = dashboard;
document.getElementById("origin").textContent =
  approvedOrigin + " · " + chrome.runtime.getManifest().version;
if (location.pathname.endsWith("/sidepanel.html")) {
  document.documentElement.classList.add("side");
  panel.hidden = true;
}
let windowId;
void chrome.windows
  .getCurrent()
  .then((current) => {
    windowId = current.id;
  })
  .catch(() => {});
panel.addEventListener("click", () => {
  if (typeof windowId !== "number") {
    status.textContent = "Open GroupPilot from Chrome’s side panel selector.";
    return;
  }
  void chrome.sidePanel.open({ windowId }).catch(() => {
    status.textContent = "Open GroupPilot from Chrome’s side panel selector.";
  });
});
function current() {
  return validateDraft(Object.fromEntries(new FormData(form)));
}
function update() {
  latest = current();
  if (!latest) return;
  document.getElementById("count").textContent =
    latest.text.length.toLocaleString() + " / 6,000 characters";
  submit.disabled = !latest.name.trim() || !latest.text.trim();
  const timestamp = latest.schedule ? new Date(latest.schedule).getTime() : 0;
  if (timestamp > 0 && timestamp <= Date.now())
    status.textContent =
      "Your reminder is due. Open the draft to prepare your campaign.";
}
function save() {
  if (!latest) return writes;
  const snapshot = latest;
  writes = writes
    .catch(() => {})
    .then(() => chrome.storage.local.set({ [draftKey]: snapshot }));
  return writes;
}
chrome.storage.local
  .get(draftKey)
  .then((result) => {
    const draft = validateDraft(result[draftKey]) ?? initialDraft;
    for (const [field, value] of Object.entries(draft))
      form.elements.namedItem(field).value = value;
    update();
  })
  .catch(() => {
    status.textContent = "Could not read the saved draft.";
  });
form.addEventListener("input", () => {
  update();
  void save().catch(() => {
    status.textContent = "Could not save the draft.";
  });
});
form.addEventListener("submit", (event) => {
  event.preventDefault();
  update();
  if (!latest || submit.disabled) return;
  void (async () => {
    try {
      const draft = { ...latest, groups: validateGroups(latest.groups) };
      submit.disabled = true;
      await save();
      const stored = await chrome.storage.session.get(null);
      const expired = Object.keys(stored).filter(
        (key) =>
          key.startsWith("transfer-") && stored[key]?.expiresAt <= Date.now(),
      );
      if (expired.length) await chrome.storage.session.remove(expired);
      const ticket = crypto.randomUUID();
      await chrome.storage.session.set({
        ["transfer-" + ticket]: { draft, expiresAt: Date.now() + 300000 },
      });
      await chrome.tabs.create({
        url:
          dashboard +
          "?mode=live#companion=" +
          chrome.runtime.id +
          ":" +
          ticket,
      });
      status.textContent = "Draft opened in GroupPilot.";
    } catch (error) {
      status.textContent =
        error instanceof Error ? error.message : "Could not open GroupPilot.";
    } finally {
      submit.disabled = !latest?.name.trim() || !latest?.text.trim();
    }
  })();
});
