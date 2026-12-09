// Point the four sites at the origin they will be hosted on, then rebuild.
//
//   node tools/set-origin.mjs https://changgi.github.io/hearth-agentic-web   # hosted
//   node tools/set-origin.mjs --local                                      # back to the two local ports
//
// The Hearth network names its three peers by full URL, and each manifest lists the origins
// it may contact, so hosting moves from two local origins to one hosted origin. This rewrites
// exactly those URLs (nothing else), then runs tools/build.sh so the published network files,
// discovery files and bridges match.

import { readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const LOCAL_DESK = "http://127.0.0.1:8080";
const LOCAL_PEERS = "http://127.0.0.1:8081";
const MARK = path.join(ROOT, "tools", "origin.txt");

const argument = process.argv[2];
if (!argument) {
  console.error("Usage: node tools/set-origin.mjs <https origin> | --local");
  process.exit(1);
}

const hosted = argument === "--local" ? null : argument.replace(/\/$/, "");
const previous = (await readFile(MARK, "utf8").catch(() => "")).trim() || null;

// Each file names one base: the desk's manifest names the peers, the clinic names the desk.
const plan = [
  { file: "hearth_desk.hocon", local: LOCAL_PEERS },
  { file: "agent-manifest.json", local: LOCAL_PEERS },
  { file: "clinic/clinic_desk.hocon", local: LOCAL_DESK },
  { file: "clinic/agent-manifest.json", local: LOCAL_DESK },
];

for (const { file, local } of plan) {
  const full = path.join(ROOT, file);
  let text = await readFile(full, "utf8");
  const from = hosted ? local : previous || hosted;
  const to = hosted || local;
  if (from) text = text.replaceAll(from, to);
  await writeFile(full, text, "utf8");
  console.log(`rewrote ${file}`);
}

await writeFile(MARK, (hosted || "") + "\n", "utf8");
execFileSync("sh", [path.join(ROOT, "tools", "build.sh")], { stdio: "inherit", env: process.env });
console.log(hosted ? `\nThe four sites now name ${hosted}.` : "\nThe four sites now name the two local ports again.");
