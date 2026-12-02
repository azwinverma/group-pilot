import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

const stateCookie = "__Host-gp-fb-state";
const sessionCookie = "__Host-gp-fb-session";
const accountPath = "/app/accounts";
const cookie = (name: string, value: string, age: number) =>
  name +
  "=" +
  value +
  "; Path=/; Max-Age=" +
  age +
  "; Secure; HttpOnly; SameSite=Lax";
const readCookie = (req: IncomingMessage, name: string) =>
  req.headers.cookie
    ?.split(";")
    .map((value) => value.trim())
    .find((value) => value.startsWith(name + "="))
    ?.slice(name.length + 1) ?? "";
const same = (left: string, right: string) => {
  const expected = Buffer.from(left),
    actual = Buffer.from(right);
  return (
    expected.length > 0 &&
    expected.length === actual.length &&
    timingSafeEqual(expected, actual)
  );
};
type Session = { id: string; name: string; expiresAt: number };
function sign(value: string, secret: string) {
  return createHmac("sha256", secret).update(value).digest("base64url");
}
function encodeSession(profile: Session, secret: string) {
  const payload = Buffer.from(JSON.stringify(profile)).toString("base64url");
  return payload + "." + sign("session:" + payload, secret);
}
function decodeSession(cookieValue: string, secret: string) {
  const [payload, check, extra] = cookieValue.split(".");
  if (
    !payload ||
    !check ||
    extra ||
    !/^[\w-]+$/.test(payload) ||
    !/^[-\w]+$/.test(check) ||
    !same(sign("session:" + payload, secret), check)
  )
    return undefined;
  try {
    const result = JSON.parse(
      Buffer.from(payload, "base64url").toString(),
    ) as Partial<Session>;
    if (
      typeof result.id === "string" &&
      typeof result.name === "string" &&
      typeof result.expiresAt === "number" &&
      result.expiresAt > Date.now()
    )
      return { id: result.id, name: result.name, expiresAt: result.expiresAt };
  } catch {
    return undefined;
  }
}
export function createFacebookHandler(
  env: NodeJS.ProcessEnv = process.env,
  request: typeof fetch = fetch,
) {
  return async function facebook(req: IncomingMessage, res: ServerResponse) {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const json = (status: number, value: unknown) => {
      res.statusCode = status;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify(value));
    };
    const redirect = (to: string) => {
      res.statusCode = 303;
      res.setHeader("Location", to);
      res.end();
    };
    const origin =
      env.FACEBOOK_LOGIN_ORIGIN?.trim() || "https://group-pilot-al.vercel.app";
    const appId = env.FACEBOOK_APP_ID?.trim() || "969008792756788";
    const appSecret = env.FACEBOOK_APP_SECRET?.trim() ?? "";
    const signingSecret = env.FACEBOOK_SESSION_SECRET?.trim() ?? "";
    const version = env.FACEBOOK_GRAPH_VERSION?.trim() || "v26.0";
    const enabled =
      /^https:\/\/[a-z0-9.-]+$/i.test(origin) &&
      /^\d{5,30}$/.test(appId) &&
      /^v\d+\.\d+$/.test(version) &&
      appSecret.length >= 24 &&
      signingSecret.length >= 32;
    if (!req.url?.startsWith("/"))
      return json(400, { error: "Invalid request." });
    const url = new URL(req.url, "https://localhost");
    const action = url.searchParams.get("action") ?? "status";
    const correctHost =
      enabled && req.headers.host?.toLowerCase() === new URL(origin).host;
    if (action === "status" && req.method === "GET") {
      const session = correctHost
        ? decodeSession(readCookie(req, sessionCookie), signingSecret)
        : undefined;
      return json(200, {
        enabled: correctHost,
        session: session
          ? {
              profile: { id: session.id, name: session.name },
              expiresAt: session.expiresAt,
            }
          : undefined,
      });
    }
    if (!correctHost)
      return json(503, {
        error: "Full-page Facebook sign-in is unavailable for this deployment.",
      });
    if (action === "disconnect" && req.method === "POST") {
      if (req.headers.origin !== origin)
        return json(403, { error: "Invalid request origin." });
      res.setHeader("Set-Cookie", cookie(sessionCookie, "", 0));
      return json(200, { ok: true });
    }
    const callback = origin + "/api/facebook?action=callback";
    if (action === "start" && req.method === "GET") {
      const state = randomBytes(32).toString("base64url");
      const dialog = new URL(
        "https://www.facebook.com/" + version + "/dialog/oauth",
      );
      dialog.search = new URLSearchParams({
        client_id: appId,
        redirect_uri: callback,
        response_type: "code",
        scope: "public_profile",
        state,
        display: "page",
      }).toString();
      res.setHeader("Set-Cookie", cookie(stateCookie, state, 600));
      return redirect(dialog.href);
    }
    if (action !== "callback" || req.method !== "GET")
      return json(405, { error: "Unsupported request." });
    res.setHeader("Set-Cookie", cookie(stateCookie, "", 0));
    const state = url.searchParams.get("state") ?? "";
    const expected = readCookie(req, stateCookie);
    if (!/^[A-Za-z0-9_-]{43}$/.test(state) || !same(state, expected))
      return redirect(accountPath + "?facebook=expired");
    if (url.searchParams.has("error"))
      return redirect(accountPath + "?facebook=declined");
    const code = url.searchParams.get("code");
    if (!code || code.length > 4096)
      return redirect(accountPath + "?facebook=failed");
    try {
      const tokenRequest = new URL(
        "https://graph.facebook.com/" + version + "/oauth/access_token",
      );
      tokenRequest.search = new URLSearchParams({
        client_id: appId,
        client_secret: appSecret,
        redirect_uri: callback,
        code,
      }).toString();
      const tokenResponse = await request(tokenRequest, {
        signal: AbortSignal.timeout(10000),
        redirect: "error",
      });
      const token = (await tokenResponse.json()) as {
        access_token?: unknown;
        expires_in?: unknown;
      };
      if (
        !tokenResponse.ok ||
        typeof token.access_token !== "string" ||
        !token.access_token
      )
        return redirect(accountPath + "?facebook=failed");
      const profileUrl = new URL(
        "https://graph.facebook.com/" + version + "/me",
      );
      profileUrl.searchParams.set("fields", "id,name");
      profileUrl.searchParams.set(
        "appsecret_proof",
        createHmac("sha256", appSecret)
          .update(token.access_token)
          .digest("hex"),
      );
      const profileResponse = await request(profileUrl, {
        headers: { Authorization: "Bearer " + token.access_token },
        signal: AbortSignal.timeout(10000),
        redirect: "error",
      });
      const profile = (await profileResponse.json()) as Partial<Session>;
      if (
        !profileResponse.ok ||
        typeof profile.id !== "string" ||
        !/^\d{1,50}$/.test(profile.id) ||
        typeof profile.name !== "string" ||
        !profile.name.trim()
      )
        return redirect(accountPath + "?facebook=failed");
      const age = Math.min(
        3600,
        typeof token.expires_in === "number" && token.expires_in > 0
          ? Math.floor(token.expires_in)
          : 3600,
      );
      if (age < 1) return redirect(accountPath + "?facebook=failed");
      const value = encodeSession(
        {
          id: profile.id,
          name: profile.name.trim().slice(0, 160),
          expiresAt: Date.now() + age * 1000,
        },
        signingSecret,
      );
      res.setHeader("Set-Cookie", [
        cookie(stateCookie, "", 0),
        cookie(sessionCookie, value, age),
      ]);
      return redirect(accountPath + "?facebook=connected");
    } catch {
      return redirect(accountPath + "?facebook=failed");
    }
  };
}
export default createFacebookHandler();
