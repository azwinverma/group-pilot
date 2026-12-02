import Dexie, { type EntityTable } from "dexie";
import {
  communities,
  moderationChannel,
  keyPattern,
  sandboxUrl,
  type CommunityKey,
} from "./model";

interface Post {
  id: string;
  community: CommunityKey;
  text: string;
  image?: File;
  images?: File[];
  outcome: "PUBLISHED" | "AWAITING_APPROVAL" | "FAILED";
  created: number;
}
const db = new Dexie("GroupPilotAutomationSandbox") as Dexie & {
  posts: EntityTable<Post, "id">;
};
db.version(1).stores({ posts: "id,community,outcome" });
const root = document.querySelector<HTMLElement>("#sandbox")!;
const params = new URLSearchParams(location.search);
const key = params.get("community") as CommunityKey | null;
const community = key && Object.hasOwn(communities, key) ? key : null;
const authKey = "grouppilot-sandbox-test-session-v1";
const receiptKey = params.get("receipt");
function receipt(post: Post) {
  root.replaceChildren();
  const outcome = document.createElement("p");
  outcome.dataset.testid = "receipt";
  outcome.dataset.outcome = post.outcome;
  outcome.dataset.receipt = post.id;
  outcome.textContent =
    post.outcome === "PUBLISHED"
      ? "Test post published"
      : post.outcome === "AWAITING_APPROVAL"
        ? "Test post is in moderation"
        : "Test community rejected this submission";
  root.append(outcome);
  const info = document.createElement("p");
  info.textContent =
    post.text +
    (post.images ?? (post.image ? [post.image] : []))
      .map((image) => " · Image: " + image.name)
      .join("");
  root.append(info);
  if (post.outcome === "AWAITING_APPROVAL") {
    const approve = document.createElement("button");
    approve.textContent = "Approve as test moderator";
    approve.addEventListener("click", async () => {
      await db.posts.update(post.id, { outcome: "PUBLISHED" });
      receipt({ ...post, outcome: "PUBLISHED" });
      if (typeof BroadcastChannel !== "undefined") {
        const channel = new BroadcastChannel(moderationChannel);
        channel.postMessage({ type: "moderation-updated", receipt: post.id });
        channel.close();
      }
    });
    root.append(approve);
  }
}
async function init() {
  if (sessionStorage.getItem(authKey) !== "authorized") {
    root.innerHTML =
      '<h2>Test sign-in</h2><p>Use the included fictional account to access the sandbox.</p><form><label>Test identity <input name="identity" required></label><button type="submit">Sign in to sandbox</button><p role="alert"></p></form>';
    const form = root.querySelector("form")!;
    form.onsubmit = (event) => {
      event.preventDefault();
      if (new FormData(form).get("identity") !== "GroupPilot Test Operator") {
        form.querySelector("p")!.textContent = "Use GroupPilot Test Operator.";
        return;
      }
      sessionStorage.setItem(authKey, "authorized");
      void init();
    };
    return;
  }
  if (receiptKey && community && keyPattern.test(receiptKey)) {
    const post = await db.posts.get(receiptKey);
    if (post?.community === community) {
      receipt(post);
      return;
    }
  }
  if (!community) {
    root.innerHTML =
      '<h2>Test communities</h2><nav data-testid="communities"></nav>';
    for (const [key, item] of Object.entries(communities)) {
      const link = document.createElement("a");
      link.dataset.community = key;
      link.textContent = item.name;
      link.href = sandboxUrl(location.origin, key as CommunityKey);
      root.querySelector("nav")!.append(link);
    }
    return;
  }
  root.innerHTML =
    '<h2></h2><form data-testid="composer"><label>Description<textarea name="description" required maxlength="6000" rows="5"></textarea></label><label>Image <input name="image" type="file" accept="image/*" multiple></label><input type="hidden" name="request"><button type="submit">Submit test post</button><p role="alert"></p></form>';
  root.querySelector("h2")!.textContent = communities[community].name;
  const form = root.querySelector("form")!;
  form.onsubmit = async (event) => {
    event.preventDefault();
    const fields = new FormData(form),
      text = String(fields.get("description")).trim();
    const images = fields
      .getAll("image")
      .filter(
        (entry): entry is File => entry instanceof File && entry.size > 0,
      );
    const id = String(fields.get("request") || crypto.randomUUID());
    const message = form.querySelector("p")!;
    if (
      !text ||
      !keyPattern.test(id) ||
      images.length > 8 ||
      images.some(
        (image) =>
          !image.type.startsWith("image/") || image.size > 20 * 1024 * 1024,
      )
    ) {
      message.textContent =
        "Enter a description and use a supported image under 20 MB.";
      return;
    }
    const button = form.querySelector("button")!;
    button.disabled = true;
    try {
      await db.transaction("rw", db.posts, async () => {
        const existing = await db.posts.get(id);
        if (existing && existing.community !== community)
          throw Error("Request already belongs to another community.");
        if (!existing)
          await db.posts.add({
            id,
            community,
            text,
            images,
            outcome: communities[community].outcome,
            created: Date.now(),
          });
      });
      location.href =
        sandboxUrl(location.origin, community) +
        "&receipt=" +
        encodeURIComponent(id);
    } catch {
      message.textContent = "The sandbox could not save this post.";
      button.disabled = false;
    }
  };
}
void init().catch(() => {
  root.textContent = "The sandbox database is unavailable.";
});
