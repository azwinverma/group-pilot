import { mkdir, copyFile, readFile, writeFile } from "node:fs/promises";
const raw = process.env.GROUPPILOT_APPROVED_ORIGIN;
if (!raw)
  throw Error(
    "Set GROUPPILOT_APPROVED_ORIGIN to the exact deployed app origin (or http://localhost:5173 for local testing).",
  );
const url = new URL(raw);
const local = url.protocol === "http:" && url.hostname === "localhost";
if (raw !== url.origin || (!local && (url.protocol !== "https:" || url.port)))
  throw Error(
    "Use an HTTPS origin without a port, or an HTTP localhost origin for testing.",
  );
const dir = process.env.GROUPPILOT_COMPANION_OUTPUT || "dist-companion";
await mkdir(dir, { recursive: true });
await Promise.all(
  ["worker.js", "popup.html", "popup.js", "popup.css", "draft-contract.js"].map(
    (file) => copyFile("companion/" + file, dir + "/" + file),
  ),
);
await copyFile("public/favicon.svg", dir + "/favicon.svg");
await copyFile("companion/popup.html", dir + "/sidepanel.html");
await writeFile(
  dir + "/approved-origin.js",
  "export const approvedOrigin = " + JSON.stringify(url.origin) + ";\n",
);
await writeFile(
  dir + "/manifest.json",
  JSON.stringify(
    {
      manifest_version: 3,
      name: "GroupPilot Browser Companion",
      version: "1.3.0",
      description:
        "Draft campaigns and set reminders from the GroupPilot Chrome companion.",
      minimum_chrome_version: "120",
      permissions: ["storage", "alarms", "sidePanel"],
      side_panel: { default_path: "sidepanel.html" },
      background: { service_worker: "worker.js", type: "module" },
      action: {
        default_title: "GroupPilot Browser Companion",
        default_popup: "popup.html",
      },
      externally_connectable: {
        matches: [url.protocol + "//" + url.hostname + "/*"],
      },
    },
    null,
    2,
  ) + "\n",
);

if (process.env.GROUPPILOT_COMPANION_ZIP) {
  const { zipSync } = await import("fflate");
  const names = [
    "manifest.json",
    "worker.js",
    "approved-origin.js",
    "draft-contract.js",
    "popup.html",
    "popup.js",
    "popup.css",
    "sidepanel.html",
    "favicon.svg",
  ];
  const entries = await Promise.all(
    names.map(async (file) => [
      file,
      new Uint8Array(await readFile(dir + "/" + file)),
    ]),
  );
  await writeFile(
    process.env.GROUPPILOT_COMPANION_ZIP,
    zipSync(Object.fromEntries(entries)),
  );
}
