import assert from "node:assert/strict";
import { test } from "node:test";
import { signInFacebook, verifyFacebookProfile } from "../src/facebook-login";

test("Facebook connection requires a matching profile from an authorized SDK response", () => {
  assert.deepEqual(
    verifyFacebookProfile(
      { status: "connected", authResponse: { userID: "123" } },
      { id: "123", name: " Meta Test " },
    ),
    { id: "123", name: "Meta Test" },
  );
  assert.throws(
    () =>
      verifyFacebookProfile(
        { status: "not_authorized" },
        { id: "123", name: "Fake" },
      ),
    /authorization/,
  );
  assert.throws(
    () =>
      verifyFacebookProfile(
        { status: "connected", authResponse: { userID: "123" } },
        { id: "456", name: "Other" },
      ),
    /verified account/,
  );
  assert.throws(
    () =>
      verifyFacebookProfile(
        { status: "connected", authResponse: { userID: "123" } },
        { id: "123", name: "", error: { message: "Unavailable" } },
      ),
    /verified account/,
  );
});

test("an unanswered Facebook dialog times out and can be retried", async () => {
  const silent = { init() {}, login() {}, api() {} };
  await assert.rejects(
    signInFacebook(silent, { loginTimeout: 5 }),
    /did not respond/,
  );
  const working = {
    ...silent,
    login: (
      callback: (response: {
        status: string;
        authResponse: { userID: string };
      }) => void,
    ) => callback({ status: "connected", authResponse: { userID: "123" } }),
    api: (
      _path: string,
      _method: "get" | "delete",
      _params: Record<string, string>,
      callback: (response: { id: string; name: string }) => void,
    ) => callback({ id: "123", name: "Verified account" }),
  };
  assert.equal(
    (await signInFacebook(working)).profile.name,
    "Verified account",
  );
  await assert.rejects(
    signInFacebook({ ...working, api() {} }, { profileTimeout: 5 }),
    /profile request timed out/,
  );
});

test("cancelling sign-in ignores a later SDK response", async () => {
  const controller = new AbortController();
  let finish:
    | ((result: { status: string; authResponse: { userID: string } }) => void)
    | undefined;
  let profileRequests = 0;
  const attempt = signInFacebook(
    {
      init() {},
      login(callback) {
        finish = callback;
      },
      api() {
        profileRequests++;
      },
    },
    { signal: controller.signal },
  );
  controller.abort();
  await assert.rejects(attempt, { name: "AbortError" });
  finish?.({ status: "connected", authResponse: { userID: "123" } });
  assert.equal(profileRequests, 0);
});
