const facebookHosts = new Set([
  "facebook.com",
  "www.facebook.com",
  "m.facebook.com",
]);
const fixedQuery: Record<string, string[]> = {
  "/watch/": ["v"],
  "/video.php": ["v"],
  "/story.php": ["story_fbid", "id"],
  "/permalink.php": ["story_fbid", "id"],
  "/photo.php": ["fbid"],
};

export function facebookShareSource(input: string): string {
  const invalid = () =>
    Error("Enter a direct Facebook post, reel, or video link.");
  let value: URL;
  try {
    value = new URL(input.trim());
  } catch {
    throw invalid();
  }
  if (
    value.protocol !== "https:" ||
    value.username ||
    value.password ||
    value.port
  )
    throw invalid();
  const path = value.pathname.replace(/\/$/, "");
  if (value.hostname === "fb.watch" && /^\/[A-Za-z0-9_-]{3,120}$/.test(path))
    return "https://fb.watch" + path + "/";
  if (!facebookHosts.has(value.hostname)) throw invalid();
  const canonical = new URL("https://www.facebook.com");
  const queryKeys = Object.hasOwn(fixedQuery, value.pathname)
    ? fixedQuery[value.pathname]
    : path === "/watch"
      ? fixedQuery["/watch/"]
      : undefined;
  if (queryKeys) {
    for (const key of queryKeys) {
      const token = value.searchParams.get(key);
      if (!token || !/^[A-Za-z0-9_-]{1,150}$/.test(token)) throw invalid();
      canonical.searchParams.set(key, token);
    }
    canonical.pathname = path === "/watch" ? "/watch/" : path;
    return canonical.href;
  }
  const segment = "[A-Za-z0-9._-]{1,150}";
  const content = "[A-Za-z0-9_-]{1,150}";
  const valid = new RegExp(
    "^/(?:(?:groups/" +
      segment +
      "/(?:posts|permalink)|" +
      segment +
      "/(?:posts|videos)|reel|videos|share/(?:p|r|v))/" +
      content +
      ")$",
  );
  if (!valid.test(path)) throw invalid();
  canonical.pathname = path + "/";
  return canonical.href;
}

export function shareCaption(source: string, intro: string) {
  return [intro.trim(), source].filter(Boolean).join("\n\n");
}
