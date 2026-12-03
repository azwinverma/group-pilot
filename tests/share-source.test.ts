import assert from "node:assert/strict";
import { test } from "node:test";
import {
  facebookShareSource,
  shareCaption,
} from "../src/browser-automation/share-source";

test("normalizes Facebook post, video, and share URLs", () => {
  assert.equal(
    facebookShareSource(
      "https://m.facebook.com/groups/123/posts/456?ref=share#tracking",
    ),
    "https://www.facebook.com/groups/123/posts/456/",
  );
  assert.equal(
    facebookShareSource("https://www.facebook.com/watch/?v=123&ref=share"),
    "https://www.facebook.com/watch/?v=123",
  );
  assert.equal(
    facebookShareSource("https://www.facebook.com/share/r/ABC123/?tracking=1"),
    "https://www.facebook.com/share/r/ABC123/",
  );
  assert.equal(
    facebookShareSource("https://fb.watch/ABC123/?token=x"),
    "https://fb.watch/ABC123/",
  );
  assert.equal(
    shareCaption("https://www.facebook.com/reel/123/", " Look at this "),
    "Look at this\n\nhttps://www.facebook.com/reel/123/",
  );
});

test("rejects group-only, lookalike, and redirect URLs", () => {
  for (const url of [
    "https://facebook.com.evil.example/reel/123",
    "https://www.facebook.com/groups/123/",
    "https://www.facebook.com/l.php?u=https://example.com",
    "https://name:pass@facebook.com/reel/123",
    "https://www.facebook.com/watch/",
  ])
    assert.throws(() => facebookShareSource(url), /direct Facebook/);
});
