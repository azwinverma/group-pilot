import assert from "node:assert/strict";
import type { IncomingMessage, ServerResponse } from "node:http";
import { test } from "node:test";
import { createFacebookHandler } from "../api/facebook";

test("full-page sign-in verifies state and profile without sending tokens to the browser", async () => {
  const env = {
    FACEBOOK_APP_SECRET: "fixture-meta-secret-used-only-in-test",
    FACEBOOK_SESSION_SECRET: "fixture-session-secret-used-only-in-test",
  };
  const origin = "https://group-pilot-al.vercel.app";
  let calls = 0;
  const stub: typeof fetch = async (input, options) => {
    calls++;
    const url = new URL(String(input));
    assert.equal(url.hostname, "graph.facebook.com");
    if (url.pathname.endsWith("/oauth/access_token")) {
      assert.equal(url.searchParams.get("code"), "fixture-code");
      return Response.json({
        access_token: "token-kept-on-server",
        expires_in: 900,
      });
    }
    assert.equal(
      new Headers(options?.headers).get("authorization"),
      "Bearer token-kept-on-server",
    );
    return Response.json({ id: "12345", name: "Test Profile" });
  };
  const handler = createFacebookHandler(env, stub);
  const request = async (
    action: string,
    headers: Record<string, string> = {},
    method = "GET",
  ) => {
    const responseHeaders = new Headers();
    let body = "";
    const response = {
      statusCode: 200,
      setHeader(key: string, value: string | string[]) {
        responseHeaders.delete(key);
        for (const entry of Array.isArray(value) ? value : [value])
          responseHeaders.append(key, entry);
      },
      end(value?: string) {
        body = value ?? "";
      },
    };
    await handler(
      {
        url: "/api/facebook?action=" + action,
        headers: { host: new URL(origin).host, ...headers },
        method,
      } as IncomingMessage,
      response as unknown as ServerResponse,
    );
    return new Response(body, {
      status: response.statusCode,
      headers: responseHeaders,
    });
  };
  const start = await request("start");
  assert.equal(start.status, 303);
  const consent = new URL(start.headers.get("location")!);
  assert.equal(consent.origin, "https://www.facebook.com");
  assert.equal(
    consent.searchParams.get("redirect_uri"),
    origin + "/api/facebook?action=callback",
  );
  const state = consent.searchParams.get("state");
  const stateCookie = start.headers.get("set-cookie")!.split(";")[0];
  const invalid = await request("callback&code=fixture-code&state=" + state);
  assert.match(invalid.headers.get("location") ?? "", /expired/);
  assert.equal(calls, 0);
  const callback = await request("callback&code=fixture-code&state=" + state, {
    cookie: stateCookie,
  });
  assert.match(callback.headers.get("location") ?? "", /connected/);
  const session = callback.headers
    .getSetCookie()
    .find((cookie) => cookie.startsWith("__Host-gp-fb-session="))!;
  assert.match(session, /HttpOnly/);
  assert.ok(!session.includes("token-kept-on-server"));
  const status = await request("status", { cookie: session.split(";")[0] });
  assert.equal((await status.json()).session.profile.name, "Test Profile");
  assert.equal(
    (
      await request(
        "disconnect",
        { origin: "https://unrelated.example" },
        "POST",
      )
    ).status,
    403,
  );
  assert.equal((await request("disconnect", { origin }, "POST")).status, 200);
});
