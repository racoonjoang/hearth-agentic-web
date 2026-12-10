// Browser check for the Hearth desk and its three peer sites.
//
//   node tools/verify.mjs            # starts its own server on port 8080
//   PORT=8090 node tools/verify.mjs  # another port, if 8080 is taken
//
// It runs the keyless demo end to end in a real browser: compile, consent, peer reads,
// approvals, a refusal, receipts, undo, the privacy drawer and the backward link from the
// clinic page. It fails on any console error or page error, and writes screenshots to
// tools/screens/.

import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const ROOT = path.resolve(import.meta.dirname, "..");
const PORT = Number(process.env.PORT || 8080);
const PEER_PORT = PORT + 1;
const HOST = "127.0.0.1";
// The peer sites are served from the same folder on a second port, so they are a different
// origin from the desk: the same code path as four separate institutions, without a second
// host name (this container has no IPv6 for `localhost` to fall back to).
const PEERS = `${HOST}:${PEER_PORT}`;
const BASE = `http://${HOST}:${PORT}`;
const PEER_BASE = `http://${HOST}:${PEER_PORT}`;
const SHOTS = path.join(ROOT, "tools", "screens");

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
};

async function waitForServer(url, tries = 60) {
  for (let i = 0; i < tries; i += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // Not up yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`The server did not answer at ${url}.`);
}

const serveScript = path.join(ROOT, "tools", "serve.mjs");
const servers = [PORT, PEER_PORT].map((port) =>
  spawn(process.execPath, [serveScript, ROOT, "--port", String(port), "--host", HOST], {
    stdio: ["ignore", "pipe", "pipe"],
  })
);
for (const child of servers) child.stderr.on("data", (data) => process.stderr.write(`[server] ${data}`));

let browser;
try {
  await waitForServer(`${BASE}/index.html`);
  await waitForServer(`${PEER_BASE}/insurer/agent-manifest.json`);
  await mkdir(SHOTS, { recursive: true });

  browser = await chromium.launch();
  const problems = [];

  const openPage = async (viewport) => {
    const context = await browser.newContext({ viewport, timezoneId: "Asia/Seoul", locale: "en-GB" });
    const page = await context.newPage();
    page.on("console", (message) => {
      if (message.type() === "error") problems.push(`console: ${message.text()}`);
    });
    page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
    return { context, page };
  };

  const { context, page } = await openPage({ width: 1440, height: 1000 });

  // --- the desk as read ------------------------------------------------------------
  await page.goto(`${BASE}/?probe=1&peers=${PEERS}`, { waitUntil: "networkidle" });
  await page.waitForSelector(".card");

  check("the page titles the day", (await page.textContent("h1")).replace(/\s+/g, " ").includes("41 care alerts"), await page.textContent("h1"));
  check("three cards render", (await page.locator(".card").count()) === 3, `${await page.locator(".card").count()} cards`);
  const demoDay = (await page.textContent(".demo-day")).replace(/\s+/g, " ").trim();
  check(
    "the fixed demo day is printed in the header",
    demoDay === "Demo day: 2026-12-09 (fixed)" && (await page.locator(".demo-day").isVisible()),
    demoDay
  );
  const beforeNum = (await page.textContent("#ba-before-num")).trim();
  const afterNum = (await page.textContent("#ba-after-num")).trim();
  const cells = await page.locator("#ba-track span").count();
  const coloured = await page.locator("#ba-track span.safety, #ba-track span.money, #ba-track span.schedule").count();
  check("the first screen sets 41 alerts against 3 decisions", beforeNum === "41" && afterNum === "3", `${beforeNum} → ${afterNum}`);
  check("the strip draws one cell per alert, three of them cards", cells === 41 && coloured === 3, `${cells} cells, ${coloured} cards`);
  const baNote = (await page.textContent(".ba")).replace(/\s+/g, " ");
  check(
    "the strip names the four senders and the fold count",
    baNote.includes("Hanbit Clinic 12") && baNote.includes("Onnuri Pharmacy 9") && baNote.includes("Saevit LTC 9") && baNote.includes("Mirae Care 11") && baNote.includes("38 folded"),
    baNote.slice(0, 160)
  );
  check(
    "a safety card is card 1",
    (await page.locator(".card").first().getAttribute("data-lane")) === "safety",
    await page.locator(".card .lane").first().textContent()
  );
  check(
    "38 alerts are folded with a reason",
    (await page.locator("#folded-list li").count()) === 38,
    `${await page.locator("#folded-list li").count()} rows`
  );
  check(
    "every card states who, cost, if skipped and reversible",
    (await page.locator(".card .four").count()) === 3 && (await page.locator(".card .four dt").count()) === 15
  );
  const probes = await page.evaluate(() => window.__err || []);
  check("no error recorded at load", probes.length === 0, probes.join(" | "));

  // --- a peer read, keyless, with the consent card ---------------------------------
  await page.click('[data-ask="card-1"]');
  await page.waitForSelector("#consent-dialog[open]");
  const consentText = (await page.textContent("#consent-body")).replace(/\s+/g, " ");
  check("the consent card names the site and origin", consentText.includes("Onnuri Pharmacy") && consentText.includes(PEERS));
  check("the consent card shows the request", consentText.includes("Family approval for the pharmacist's substitution review"));
  check("the consent card lists what leaves", consentText.includes("needs_escort") && consentText.includes("Withheld"));
  await page.screenshot({ path: path.join(SHOTS, "desktop-consent.png") });
  await page.click('#consent-body button[value="allow"]');
  await page.waitForSelector('[data-card="card-1"] .peer-answer:not(.peer-error)', { timeout: 20000 });
  const answerText = (await page.textContent('[data-card="card-1"] .peer-answer')).replace(/\s+/g, " ");
  check("the pharmacy answered from its own bridge", answerText.includes("Review status") && answerText.includes("In stock"), answerText.slice(0, 120));
  check("the answer names the network it came from", answerText.includes("pharmacy_desk"));

  // --- a refusal the desk can explain ----------------------------------------------
  await page.click('[data-approve="card-2"]');
  await page.waitForFunction(() => document.querySelector("#budget-note").textContent.includes("Ask Saevit"), null, { timeout: 5000 });
  check("approving without the insurer's answer is refused with a reason", true, await page.textContent("#budget-note"));

  // --- ask the insurer, then approve, then undo ------------------------------------
  await page.click('[data-ask="card-2"]');
  await page.waitForSelector("#consent-dialog[open]");
  await page.click('#consent-body button[value="allow"]');
  await page.waitForSelector('[data-card="card-2"] .peer-answer:not(.peer-error)', { timeout: 20000 });
  await page.click('[data-approve="card-2"]');
  await page.waitForSelector("#approve-dialog[open]");
  check("the approve dialog repeats the cost and the undo window", (await page.textContent("#approve-body")).includes("₩168,000"));
  await page.click('#approve-body button[value="confirm"]');
  await page.waitForSelector('[data-card="card-2"] .receipt-strip');
  const receiptText = (await page.textContent('[data-card="card-2"] .receipt-strip')).replace(/\s+/g, " ");
  check("the approval writes a hash receipt", /receipt [0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}/.test(receiptText), receiptText.slice(0, 80));
  check("the receipt offers undo inside 24 hours", receiptText.includes("Undo") && receiptText.includes("h left"));

  // card 3 needs the clinic's answer before the desk will approve it.
  await page.click('[data-approve="card-3"]');
  await page.waitForFunction(() => document.querySelector("#budget-note").textContent.includes("Hanbit Clinic"), null, { timeout: 5000 });
  check("approving the escort without the ward's answer is refused", true, await page.textContent("#budget-note"));
  await page.click('[data-ask="card-3"]');
  await page.waitForSelector("#consent-dialog[open]");
  await page.click('#consent-body button[value="allow"]');
  await page.waitForSelector('[data-card="card-3"] .peer-answer:not(.peer-error)', { timeout: 20000 });
  await page.click('[data-approve="card-3"]');
  await page.waitForSelector("#approve-dialog[open]");
  await page.click('#approve-body button[value="confirm"]');
  await page.waitForSelector('[data-card="card-3"] .receipt-strip');

  // --- undo from the receipts list ---------------------------------------------------
  const before = await page.locator("#receipt-list .receipt").count();
  await page.locator('#receipt-list button:has-text("Undo")').first().click();
  await page.waitForTimeout(600);
  const after = await page.locator("#receipt-list .receipt").count();
  check("undo writes a second, reversal receipt", after === before + 1, `${before} → ${after}`);
  check("a reversal is marked", (await page.locator("#receipt-list .receipt.reversal").count()) >= 1);

  // --- the privacy drawer -----------------------------------------------------------
  check("the field table marks kept fields", (await page.locator(".badge.kept").count()) >= 5);
  check("the ledger logs what left, with the withheld fields", (await page.locator("#ledger .entry").count()) >= 3);
  const ledgerText = (await page.textContent("#ledger")).replace(/\s+/g, " ");
  check("the ledger names the withheld fields", ledgerText.includes("diagnosis_code") && ledgerText.includes("resident_registration_number"));
  check("the reviewer's path points at the three things worth trying", (await page.locator(".path a").count()) === 3, await page.textContent(".path"));
  check(
    "no private value reached a peer request",
    !(await page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem("hearth.sly.ledger.v1") || "[]")))).includes("F01.5")
  );

  await page.screenshot({ path: path.join(SHOTS, "desktop-full.png"), fullPage: true });
  await page.locator(".ba").screenshot({ path: path.join(SHOTS, "first-screen-41-to-3.png") });
  await page.locator("#cards").screenshot({ path: path.join(SHOTS, "desktop-cards.png") });
  await page.locator("#privacy").screenshot({ path: path.join(SHOTS, "desktop-privacy.png") });

  // --- mobile ----------------------------------------------------------------------
  const mobile = await openPage({ width: 390, height: 844 });
  await mobile.page.goto(`${BASE}/?peers=${PEERS}`, { waitUntil: "networkidle" });
  await mobile.page.waitForSelector(".card");
  const overflow = await mobile.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check("the mobile layout does not scroll sideways", overflow <= 1, `${overflow}px`);
  await mobile.page.screenshot({ path: path.join(SHOTS, "mobile-top.png") });
  await mobile.page.screenshot({ path: path.join(SHOTS, "mobile-full.png"), fullPage: true });
  await mobile.context.close();

  // --- the backward link: the clinic asks the family's desk --------------------------
  const clinic = await openPage({ width: 1280, height: 900 });
  await clinic.page.goto(`${PEER_BASE}/clinic/?hearth=${BASE}`, { waitUntil: "networkidle" });
  await clinic.page.click("#ask-hearth");
  await clinic.page.waitForSelector("#handoff-out dl", { timeout: 20000 });
  const handoff = (await clinic.page.textContent("#handoff-out")).replace(/\s+/g, " ");
  check("the clinic page calls the family's desk and gets an answer", handoff.includes("Escort confirmed") && handoff.includes("Cards open"), handoff.slice(0, 120));
  await clinic.page.screenshot({ path: path.join(SHOTS, "clinic-handoff.png") });
  await clinic.context.close();

  // --- the two other peer pages load cleanly ---------------------------------------
  for (const [name, url] of [
    ["pharmacy", `${PEER_BASE}/pharmacy/`],
    ["insurer", `${PEER_BASE}/insurer/`],
  ]) {
    const peer = await openPage({ width: 1280, height: 900 });
    await peer.page.goto(url, { waitUntil: "networkidle" });
    const facts = await peer.page.locator("table.facts tr").count();
    check(`the ${name} page renders its record`, facts >= 5, `${facts} rows`);
    await peer.page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true });
    await peer.context.close();
  }

  await context.close();

  // --- the checked-in configuration: the desk names each peer's own host -----------------
  const hosted = await openPage({ width: 1440, height: 1000 });
  await hosted.page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await hosted.page.click('[data-ask="card-1"]');
  await hosted.page.waitForSelector("#consent-dialog[open]");
  await hosted.page.click('#consent-body button[value="allow"]');
  await hosted.page.waitForSelector('[data-card="card-1"] .peer-answer:not(.peer-error)', { timeout: 20000 });
  const sameOriginAnswer = (await hosted.page.textContent('[data-card="card-1"] .peer-answer')).replace(/\s+/g, " ");
  check("the desk as checked in asks the peer on its own host", sameOriginAnswer.includes("Review status"), sameOriginAnswer.slice(0, 100));

  const hostedClinic = await openPage({ width: 1280, height: 900 });
  await hostedClinic.page.goto(`${BASE}/clinic/`, { waitUntil: "networkidle" });
  await hostedClinic.page.click("#ask-hearth");
  await hostedClinic.page.waitForSelector("#handoff-out dl", { timeout: 20000 });
  check("the clinic page finds the desk without the ?hearth switch", true);
  await hostedClinic.context.close();
  await hosted.context.close();

  // Console noise that is the runtime's own, and harmless: the chat mount logs nothing on
  // a keyless load. Anything else is a defect.
  const fatal = problems.filter((line) => !line.includes("favicon"));
  check("no console error and no page error anywhere", fatal.length === 0, fatal.slice(0, 6).join(" | "));

  const summary = `${results.filter((r) => r.ok).length}/${results.length} checks passed\n\n${results
    .map((r) => `${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.detail ? ` — ${r.detail}` : ""}`)
    .join("\n")}\n`;
  await writeFile(path.join(ROOT, "tools", "verify-report.txt"), summary, "utf8");
  console.log(`\n${summary}`);
  if (results.some((r) => !r.ok)) process.exitCode = 1;
} catch (error) {
  console.error("The check stopped:", error);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  for (const child of servers) child.kill();
}
