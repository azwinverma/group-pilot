import assert from "node:assert/strict";
import { test } from "node:test";
import { verifyFacebookProfile } from "../src/facebook-login";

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
