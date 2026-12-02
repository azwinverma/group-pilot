import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const output = await mkdtemp(join(tmpdir(), "grouppilot-companion-"));
process.env.GROUPPILOT_APPROVED_ORIGIN ||= "https://group-pilot-al.vercel.app";
process.env.GROUPPILOT_COMPANION_OUTPUT = output;
process.env.GROUPPILOT_COMPANION_ZIP = "dist/grouppilot-companion.zip";
try {
  await import("./build-companion.mjs");
} finally {
  await rm(output, { recursive: true, force: true });
}
