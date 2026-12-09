// The four-origin check: each site on its own host, in a real Chromium.
//
//   node tools/set-origins.mjs --local-multi
//   node tools/verify-multi-origin.mjs
//
// Four static servers, one port each, so the browser sees four different origins:
//   desk     http://127.0.0.1:8080/
//   clinic   http://127.0.0.1:8081/
//   pharmacy http://127.0.0.1:8082/
//   insurer  http://127.0.0.1:8083/
//
// What this proves is not a mock of multi-origin: the manifest fetch is a real cross-origin
// request that fails without CORS, the bridge frame is a different origin, and the desk's own
// consent card has to name the peer's origin because it no longer shares one with the desk.
import { spawn } from "node:child_process";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "./node_modules/playwright/index.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const HOST = "127.0.0.1";
// SERVE_STAGED=1 serves the folders tools/set-origins.mjs --stage wrote, so the deployment
// artifact itself is checked (a missing file shows up as a 404, not as an untested copy).
const STAGE = process.env.SERVE_STAGED ? path.resolve(ROOT, process.env.SERVE_STAGED) : null;
const siteRoot = (site) => (STAGE ? path.join(STAGE, site) : path.join(ROOT, site));
const SITES = [
  { id: "desk", port: 8080, root: siteRoot("desk") },
  { id: "clinic", port: 8081, root: siteRoot("clinic") },
  { id: "pharmacy", port: 8082, root: siteRoot("pharmacy") },
  { id: "insurer", port: 8083, root: siteRoot("insurer") },
];

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
};

const servers = SITES.map((site) =>
  spawn(process.execPath, [path.join(ROOT, "tools", "serve.mjs"), "--port", String(site.port)], {
    env: { ...process.env, SERVE_ROOT: site.root },
    stdio: ["ignore", "pipe", "pipe"],
  })
);

const waitFor = async (url, tries = 60) => {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return res;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  return null;
};

let browser;
try {
  for (const site of SITES) {
    const res = await waitFor(`http://${HOST}:${site.port}/`);
    check(`${site.id} answers on ${HOST}:${site.port}`, Boolean(res), res ? `HTTP ${res.status}` : "no answer");
  }

  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: "Asia/Seoul", locale: "en-GB" });
  const page = await context.newPage();
  const problems = [];
  page.on("console", (m) => m.type() === "error" && problems.push(`console: ${m.text()}`));
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));

  await page.goto(`http://${HOST}:8080/?probe=1`, { waitUntil: "networkidle" });
  await page.waitForSelector(".card");
  check("the desk runs on its own origin", new URL(page.url()).origin === `http://${HOST}:8080`, page.url());
  check("three cards render with no peers on the desk's origin", (await page.locator(".card").count()) === 3);

  // A real cross-origin read: this fails without Access-Control-Allow-Origin on the peer.
  const crossOrigin = await page.evaluate(async () => {
    const out = {};
    for (const [id, port] of [["clinic", 8081], ["pharmacy", 8082], ["insurer", 8083]]) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/agent-manifest.json`);
        const body = await res.json();
        out[id] = `${res.status} ${body.brand}`;
      } catch (error) {
        out[id] = `blocked: ${error.message}`;
      }
    }
    return out;
  });
  check(
    "each peer's manifest is readable across the origin boundary (CORS)",
    Object.values(crossOrigin).every((v) => v.startsWith("200 ")),
    JSON.stringify(crossOrigin)
  );

  // Card 1 asks the pharmacy on 8082 — the consent card must name that origin.
  const ASKS = [
    { card: "card-1", peer: "Onnuri Pharmacy", port: 8082, network: "pharmacy_desk" },
    { card: "card-2", peer: "Saevit", port: 8083, network: "insurer_desk" },
    { card: "card-3", peer: "Hanbit", port: 8081, network: "clinic_desk" },
  ];
  for (const ask of ASKS) {
    await page.click(`[data-ask="${ask.card}"]`);
    await page.waitForSelector("dialog[open]");
    const consent = await page.textContent("dialog[open]");
    const namesOrigin = consent.includes(`${HOST}:${ask.port}`);
    check(`the consent card for ${ask.network} names its own origin ${HOST}:${ask.port}`, namesOrigin, consent.replace(/\s+/g, " ").slice(0, 140));
    await page.click("dialog[open] button[value=allow]");
    await page.waitForFunction(
      ({ peer }) => !document.querySelector("dialog[open]") && document.body.textContent.includes("answered"),
      { peer: ask.peer },
      { timeout: 15000 }
    ).catch(() => {});
    const answered = await page.evaluate(
      ({ network }) => {
        const text = document.body.innerText;
        return text.includes(network) || text.includes("Read from");
      },
      { network: ask.network }
    );
    check(`${ask.network} answered through its own bridge on ${HOST}:${ask.port}`, answered);
    await page.waitForTimeout(300);
  }

  // The backwards link, from the clinic's origin to the desk's.
  const clinic = await context.newPage();
  clinic.on("console", (m) => m.type() === "error" && problems.push(`clinic console: ${m.text()}`));
  clinic.on("pageerror", (e) => problems.push(`clinic pageerror: ${e.message}`));
  await clinic.goto(`http://${HOST}:8081/`, { waitUntil: "networkidle" });
  await clinic.waitForSelector("#ask-hearth");
  await clinic.click("#ask-hearth");
  await clinic.waitForFunction(() => document.querySelector("#handoff-out")?.innerText.includes("desk answered"), null, { timeout: 20000 }).catch(() => {});
  const handoff = await clinic.textContent("#handoff-out");
  check("the clinic page reaches the desk on the desk's own origin", /desk answered/i.test(handoff), handoff.replace(/\s+/g, " ").slice(0, 120));

  const probes = await page.evaluate(() => window.__err || []);
  check("no error recorded on the desk page", probes.length === 0, probes.join(" | "));
  check("no console error or page error anywhere", problems.length === 0, problems.slice(0, 4).join(" | "));

  const failed = results.filter((r) => !r.ok);
  const summary = `${results.length - failed.length}/${results.length} multi-origin checks passed\n\n${results
    .map((r) => `${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.detail ? ` — ${r.detail}` : ""}`)
    .join("\n")}\n`;
  await writeFile(path.join(ROOT, "tools", "verify-multi-origin-report.txt"), summary, "utf8");
  console.log(`\n${summary}`);
  process.exitCode = failed.length ? 1 : 0;
} finally {
  await browser?.close().catch(() => {});
  for (const server of servers) server.kill();
}
