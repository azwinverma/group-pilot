export const draftKey = "grouppilot-extension-draft";
export const reminderName = "grouppilot-draft-reminder";
export const transferPattern = /^[a-f0-9-]{36}$/;
export const initialDraft = { name: "", text: "", groups: "", schedule: "" };

export function validateDraft(value) {
  if (!value || typeof value !== "object") return null;
  const { name, text, groups, schedule } = value;
  if (
    ![name, text, groups, schedule].every((item) => typeof item === "string") ||
    name.length > 120 ||
    text.length > 6000 ||
    groups.length > 12000 ||
    (schedule && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(schedule))
  )
    return null;
  return { name, text, groups, schedule };
}

export function validateGroups(value) {
  const input = value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (input.length > 50) throw Error("Use up to 50 Facebook group URLs.");
  const urls = input.map((line) => {
    const url = new URL(line);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port ||
      !["facebook.com", "www.facebook.com", "m.facebook.com"].includes(
        url.hostname,
      ) ||
      !/^\/groups\/[\w.-]+\/?$/.test(url.pathname)
    )
      throw Error("Use direct Facebook group URLs, one per line.");
    return "https://www.facebook.com" + url.pathname.replace(/\/$/, "") + "/";
  });
  return [...new Set(urls)].join("\n");
}
