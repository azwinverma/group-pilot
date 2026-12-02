import { mkdir, copyFile, writeFile } from "node:fs/promises";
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
const dir = "dist-companion";
await mkdir(dir, { recursive: true });
await Promise.all(
  ["worker.js", "popup.html", "popup.js", "popup.css"].map((file) =>
    copyFile("companion/" + file, dir + "/" + file),
  ),
);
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
      version: "1.2.0",
      description:
        "Connect the approved GroupPilot deployment with a capability-only browser handshake.",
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
