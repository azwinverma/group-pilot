import { useEffect, useRef, useState } from "react";
import { Facebook, Plus } from "lucide-react";
import { create } from "zustand";
import { db } from "./data";
import {
  action,
  Button,
  Card,
  Field,
  LinkButton,
  Modal,
  Pill,
  useApp,
  useRows,
} from "./ui";
import { destination } from "./browser-automation/model";
import {
  disconnectFacebook,
  facebookConfigured,
  loadFacebook,
  signInFacebook,
} from "./facebook-login";

type Session = Awaited<ReturnType<typeof signInFacebook>>;
type SDK = Awaited<ReturnType<typeof loadFacebook>>;
const useFacebook = create<{
  session?: Session;
  setSession: (session?: Session) => void;
}>((set) => ({ setSession: (session) => set({ session }) }));

export function FacebookAccount() {
  const ws = useApp((state) => state.ws);
  const groups = useRows(db.browserDestinations).filter(
    (item) => item.kind === "facebook",
  );
  const { session, setSession } = useFacebook();
  const [sdk, setSdk] = useState<SDK>(),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<"popup" | "profile">();
  const attempt = useRef<AbortController | null>(null);
  useEffect(() => () => attempt.current?.abort(), []);
  const [adding, setAdding] = useState(false),
    [name, setName] = useState(""),
    [url, setUrl] = useState("");
  const load = () => {
    setLoading(true);
    setError("");
    void loadFacebook()
      .then(setSdk)
      .catch((err) =>
        setError(
          err instanceof Error ? err.message : "Facebook Login is unavailable.",
        ),
      )
      .finally(() => setLoading(false));
  };
  useEffect(() => {
    if (facebookConfigured && location.protocol === "https:") load();
  }, []);
  useEffect(() => {
    if (!session) return;
    const expire = () => {
      if (session.expiresAt <= Date.now()) setSession(undefined);
    };
    expire();
    const timer = setInterval(expire, 15000);
    window.addEventListener("focus", expire);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", expire);
    };
  }, [session, setSession]);
  const login = () => {
    if (!sdk) return;
    setError("");
    setBusy(true);
    const controller = new AbortController();
    attempt.current = controller;
    setPhase("popup");
    void signInFacebook(sdk, {
      signal: controller.signal,
      onVerify: () => setPhase("profile"),
    })
      .then((result) => {
        if (!controller.signal.aborted) setSession(result);
      })
      .catch((err) => {
        if (!controller.signal.aborted)
          setError(
            err instanceof Error ? err.message : "Facebook Login failed.",
          );
      })
      .finally(() => {
        if (attempt.current !== controller) return;
        attempt.current = null;
        setPhase(undefined);
        setBusy(false);
      });
  };
  const add = () =>
    void action(async () => {
      const item = destination(url, location.origin);
      if (item.kind !== "facebook")
        throw Error(
          "Enter a Facebook group URL, such as https://www.facebook.com/groups/your-group/.",
        );
      if (name.trim().length > 120)
        throw Error("Use a group name with at most 120 characters.");
      const key = ws + "|" + item.url;
      await db.transaction("rw", db.browserDestinations, async () => {
        if (await db.browserDestinations.get(key))
          throw Error("This group is already saved in your workspace.");
        await db.browserDestinations.add({
          ...item,
          id: key,
          ws,
          name: name.trim() || item.name,
          selected: true,
        });
      });
      setAdding(false);
      setName("");
      setUrl("");
    }, "Facebook group added");
  return (
    <>
      <Card className="account-card">
        <div className="row spread wrap">
          <span className="social-icon">
            <Facebook size={26} />
          </span>
          <Pill>
            {session
              ? "Facebook account verified"
              : facebookConfigured
                ? "Disconnected"
                : "Setup required"}
          </Pill>
        </div>
        <h2>Facebook account</h2>
        <p>
          {session
            ? "Signed in as " + session.profile.name + "."
            : "Verify your identity using Facebook Login."}{" "}
          Group publishing is completed in Facebook using your signed-in browser
          session.
        </p>
        {!facebookConfigured && (
          <p className="notice">
            Live sign-in needs a Meta App ID configured on the deployment. You
            can add group URLs now.
          </p>
        )}
        {facebookConfigured && location.protocol !== "https:" && (
          <p className="notice">
            Open the HTTPS deployment for Facebook Login.
          </p>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {phase === "popup" && (
          <p role="status">
            Finish signing in in the Facebook pop-up. If it did not open, allow
            pop-ups for this site and retry.
          </p>
        )}
        {phase === "profile" && (
          <p role="status">
            Facebook returned an authorization response. Checking your public
            profile.
          </p>
        )}
        <div className="actions">
          {session ? (
            <Button
              className="secondary"
              disabled={busy || !sdk}
              onClick={() => {
                if (!sdk) return;
                setBusy(true);
                setError("");
                void disconnectFacebook(sdk)
                  .then(() => setSession(undefined))
                  .catch((err) =>
                    setError(
                      err instanceof Error ? err.message : "Disconnect failed.",
                    ),
                  )
                  .finally(() => setBusy(false));
              }}
            >
              Disconnect Facebook
            </Button>
          ) : (
            <Button disabled={!sdk || busy} onClick={login}>
              <Facebook size={16} />
              {busy
                ? phase === "popup"
                  ? "Waiting for Facebook…"
                  : "Verifying Facebook account…"
                : loading
                  ? "Loading Facebook Login…"
                  : "Connect Facebook account"}
            </Button>
          )}
          {phase && (
            <Button
              className="secondary"
              onClick={() => attempt.current?.abort()}
            >
              Cancel sign-in
            </Button>
          )}
          {facebookConfigured && !sdk && error && (
            <Button className="secondary" onClick={load}>
              Retry loading
            </Button>
          )}
          <a
            className="button secondary"
            href="https://www.facebook.com/"
            target="_blank"
            rel="noopener noreferrer"
          >
            Open Facebook
          </a>
        </div>
      </Card>
      <Card>
        <div className="row spread wrap">
          <div>
            <h2>Facebook groups</h2>
            <p>Save the URLs of groups you plan to post in.</p>
          </div>
          <Button onClick={() => setAdding(true)}>
            <Plus size={16} /> Add Facebook group
          </Button>
        </div>
        {groups.map((group) => (
          <div className="list-row" key={group.id}>
            <div>
              <strong>{group.name}</strong>
              <small>{group.url}</small>
            </div>
            <a
              className="button secondary"
              href={group.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open group
            </a>
          </div>
        ))}
        <div className="actions">
          <LinkButton to="/app/browser-automation?mode=live" secondary>
            Manage groups and create a live handoff
          </LinkButton>
        </div>
      </Card>
      {adding && (
        <Modal title="Add Facebook group" close={() => setAdding(false)}>
          <form
            className="form"
            onSubmit={(event) => {
              event.preventDefault();
              add();
            }}
          >
            <Field label="Group URL">
              <input
                required
                type="url"
                placeholder="https://www.facebook.com/groups/your-group/"
                value={url}
                onChange={(event) => setUrl(event.target.value)}
              />
            </Field>
            <Field label="Group name (optional)">
              <input
                maxLength={120}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
            <Button type="submit">Save Facebook group</Button>
          </form>
        </Modal>
      )}
    </>
  );
}
