import { approvedOrigin } from "./approved-origin.js";
chrome.runtime.onMessageExternal.addListener((message, sender, reply) => {
  if (!sender.url || !sender.origin || sender.origin !== approvedOrigin) return;
  try {
    if (new URL(sender.url).origin !== approvedOrigin || sender.frameId !== 0)
      return;
  } catch {
    return;
  }
  if (
    !message ||
    typeof message !== "object" ||
    Object.keys(message).length !== 2 ||
    message.type !== "GROUPPILOT_CAPABILITIES" ||
    message.version !== 1
  )
    return;
  reply({
    type: "GROUPPILOT_CAPABILITIES",
    version: 1,
    browser: "Chrome",
    facebook: "manual",
  });
});
chrome.action.onClicked.addListener(() => {
  void chrome.tabs.create({ url: approvedOrigin + "/app/browser-automation" });
});
