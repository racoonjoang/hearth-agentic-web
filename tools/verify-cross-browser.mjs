// Cross-browser check of the reviewer's path on the four live origins.
//
//   BROWSER=firefox node tools/verify-cross-browser.mjs
//   BROWSER=webkit  node tools/verify-cross-browser.mjs
//   BROWSER=chromium node tools/verify-cross-browser.mjs
//
// The desk is on GitHub Pages and the three institutions on their own Netlify hosts, so every
// check below runs across a real origin boundary. It uses the same selectors as tools/verify.mjs
// and adds the two things this run is for: the key-settings panel on all four sites, and the
// reviewer's path in a non-Chromium engine.
//
// The run is split into short sections, each with its own page. WebKit in this container runs on
// WPE with software rendering and an occasional WebProcess crash; a section that loses its page
// starts over (at most three attempts) and the report says how many attempts it took.

import { mkdir, appendFile } from "node:fs/promises";
import path from "node:path";
import * as playwright from "playwright";

const ROOT = path.resolve(import.meta.dirname, "..");
const SHOTS = path.join(ROOT, "tools", "screens", "cross-browser");
const BROWSER = (process.env.BROWSER || "chromium").toLowerCase();
const DESK = process.env.DESK || "https://racoonjoang.github.io/hearth-agentic-web/";
const PEERS = {
  clinic: process.env.CLINIC || "https://hanbit-hearth.netlify.app/",
  pharmacy: process.env.PHARMACY || "https://onnuri-hearth.netlify.app/",
  insurer: process.env.INSURER || "https://saevit-hearth.netlify.app/",
};

const browserType = playwright[BROWSER];
if (!browserType) throw new Error(`Unknown BROWSER=${BROWSER}`);

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
};
const flat = (text) => (text || "").replace(/\s+/g, " ").trim();
// A screenshot is evidence, not a check: WebKit on WPE sometimes cannot snapshot, and that
// must not turn a passing path into a failed one.
const shot = async (page, file) => {
  try {
    await page.screenshot({ path: path.join(SHOTS, file) });
  } catch (error) {
    console.error(`screenshot ${file} unavailable: ${error.message.split("\n")[0]}`);
  }
};

const browser = await browserType.launch();
const problems = [];
const openPage = async (viewport) => {
  const context = await browser.newContext({ viewport, timezoneId: "Asia/Seoul", locale: "en-GB" });
  const page = await context.newPage();
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(`console: ${message.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  // The bridge frame is removed as soon as the read returns, so record every frame URL as it
  // is attached and navigated instead of reading page.frames() afterwards.
  const frames = [];
  page.on("framenavigated", (frame) => frames.push(frame.url()));
  page.on("frameattached", (frame) => frames.push(frame.url()));
  return { context, page, frames };
};

const sections = [];
const section = (name, fn) => sections.push({ name, fn });

// --- 1. the desk as read, and its key settings -------------------------------------------
section("desk read and settings", async ({ page }) => {
  await page.goto(`${DESK}?probe=1`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".card", { timeout: 60000 });
  check("desk: three cards render", (await page.locator(".card").count()) === 3, `${await page.locator(".card").count()} cards`);
  check(
    "desk: the fixed demo day is printed",
    flat(await page.textContent(".demo-day")) === "Demo day: 2026-12-09 (fixed)",
    flat(await page.textContent(".demo-day"))
  );
  check(
    "desk: 41 alerts against 3 decisions, 41 cells",
    flat(await page.textContent("#ba-before-num")) === "41" &&
      flat(await page.textContent("#ba-after-num")) === "3" &&
      (await page.locator("#ba-track span").count()) === 41
  );
  check("desk: a safety card is card 1", (await page.locator(".card").first().getAttribute("data-lane")) === "safety");
  check("desk: 38 alerts are folded with a reason", (await page.locator("#folded-list li").count()) === 38);
  check("desk: the reviewer's path has three links", (await page.locator(".path a").count()) === 3);

  // Two places a visitor can set a model: the desk's own optional panel and the runtime's
  // ⚙ panel inside the agent app. Both must be there, and the runtime's is the standard
  // LLM + key form.
  const deskPanel = page.locator("#model-panel");
  check("desk: model settings panel exists", (await deskPanel.count()) === 1);
  await deskPanel.locator("summary").click();
  check("desk: the panel offers an API key field", await page.locator("#model-key").isVisible());
  check(
    "desk: the panel names the router and the key",
    flat(await deskPanel.textContent()).includes("Router") && flat(await deskPanel.textContent()).includes("API key")
  );
  const deskRuntimeSettings = page.locator("#agent-app details.ns-settings");
  await deskRuntimeSettings.waitFor({ state: "attached", timeout: 30000 });
  check(
    "desk: the runtime mounts its AI model settings",
    (await deskRuntimeSettings.count()) === 1,
    flat(await deskRuntimeSettings.locator("summary").first().textContent())
  );
  if (!(await deskRuntimeSettings.evaluate((el) => el.open))) await deskRuntimeSettings.locator("summary").first().click();
  check("desk: the runtime settings panel takes an API key", (await page.locator("#agent-app #ns-key").count()) === 1);
  const badge = page.locator("#agent-app .ns-llmbadge");
  check(
    "desk: the keyless badge says the key is optional, not broken",
    (await badge.count()) === 0 || /API key required|MOCK LLM/.test(flat(await badge.first().textContent())),
    (await badge.count()) ? flat(await badge.first().textContent()) : "no badge"
  );
  const probeErrors = await page.evaluate(() => window.__err || []);
  check("desk: the page recorded no error", probeErrors.length === 0, probeErrors.join(" | "));
  await shot(page, `${BROWSER}-desk.png`);
});

// --- 2. a real cross-origin read through the peer's own bridge ----------------------------
section("desk peer read", async ({ page, frames }) => {
  await page.goto(`${DESK}?probe=1`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".card", { timeout: 60000 });
  await page.click('[data-ask="card-1"]');
  await page.waitForSelector("#consent-dialog[open]", { timeout: 30000 });
  const consent = flat(await page.textContent("#consent-body"));
  check(
    "desk: the consent card names Onnuri's own origin",
    consent.includes("Onnuri") && consent.includes("onnuri-hearth.netlify.app"),
    consent.slice(0, 180)
  );
  check("desk: the consent card lists what leaves and what is withheld", consent.includes("needs_escort") && consent.includes("Withheld"));
  await page.click('#consent-body button[value="allow"]');
  await page.waitForSelector('[data-card="card-1"] .peer-answer:not(.peer-error)', { timeout: 60000 });
  const answer = flat(await page.textContent('[data-card="card-1"] .peer-answer'));
  check("desk: the pharmacy answered through its origin frame", answer.includes("Review status") && answer.includes("In stock"), answer.slice(0, 140));
  check("desk: the answer names pharmacy_desk", answer.includes("pharmacy_desk"));
  check(
    "desk: the peer bridge ran in a frame on the peer's own host",
    frames.some((url) => url.startsWith("https://onnuri-hearth.netlify.app/bridge/action-bridge.html")),
    frames.filter((url) => url.includes("action-bridge")).join(" | ") || "no bridge frame seen"
  );
});

// --- 3. refusal, a real approval, undo, and the privacy drawer ----------------------------
section("desk refusal approve undo privacy", async ({ page }) => {
  await page.goto(`${DESK}?probe=1`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".card", { timeout: 60000 });
  await page.click('[data-approve="card-2"]');
  await page.waitForFunction(() => document.querySelector("#budget-note").textContent.includes("Saevit"), null, { timeout: 15000 });
  check("desk: approving without the insurer's answer is refused with a reason", true, flat(await page.textContent("#budget-note")).slice(0, 120));
  await page.click('[data-ask="card-2"]');
  await page.waitForSelector("#consent-dialog[open]", { timeout: 30000 });
  await page.click('#consent-body button[value="allow"]');
  await page.waitForSelector('[data-card="card-2"] .peer-answer:not(.peer-error)', { timeout: 60000 });
  await page.click('[data-approve="card-2"]');
  await page.waitForSelector("#approve-dialog[open]", { timeout: 30000 });
  check("desk: the approve dialog repeats the cost and the undo window", flat(await page.textContent("#approve-body")).includes("₩168,000"));
  await page.click('#approve-body button[value="confirm"]');
  await page.waitForSelector('[data-card="card-2"] .receipt-strip', { timeout: 30000 });
  const receipt = flat(await page.textContent('[data-card="card-2"] .receipt-strip'));
  check(
    "desk: the approval writes a hash receipt with undo",
    /receipt [0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}/.test(receipt) && receipt.includes("Undo"),
    receipt.slice(0, 100)
  );
  const beforeUndo = await page.locator("#receipt-list .receipt").count();
  await page.locator('#receipt-list button:has-text("Undo")').first().click();
  await page.waitForTimeout(800);
  check(
    "desk: undo writes a second, reversal receipt",
    (await page.locator("#receipt-list .receipt").count()) === beforeUndo + 1 &&
      (await page.locator("#receipt-list .receipt.reversal").count()) >= 1
  );
  const ledger = flat(await page.textContent("#ledger"));
  check("desk: the ledger names the withheld fields", ledger.includes("diagnosis_code") && ledger.includes("resident_registration_number"));
  check("desk: the field table marks the kept fields", (await page.locator(".badge.kept").count()) >= 5);
  await shot(page, `${BROWSER}-desk-receipt.png`);
});

// --- 4. the three institution pages, each with its own key settings ---------------------
for (const [name, url] of [
  ["clinic", PEERS.clinic],
  ["pharmacy", PEERS.pharmacy],
  ["insurer", PEERS.insurer],
]) {
  section(`${name} page and settings`, async ({ page }) => {
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("table.facts tr", { timeout: 45000 });
    check(`${name}: the page renders its record`, (await page.locator("table.facts tr").count()) >= 5, `${await page.locator("table.facts tr").count()} rows`);
    const settings = page.locator("#agent-app details.ns-settings");
    await settings.waitFor({ state: "attached", timeout: 30000 });
    if (!(await settings.evaluate((el) => el.open))) await settings.locator("summary").first().click();
    check(`${name}: the runtime AI model settings take an API key`, (await page.locator("#agent-app #ns-key").count()) === 1);
    const status = flat(await page.textContent("#assistant-status"));
    check(
      `${name}: the page says its chat needs a visitor's own key, not that the page is broken`,
      /needs your own model key|connected/i.test(status),
      status.slice(0, 120)
    );
    await shot(page, `${BROWSER}-${name}.png`);
  });
}

// --- 5. the backwards link: the clinic reads the family's desk ---------------------------
section("clinic handoff to desk", async ({ page, frames }) => {
  await page.goto(PEERS.clinic, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#ask-hearth", { timeout: 45000 });
  await page.click("#ask-hearth");
  await page.waitForSelector("#handoff-out dl", { timeout: 60000 });
  const handoff = flat(await page.textContent("#handoff-out"));
  check("clinic: the hospital page calls the family's desk and gets an answer", handoff.includes("Escort confirmed") && handoff.includes("Cards open"), handoff.slice(0, 140));
  check(
    "clinic: the desk's bridge ran in a frame on the desk's own host",
    frames.some((url) => url.startsWith("https://racoonjoang.github.io/hearth-agentic-web/bridge/action-bridge.html")),
    frames.filter((url) => url.includes("action-bridge")).join(" | ") || "no bridge frame seen"
  );
  await shot(page, `${BROWSER}-clinic-handoff.png`);
});

const MAX_ATTEMPTS = 3;
const notes = [];
await mkdir(SHOTS, { recursive: true });
for (const { name, fn } of sections) {
  let attempt = 0;
  while (attempt < MAX_ATTEMPTS) {
    attempt += 1;
    const before = results.length;
    const { context, page, frames } = await openPage({ width: 1360, height: 950 });
    try {
      await fn({ page, frames });
      if (attempt > 1) notes.push(`${name}: passed on attempt ${attempt}`);
      break;
    } catch (error) {
      const transient = /Target crashed|Page crashed|Target page, context or browser has been closed|browser has been closed/i.test(error.message);
      results.length = before;
      console.error(`[${name}] attempt ${attempt} stopped: ${error.message.split("\n")[0]}`);
      if (attempt === MAX_ATTEMPTS || !transient) {
        results.push({ name: `${name}: section did not finish`, ok: false, detail: error.message.split("\n")[0] });
        notes.push(`${name}: stopped on attempt ${attempt} — ${error.message.split("\n")[0]}`);
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 1200));
    } finally {
      await context.close().catch(() => {});
    }
  }
}

{
  const fatal = problems.filter((line) => !line.includes("favicon"));
  check("no console error and no page error anywhere", fatal.length === 0, fatal.slice(0, 6).join(" | "));
  const passed = results.filter((r) => r.ok).length;
  const summary = `${BROWSER}: ${passed}/${results.length} checks passed\n${notes.map((n) => `  note · ${n}`).join("\n")}\n\n${results
    .map((r) => `${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.detail ? ` — ${r.detail}` : ""}`)
    .join("\n")}\n\n`;
  await appendFile(path.join(ROOT, "tools", "cross-browser-report.txt"), summary, "utf8");
  console.log(`\n${summary}`);
  if (passed !== results.length) process.exitCode = 1;
}

await browser.close().catch(() => {});
