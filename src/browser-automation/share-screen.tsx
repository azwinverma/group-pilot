import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ExternalLink, Share2 } from "lucide-react";
import { db } from "../data";
import {
  action,
  Button,
  Card,
  Empty,
  Field,
  LinkButton,
  Pill,
  Title,
  useApp,
  useRows,
} from "../ui";
import { launchBrowserRun } from "./queue";
import { facebookShareSource, shareCaption } from "./share-source";

export function SharePost() {
  const ws = useApp((state) => state.ws);
  const navigate = useNavigate();
  const [name, setName] = useState(""),
    [source, setSource] = useState(""),
    [intro, setIntro] = useState(""),
    [schedule, setSchedule] = useState("");
  const [selection, setSelection] = useState<string[]>([]),
    [search, setSearch] = useState(""),
    [busy, setBusy] = useState(false);
  const groups = useRows(db.browserDestinations).filter(
    (group) => group.kind === "facebook" && group.enabled !== false,
  );
  const visible = groups.filter((group) =>
    (group.name + " " + group.url + " " + (group.tags ?? ""))
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  const selected = groups.filter((group) => selection.includes(group.id));
  let preview = "";
  try {
    preview = facebookShareSource(source);
  } catch {
    /* Details are validated when preparing the campaign. */
  }
  const launch = () =>
    void action(async () => {
      setBusy(true);
      try {
        if (!navigator.locks)
          throw Error("Open GroupPilot in a modern browser on HTTPS.");
        const canonical = facebookShareSource(source);
        const id = await launchBrowserRun(
          ws,
          {
            name,
            text: shareCaption(canonical, intro),
            shareSource: canonical,
            tags: "Existing Facebook post",
            scheduled: schedule ? new Date(schedule).getTime() : undefined,
          },
          selected.map((group) => group.url),
          location.origin,
        );
        navigate(
          "/app/browser-automation?mode=live&campaign=" +
            encodeURIComponent(id),
        );
      } finally {
        setBusy(false);
      }
    }, "Sharing campaign prepared");
  return (
    <>
      <Title
        title="Share Post"
        sub="Prepare a Facebook sharing handoff for your saved groups."
        actions={
          <LinkButton secondary to="/app/accounts">
            Manage Facebook groups
          </LinkButton>
        }
      />
      <div className="grid two">
        <Card>
          <form
            className="form"
            onSubmit={(event) => {
              event.preventDefault();
              launch();
            }}
          >
            <Field label="Campaign name">
              <input
                required
                maxLength={120}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Community update"
              />
            </Field>
            <Field label="Facebook post, reel, or video URL">
              <input
                required
                type="url"
                value={source}
                maxLength={2048}
                onChange={(event) => setSource(event.target.value)}
                placeholder="https://www.facebook.com/.../posts/..."
              />
            </Field>
            {source && !preview && (
              <p className="error">
                Enter a direct Facebook post, reel, or video link.
              </p>
            )}
            {preview && (
              <a
                className="button secondary"
                href={preview}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink size={16} /> Open original on Facebook
              </a>
            )}
            <Field label="Introduction (optional)">
              <textarea
                aria-label="Introduction (optional)"
                rows={4}
                maxLength={5000}
                value={intro}
                onChange={(event) => setIntro(event.target.value)}
              />
            </Field>
            <Field label="Prepare later (optional)">
              <input
                type="datetime-local"
                value={schedule}
                onChange={(event) => setSchedule(event.target.value)}
              />
            </Field>
            <Button
              disabled={busy || !selected.length || !preview || !name.trim()}
            >
              <Share2 size={16} />{" "}
              {schedule
                ? "Schedule sharing handoff"
                : "Prepare sharing campaign"}
            </Button>
          </form>
        </Card>
        <Card>
          <div className="row spread wrap">
            <h2>Target groups</h2>
            <Pill>{selected.length + " selected"}</Pill>
          </div>
          {!groups.length ? (
            <Empty title="Add a Facebook group to get started">
              <LinkButton secondary to="/app/accounts">
                Add Facebook group
              </LinkButton>
            </Empty>
          ) : (
            <>
              <div className="actions">
                <input
                  aria-label="Search saved groups"
                  placeholder="Search groups"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
                <Button
                  className="secondary"
                  disabled={!visible.length}
                  onClick={() =>
                    setSelection((ids) => [
                      ...new Set([...ids, ...visible.map((group) => group.id)]),
                    ])
                  }
                >
                  Select visible groups
                </Button>
                <Button
                  className="secondary"
                  disabled={!selection.length}
                  onClick={() => setSelection([])}
                >
                  Clear selection
                </Button>
              </div>
              {visible.length ? (
                visible.map((group) => (
                  <div className="list-row" key={group.id}>
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={selection.includes(group.id)}
                        onChange={(event) => {
                          const checked = event.currentTarget.checked;
                          setSelection((ids) =>
                            checked
                              ? [...ids, group.id]
                              : ids.filter((id) => id !== group.id),
                          );
                        }}
                      />
                      <span>
                        <strong>{group.name}</strong>
                        <small>{group.url}</small>
                      </span>
                    </label>
                  </div>
                ))
              ) : (
                <Empty title="No groups match this search" />
              )}
            </>
          )}
        </Card>
      </div>
      <Card>
        <h2>Share in Facebook</h2>
        <p>
          Each target provides a link to the original and to the selected group.
          Use Facebook’s native Share option where available. Otherwise, create
          a group post containing the copied introduction and link. Record the
          outcome once the post is visible.
        </p>
      </Card>
    </>
  );
}
