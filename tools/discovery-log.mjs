// Record a real discovery-and-call log, for the README, the submission text and network.html.
//
//   node tools/discovery-log.mjs          # local two-origin run, writes tools/discovery-log.txt
//
// The desk is opened against a second origin (the peer sites on the next port), so the
// manifest fetches, the CORS headers and the bridge frame are the cross-origin path, not a
// same-origin shortcut. Everything printed here is read back from the browser: the HTTP
// responses the page made, the network definition hash the desk computed, and the ledger
// entry the desk wrote when it asked the pharmacy.

import { spawn } from "node:child_process";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const ROOT = path.resolve(import.meta.dirname, "..");
const PORT = Number(process.env.PORT || 8180);
const PEER_PORT = PORT + 1;
const HOST = "127.0.0.1";
const BASE = `http://${HOST}:${PORT}`;
const PEER_BASE = `http://${HOST}:${PEER_PORT}`;

const serve = path.join(ROOT, "tools", "serve.mjs");
const servers = [PORT, PEER_PORT].map((port) =>
  spawn(process.execPath, [serve, ROOT, "--port", String(port), "--host", HOST], { stdio: ["ignore", "ignore", "pipe"] })
);
const wait = async (url) => {
  for (let i = 0; i < 60; i += 1) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`server did not answer: ${url}`);
};

const rows = [];
const pad = (value, width) => String(value).padEnd(width);

try {
  await wait(`${BASE}/index.html`);
  await wait(`${PEER_BASE}/pharmacy/agent-manifest.json`);
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: "Asia/Seoul", locale: "en-GB" });
  const page = await context.newPage();
  const http = [];
  page.on("response", async (response) => {
    const url = response.url();
    if (!url.startsWith(PEER_BASE) && !url.startsWith(`${BASE}/.well-known`)) return;
    http.push({
      url: url.replace(PEER_BASE, "PEER").replace(BASE, "DESK"),
      status: response.status(),
      type: response.headers()["content-type"] || "",
      cors: response.headers()["access-control-allow-origin"] || "(none)",
      bytes: Number(response.headers()["content-length"] || 0),
    });
  });

  // 1. What each origin publishes, read the way a stranger would read it.
  const origins = [
    { label: "hearth (desk)", root: BASE, dir: "", network: "hearth_desk" },
    { label: "clinic", root: PEER_BASE, dir: "/clinic", network: "clinic_desk" },
    { label: "pharmacy", root: PEER_BASE, dir: "/pharmacy", network: "pharmacy_desk" },
    { label: "insurer", root: PEER_BASE, dir: "/insurer", network: "insurer_desk" },
  ];
  const discovery = [];
  for (const origin of origins) {
    const wellKnown = await fetch(`${origin.root}${origin.dir}/.well-known/nsdeploy.json`);
    const wellKnownBody = await wellKnown.json().catch(() => ({}));
    const manifestResponse = await fetch(`${origin.root}${origin.dir}/agent-manifest.json`);
    const manifest = await manifestResponse.json();
    const entry = (manifest.networks || []).find((network) => network.name === origin.network) || {};
    const networkResponse = await fetch(new URL(entry.hocon, `${origin.root}${origin.dir}/`).href);
    const networkText = await networkResponse.text();
    const network = JSON.parse(networkText);
    const bytes = new TextEncoder().encode(networkText);
    const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
    discovery.push({
      origin: origin.label,
      well_known: wellKnown.status,
      export: (wellKnownBody.exports || []).map((item) => item.network).join(", ") || "(none)",
      manifest: manifestResponse.status,
      cors: manifestResponse.headers.get("access-control-allow-origin") || "(none)",
      network: origin.network,
      front_man: entry.front_man,
      agents: (network.tools || []).length,
      definition_hash: hash.slice(0, 12),
    });
  }

  // 2. A real call: the desk asks the pharmacy on its own origin.
  await page.goto(`${BASE}/?probe=1&peers=${HOST}:${PEER_PORT}`, { waitUntil: "networkidle" });
  await page.waitForSelector(".card");
  const started = Date.now();
  await page.click('[data-ask="card-1"]');
  await page.waitForSelector("#consent-dialog[open]");
  const consent = (await page.textContent("#consent-body")).replace(/\s+/g, " ").trim();
  await page.click('#consent-body button[value="allow"]');
  await page.waitForSelector('[data-card="card-1"] .peer-answer:not(.peer-error)', { timeout: 20000 });
  const elapsed = Date.now() - started;
  const answerText = (await page.textContent('[data-card="card-1"] .peer-answer')).replace(/\s+/g, " ").trim();
  const ledger = await page.evaluate(() => JSON.parse(localStorage.getItem("hearth.sly.ledger.v1") || "[]").slice(-1)[0]);
  await browser.close();

  const lines = [];
  lines.push("Hearth — discovery and call log (real run, two origins)");
  lines.push(`captured ${new Date().toISOString()} · desk ${BASE} · peers ${PEER_BASE}`);
  lines.push("");
  lines.push("1. What each origin publishes, read without any prior knowledge");
  lines.push(`${pad("origin", 13)} ${pad(".well-known", 11)} ${pad("manifest", 9)} ${pad("CORS", 4)} ${pad("network", 14)} ${pad("front agent", 14)} ${pad("tools", 5)} definition sha256`);
  for (const row of discovery) {
    lines.push(
      `${pad(row.origin, 13)} ${pad(`HTTP ${row.well_known}`, 11)} ${pad(`HTTP ${row.manifest}`, 9)} ${pad(row.cors, 4)} ${pad(row.network, 14)} ${pad(row.front_man, 14)} ${pad(row.agents, 5)} ${row.definition_hash}…`
    );
  }
  lines.push("");
  lines.push("2. HTTP the desk actually made while asking the pharmacy");
  for (const entry of http) lines.push(`  GET ${entry.url} → HTTP ${entry.status} · ${entry.type} · CORS ${entry.cors}`);
  lines.push("");
  lines.push("3. The exchange, as the desk recorded it");
  lines.push(`  consent shown: ${consent.slice(0, 240)}…`);
  lines.push(`  request sent:  ${ledger?.request || "(none)"}`);
  lines.push(`  body sent:     ${JSON.stringify(ledger?.payload || {})}`);
  lines.push(`  withheld:      ${(ledger?.withheld || []).join(", ")}`);
  lines.push(`  answered by:   ${ledger?.network} on ${ledger?.origin}`);
  lines.push(`  definition:    sha256 ${ledger?.definition_hash || "(none)"}`);
  lines.push(`  answer:        ${JSON.stringify(ledger?.response || {})}`);
  lines.push(`  answer hash:   sha256 ${ledger?.answer_hash || "(none)"}`);
  lines.push(`  round trip:    ${elapsed} ms from the click to the rendered answer (consent card included)`);
  lines.push("");
  lines.push("4. The same answer text the card shows");
  lines.push(`  ${answerText}`);
  lines.push("");
  const text = lines.join("\n");
  await writeFile(path.join(ROOT, "tools", "discovery-log.txt"), text + "\n", "utf8");
  process.stdout.write(text + "\n");
} catch (error) {
  console.error("discovery log failed:", error);
  process.exitCode = 1;
} finally {
  for (const child of servers) child.kill();
}
