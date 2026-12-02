import { zipSync } from "fflate";
import { db } from "../data";
import { download } from "../ui";
import { runImages, type Run, type Target } from "./model";

const safeName = (name: string, fallback: string) =>
  name
    .split(/[\\/]/)
    .at(-1)
    ?.replace(/[\x00-\x1f\x7f]/g, "")
    .trim()
    .slice(0, 180) || fallback;

export async function handoffDownload(
  name: string,
  files: { name: string; blob: Blob }[],
) {
  if (!files.length) return;
  if (files.length === 1) {
    download(safeName(files[0].name, "campaign-image"), files[0].blob);
    return;
  }
  const archive = await Promise.all(
    files.map(
      async (file, index) =>
        [
          String(index + 1).padStart(2, "0") +
            "-" +
            safeName(file.name, "campaign-image"),
          new Uint8Array(await file.blob.arrayBuffer()),
        ] as const,
    ),
  );
  const zipped = zipSync(Object.fromEntries(archive), { level: 0 });
  download(
    safeName(name, "campaign") + "-images.zip",
    new Blob([Uint8Array.from(zipped)], { type: "application/zip" }),
  );
}

export async function prepareHandoff(
  run: Run,
  target: Target,
  reuseAttachments = false,
) {
  const clipboard = navigator.clipboard
    ? navigator.clipboard.writeText(run.text)
    : Promise.reject(Error("Clipboard access unavailable."));
  const keys = reuseAttachments ? [] : runImages(run);
  const attachments = (async () => {
    const files = await db.mediaAssets.bulkGet(keys);
    if (files.some((file) => !file || file.ws !== run.ws))
      throw Error("One or more campaign attachments are unavailable.");
    await handoffDownload(
      run.name,
      files.flatMap((file) => (file ? [file] : [])),
    );
  })();
  const [textResult, fileResult] = await Promise.allSettled([
    clipboard,
    attachments,
  ]);
  const notes = [
    ...(reuseAttachments && runImages(run).length
      ? ["Use the previously requested campaign images."]
      : []),
    textResult.status === "fulfilled"
      ? "Description copied."
      : "Clipboard copy failed. Use Copy description.",
    ...(keys.length
      ? [
          fileResult.status === "fulfilled"
            ? "Attachment download requested."
            : "Attachment download failed. Use the individual download buttons.",
        ]
      : []),
  ];
  const detail = notes.join(" ");
  await db.transaction("rw", db.browserTargets, async () => {
    const latest = await db.browserTargets.get(target.id);
    if (
      latest?.ws === run.ws &&
      latest.run === run.id &&
      latest.state === "AWAITING_USER_ACTION"
    ) {
      await db.browserTargets.update(latest.id, {
        handoffPreparedAt: Date.now(),
        handoffAssetsRequested:
          latest.handoffAssetsRequested ||
          (keys.length > 0 && fileResult.status === "fulfilled"),
        history: [
          ...latest.history,
          {
            at: Date.now(),
            state: latest.state,
            detail: "Facebook handoff prepared. " + detail,
          },
        ],
      });
    }
  });
  if (textResult.status === "rejected" || fileResult.status === "rejected")
    throw Error(detail);
}
