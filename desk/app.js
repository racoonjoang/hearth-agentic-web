// The Hearth desk page: cards, consent, approvals, receipts and the privacy drawer.
//
// The page owns one page object, `App.page`, so that the agent network's site actions and
// the page's own buttons run the same functions and the same rules. Nothing in this file
// asks a model to decide anything.

import { compileDay, nextInLine, won, SCORE_PARTS } from "./engine.js";
import { SOURCES, PERSON } from "./data.js";
import { project, policyTable, ledger, recordOutbound, clearLedger } from "./sly.js";
import * as receipts from "./receipts.js";
import * as peers from "./peers.js";
import * as wording from "./wording.js";
import { DEMO_NOW } from "./app-clock.js";

/** The desk reads the day at a fixed reading, so the demo says the same thing tomorrow. */
export { DEMO_NOW };

const STATE_KEY = "hearth.day.v1";
const ALWAYS_KEY = "hearth.consent.always.v1";

const h = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);

const timeLabel = (iso) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Seoul",
  }).format(new Date(iso)) + " KST";

function loadState() {
  try {
    const stored = JSON.parse(localStorage.getItem(STATE_KEY) || "null");
    if (stored && stored.version >= 0 && stored.date === DEMO_NOW.toISOString().slice(0, 10)) return stored;
  } catch {
    // A broken entry starts a fresh day.
  }
  return { date: DEMO_NOW.toISOString().slice(0, 10), version: 1, decisions: {}, peer: {}, wording: {} };
}

let state = loadState();

function saveState() {
  state.version += 1;
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    // Storage can be full or blocked; the page keeps working from memory.
  }
}

function day() {
  return compileDay(DEMO_NOW);
}

function decisionOf(cardId) {
  return state.decisions[cardId] || null;
}

function peerOf(cardId) {
  return state.peer[cardId] || null;
}

// ---------------------------------------------------------------------------
// Consent
// ---------------------------------------------------------------------------

function alwaysAllowed() {
  try {
    return new Set(JSON.parse(sessionStorage.getItem(ALWAYS_KEY) || "[]"));
  } catch {
    return new Set();
  }
}

function rememberAlways(origin) {
  const set = alwaysAllowed();
  set.add(origin);
  sessionStorage.setItem(ALWAYS_KEY, JSON.stringify([...set]));
}

function openDialog(dialog, html) {
  const body = dialog.querySelector("form");
  body.innerHTML = html;
  dialog.returnValue = "";
  return new Promise((resolve) => {
    const done = () => {
      dialog.removeEventListener("close", done);
      resolve(dialog.returnValue);
    };
    dialog.addEventListener("close", done);
    dialog.querySelector("h2")?.focus();
    dialog.showModal();
  });
}

/**
 * The desk's own consent card. It names the destination, the purpose, the exact request
 * and exactly which fields leave, before anything is fetched.
 */
async function requestConsent(planValue) {
  if (alwaysAllowed().has(planValue.origin)) return "allow";
  const withheld = planValue.projection.withheld;
  const answer = await openDialog(
    document.querySelector("#consent-dialog"),
    `
    <p class="kicker">Hearth will contact another site</p>
    <h2 tabindex="-1">Ask ${h(planValue.label)}?</h2>
    <dl class="kv">
      <dt>Site</dt><dd>${h(planValue.institution)}</dd>
      <dt>Origin</dt><dd><code>${h(planValue.origin)}</code></dd>
      <dt>What for</dt><dd>${h(planValue.purpose)}</dd>
      <dt>Reads</dt><dd><code>${h(planValue.action)}</code> on ${h(planValue.label)}'s own code, in its own frame</dd>
      <dt>Model</dt><dd>None. No model call and no cost for this request.</dd>
    </dl>
    <blockquote>${h(planValue.request)}</blockquote>
    <details class="withheld">
      <summary>Exactly what leaves this page</summary>
      <pre>${h(JSON.stringify(planValue.payload, null, 2))}</pre>
      <p class="withheld-line">Withheld, ${withheld.length} fields: <code>${h(withheld.map((item) => item.field).join(", "))}</code></p>
    </details>
    <div class="consent-actions">
      <button type="submit" value="allow" class="allow">Allow this request</button>
      <button type="submit" value="always">Always allow ${h(planValue.origin)} for this visit</button>
      <button type="submit" value="decline" class="ghost">Don't ask</button>
    </div>`
  );
  if (answer === "always") rememberAlways(planValue.origin);
  return answer || "decline";
}

// ---------------------------------------------------------------------------
// Peer questions
// ---------------------------------------------------------------------------

async function askPeer(cardId) {
  const current = day();
  const card = current.cards.find((entry) => entry.id === cardId);
  if (!card) return { ok: false, reason: "That card is not on today's desk." };
  const plan = peers.plan(card.action.peer, card);
  const answer = await requestConsent(plan);
  if (answer !== "allow") {
    return { ok: false, reason: `${plan.label} was not contacted. Nothing was sent.` };
  }
  try {
    const result = await peers.ask(plan);
    const at = new Date().toISOString();
    const answer_hash = await receipts.digest(JSON.stringify(result.data));
    const entry = {
      card_id: cardId,
      peer: plan.peer,
      label: plan.label,
      origin: plan.origin,
      request: plan.request,
      payload: plan.payload,
      withheld: plan.projection.withheld.map((item) => item.field),
      network: result.network,
      data: result.data,
      answer_hash,
      at,
    };
    state.peer[cardId] = entry;
    saveState();
    recordOutbound({
      at,
      destination: plan.label,
      network: result.network?.network || plan.peer,
      origin: plan.origin,
      purpose: plan.purpose,
      request: plan.request,
      payload: plan.payload,
      withheld: entry.withheld,
      response: result.data,
      answer_hash,
      definition_hash: result.network?.definition_hash || null,
    });
    render();
    return { ok: true, answer: result.data, label: plan.label, answer_hash };
  } catch (error) {
    state.peer[cardId] = { card_id: cardId, peer: plan.peer, label: plan.label, error: error.message, at: new Date().toISOString() };
    saveState();
    recordOutbound({
      at: new Date().toISOString(),
      destination: plan.label,
      network: plan.peer,
      origin: plan.origin,
      purpose: plan.purpose,
      request: plan.request,
      payload: plan.payload,
      withheld: plan.projection.withheld.map((item) => item.field),
      response: null,
      error: error.message,
    });
    render();
    return { ok: false, reason: `${plan.label} could not answer: ${error.message}` };
  }
}

// ---------------------------------------------------------------------------
// Approvals
// ---------------------------------------------------------------------------

/**
 * Refuse an approval the desk cannot honestly make. Returned, never thrown, so the page
 * and the agent get the same reason.
 */
function checkApprove(cardId, expectedVersion) {
  const current = day();
  const card = current.cards.find((entry) => entry.id === cardId);
  if (!card) return { ok: false, reason: "That card is not on today's desk.", field: "cardId" };
  if (typeof expectedVersion === "number" && expectedVersion !== state.version) {
    return { ok: false, reason: "The desk changed since you read it. Read the cards again.", field: "expectedVersion" };
  }
  const decision = decisionOf(cardId);
  if (decision) return { ok: false, reason: `Card ${card.rank} is already ${decision.state} today.`, field: "cardId" };
  if (card.deadline.passed) return { ok: false, reason: `The deadline for card ${card.rank} has passed.`, field: "cardId" };
  if (card.action.name === "file_claim" && !peerOf(cardId)?.answer_hash) {
    return {
      ok: false,
      reason:
        "The claim amount comes from Saevit's own record, not from this page. Ask Saevit first, then approve with its answer attached.",
      field: "peer",
    };
  }
  if (card.action.name === "confirm_escort" && !peerOf(cardId)?.answer_hash) {
    return {
      ok: false,
      reason: "The ward may have changed the slot. Ask Hanbit Clinic first, so the confirmation names a slot that still exists.",
      field: "peer",
    };
  }
  return { ok: true, card };
}

async function approveCard(cardId, expectedVersion, options = {}) {
  const check = checkApprove(cardId, expectedVersion);
  if (!check.ok) return check;
  const card = check.card;
  if (!options.skipDialog) {
    const answer = await openDialog(
    document.querySelector("#approve-dialog"),
    `
    <p class="kicker">${h(card.lane_label)} · card ${card.rank}</p>
    <h2 tabindex="-1">${h(card.action.label)}?</h2>
    <p>${h(card.asks)}</p>
    <dl class="kv">
      <dt>Who</dt><dd>${h(card.who.institution)} — ${h(card.who.role)}</dd>
      <dt>Cost</dt><dd>${h(won(card.cost.now))} now · ${h(won(card.cost.at_stake))} at stake</dd>
      <dt>If skipped</dt><dd>${h(card.if_skipped.text)}</dd>
      <dt>Reversible</dt><dd>${card.reversible.can ? h(`Yes, ${card.reversible.window}`) : h("No: " + card.reversible.how)}</dd>
      <dt>Peer answer</dt><dd>${peerOf(cardId) ? h(`${peerOf(cardId).label}, ${timeLabel(peerOf(cardId).at)}`) : "none attached"}</dd>
    </dl>
    <details><summary>Exact call</summary><pre>${h(JSON.stringify(card.action.body, null, 2))}</pre></details>
    <div class="approve-actions">
      <button type="submit" value="confirm" class="primary">${h(card.action.label)}</button>
      <button type="submit" value="cancel" class="ghost">Not now</button>
    </div>`
  );
    if (answer !== "confirm") return { ok: false, reason: "Cancelled. Nothing changed." };
  }
  const peerAnswer = peerOf(cardId);
  const record = await receipts.approve({
    card,
    args: card.action.body,
    origin: new URL(document.baseURI).origin,
    peerAnswer: peerAnswer && peerAnswer.answer_hash ? peerAnswer : null,
    delivery: "Recorded on this desk. This demo has no live connection to the institution, so nothing was sent to it.",
  });
  state.decisions[cardId] = { state: "approved", receiptId: record.id, at: record.at };
  saveState();
  render();
  return { ok: true, receipt: record, delivery: "recorded locally; no live institution connection" };
}

async function declineCard(cardId, expectedVersion) {
  const current = day();
  const card = current.cards.find((entry) => entry.id === cardId);
  if (!card) return { ok: false, reason: "That card is not on today's desk." };
  if (typeof expectedVersion === "number" && expectedVersion !== state.version) {
    return { ok: false, reason: "The desk changed since you read it. Read the cards again." };
  }
  if (decisionOf(cardId)) return { ok: false, reason: `Card ${card.rank} is already decided today.` };
  state.decisions[cardId] = { state: "declined", at: new Date().toISOString() };
  saveState();
  render();
  return { ok: true, card: card.id, state: "declined", note: "Held. It stays folded until tomorrow's reading." };
}

async function undoApproval(receiptId) {
  const reversal = await receipts.undo(receiptId);
  if (!reversal) return { ok: false, reason: "That approval cannot be reversed: the 24-hour window has closed, or it was already reversed." };
  for (const [cardId, decision] of Object.entries(state.decisions)) {
    if (decision.receiptId === receiptId) delete state.decisions[cardId];
  }
  saveState();
  render();
  return { ok: true, reversal };
}

// ---------------------------------------------------------------------------
// Optional model wording
// ---------------------------------------------------------------------------

async function rewriteCard(cardId) {
  const card = day().cards.find((entry) => entry.id === cardId);
  if (!card) return { ok: false, reason: "That card is not on today's desk." };
  try {
    const result = await wording.rewrite(card);
    state.wording[cardId] = result.text;
    saveState();
    recordOutbound({
      at: new Date().toISOString(),
      destination: wording.settings().base_url,
      network: "model router",
      origin: new URL(wording.settings().base_url).origin,
      purpose: "Rewrite one card's sentence. No decision is changed.",
      request: "One paragraph, two sentences at most, from the facts below.",
      payload: JSON.parse(result.request.body.messages[1].content),
      withheld: result.projection.withheld.map((item) => item.field),
      response: { text: result.text },
    });
    render();
    return { ok: true, text: result.text };
  } catch (error) {
    return { ok: false, reason: error.message };
  }
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function meterHtml(current) {
  const model = wording.settings();
  const chips = [
    `<span class="meter"><span class="dot"></span><strong>${current.counts.total}</strong> alerts read</span>`,
    `<span class="meter"><strong>${current.cards.length}</strong> cards today · budget ${current.budget.cards_per_day}</span>`,
    `<span class="meter safety"><span class="dot"></span><strong>${current.budget.safety_cards}</strong> safety, outside the budget</span>`,
    `<span class="meter"><strong>${current.counts.folded}</strong> folded, each with a reason</span>`,
    model.key
      ? `<span class="meter"><span class="dot"></span>Model on · ${h(model.model || model.base_url)} · key ${h(wording.keyHint())}</span>`
      : `<span class="meter keyless"><span class="dot"></span>Keyless mode · every number computed here</span>`,
  ];
  return chips.join("");
}

/**
 * The before/after strip at the top of the page: everything that arrived yesterday on the
 * left, the three things today asks for on the right, and one row of 41 cells that shows the
 * compression itself. Every number comes from the compiled day, never from the markup.
 */
function renderBeforeAfter(current) {
  const set = (selector, text) => {
    const node = document.querySelector(selector);
    if (node) node.textContent = text;
  };
  const by = current.counts.by_source;
  const spread = ["clinic", "pharmacy", "insurer", "care_agency"]
    .filter((id) => by[id])
    .map((id) => `${SOURCES[id].short} ${by[id]}`)
    .join(" · ");
  const safety = current.cards.filter((card) => card.lane === "safety").length;
  const money = current.cards.filter((card) => card.lane === "money").length;
  const schedule = current.cards.filter((card) => card.lane === "schedule").length;

  set("#ba-before-num", String(current.counts.total));
  set("#ba-after-num", String(current.cards.length));
  set("#ba-before-note", `${spread} — four systems, four formats, no order on any of them.`);
  set(
    "#ba-after-note",
    `${safety} safety outside the budget, ${current.budget.used} on the budget of ${current.budget.cards_per_day}, ${current.counts.folded} folded with a reason.`
  );

  const track = document.querySelector("#ba-track");
  if (track) {
    track.innerHTML =
      current.cards.map((card) => `<span class="${h(card.lane)}"></span>`).join("") +
      Array.from({ length: current.counts.folded }, () => "<span></span>").join("");
  }
  const legend = document.querySelector("#ba-legend");
  if (legend) {
    const keys = [
      ["safety", `${safety} safety`],
      ["money", `${money} money`],
      ["schedule", `${schedule} schedule`],
      ["", `${current.counts.folded} folded`],
    ];
    legend.innerHTML =
      `<span class="key"><span class="swatch"></span>1 cell = 1 alert</span>` +
      keys.map(([lane, label]) => `<span class="key"><span class="swatch ${lane}"></span>${h(label)}</span>`).join("");
  }
}

function peerBlock(cardId) {
  const answer = peerOf(cardId);
  if (!answer) return "";
  if (answer.error) {
    return `<div class="peer-answer peer-error">
      <h4>${h(answer.label)} did not answer</h4>
      <p>${h(answer.error)}</p>
      <p class="small">Nothing was recorded as done. Try again, or approve without the check if you accept the risk.</p>
    </div>`;
  }
  const rows = formatAnswer(answer.data);
  const shown = rows.slice(0, 4);
  const rest = rows.slice(4);
  return `<div class="peer-answer">
    <h4>${h(answer.label)} answered · ${h(timeLabel(answer.at))}</h4>
    <dl>${shown.map(([key, value]) => `<dt>${h(key)}</dt><dd>${h(value)}</dd>`).join("")}</dl>
    ${rest.length ? `<details><summary>${rest.length} more fields from ${h(answer.label)}</summary><dl>${rest.map(([key, value]) => `<dt>${h(key)}</dt><dd>${h(value)}</dd>`).join("")}</dl></details>` : ""}
    <p class="small">Read from <code>${h(answer.network?.front_man || answer.peer)}</code> on its own origin · network hash
      <code>${h((answer.network?.definition_hash || "").slice(0, 10))}</code> · answer
      <code>${h((answer.answer_hash || "").slice(0, 10))}</code></p>
  </div>`;
}

function formatAnswer(data) {
  if (!data || typeof data !== "object") return [["answer", String(data)]];
  const labels = {
    remaining_visits: "Remaining covered visits",
    price_difference_krw: "Price difference",
    prescription: "Prescription",
    covered_amount_krw: "Covered amount",
    claim_deadline: "Claim window closes",
    benefit_year_ends: "Benefit year ends",
    escort_window: "Escort window",
    claim_eligible: "Claim eligibility",
    rule: "Rule version",
    as_of: "As of",
    slot_status: "Slot status",
    escort_needed: "Escort required",
    escort_fee_krw: "Escort fee if the ward books it",
    cutoff: "Answer needed by",
    review_status: "Review status",
    interaction: "Flagged interaction",
    proposed_substitute: "Proposed substitute",
    in_stock: "In stock",
    pharmacist: "Pharmacist",
    note: "Note",
  };
  return Object.entries(data).map(([key, value]) => {
    let shown = value;
    if (typeof value === "number" && key.endsWith("_krw")) shown = won(value);
    else if (Array.isArray(value)) shown = value.join(", ");
    else if (typeof value === "boolean") shown = value ? "Yes" : "No";
    else if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
      shown = new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "Asia/Seoul",
      }).format(new Date(value)) + " KST";
    }
    return [labels[key] || key.replaceAll("_", " "), shown];
  });
}

function cardHtml(card) {
  const decision = decisionOf(card.id);
  const receipt = decision?.receiptId ? receipts.receiptById(decision.receiptId) : null;
  const answer = peerOf(card.id);
  const modelText = state.wording[card.id];
  const left = receipt ? receipts.undoLeft(receipt) : 0;
  const undoHours = Math.floor(left / 3600000);
  const klass = decision?.state === "approved" ? "is-approved" : decision?.state === "declined" ? "is-declined" : "";

  return `<article class="card ${klass}" data-lane="${card.lane}" data-card="${card.id}" aria-labelledby="${card.id}-title">
    <div class="card-top">
      <span class="lane">${h(card.lane_label)}</span>
      <span class="rank">Card ${card.rank} · score ${card.score.total}</span>
    </div>
    <h3 id="${card.id}-title">${h(card.title)}</h3>
    <p class="asks">${h(card.asks)}</p>

    <dl class="four">
      <div><dt>Who</dt><dd>${h(card.who.institution)}<span class="sub">${h(card.who.role)} · ref <code>${h(card.who.ref)}</code></span></dd></div>
      <div><dt>Cost</dt><dd><span class="big">${h(won(card.cost.now))} now</span><span class="sub">${card.cost.at_stake ? h(won(card.cost.at_stake) + " at stake · ") : "No money at stake · "}${h(card.cost.note)}</span></dd></div>
      <div><dt>If skipped</dt><dd>${h(card.if_skipped.text)}<span class="sub">${card.if_skipped.money ? h(won(card.if_skipped.money) + " lost or spent") : "Not priced, and the desk will not guess."}</span></dd></div>
      <div><dt>Reversible?</dt><dd class="${card.reversible.can ? "yes" : "no"}">${card.reversible.can ? h("Yes · " + card.reversible.window) : "No"}<span class="sub">${h(card.reversible.how)}</span></dd></div>
      <div><dt>Deadline</dt><dd>${h(card.deadline.text)}</dd></div>
    </dl>

    ${modelText ? `<p class="model-note">Model wording, from your key: “${h(modelText)}” <span class="small">The card's numbers and order are unchanged.</span></p>` : ""}

    ${
      decision?.state === "approved" && receipt
        ? `<div class="receipt-strip">
            <div><strong>Approved</strong> · ${h(timeLabel(receipt.at))}</div>
            <div>receipt <span class="hash">${h(receipt.short)}</span> · ${h(receipt.hash.slice(12, 32))}…</div>
            <div class="small">${h(receipt.delivery || "Recorded on this desk.")}</div>
            <div class="row">
              <button type="button" class="ghost small" data-undo="${h(receipt.id)}" ${left ? "" : "disabled"}>
                ${left ? `Undo (${undoHours || 1} h left)` : "Undo window closed"}
              </button>
              <span class="small">A reversal writes its own hashed receipt.</span>
            </div>
          </div>`
        : decision?.state === "declined"
          ? `<div class="receipt-strip" style="border-color: var(--line-strong); background: var(--paper-2)">
              <strong>Held today.</strong> It stays folded until tomorrow's reading.
              <div class="row"><button type="button" class="ghost small" data-reopen="${h(card.id)}">Put it back</button></div>
            </div>`
          : `<div class="card-actions">
              <button type="button" class="primary" data-approve="${h(card.id)}">${h(card.action.label)}</button>
              <button type="button" data-ask="${h(card.id)}">${answer ? "Ask again" : `Ask ${h(card.who.short)} first`}</button>
              <button type="button" class="ghost" data-decline="${h(card.id)}">Not today</button>
              <button type="button" class="ghost small" data-rewrite="${h(card.id)}" ${wording.hasKey() ? "" : "disabled title=\"Add a key in Model settings\""}>Rewrite with a model</button>
            </div>`
    }
    ${peerBlock(card.id)}

    <div class="evidence">evidence · ${h(card.evidence.source)} · as of ${h(timeLabel(card.evidence.as_of))} · ${h(card.evidence.rule)} · ${h(card.evidence.ref)}</div>

    <details class="why">
      <summary>Why this card, and why it is ranked here</summary>
      <ul>
        ${card.explain.map((line) => `<li>${h(line)}</li>`).join("")}
        <li>Score parts: ${SCORE_PARTS.map((part) => `${h(part.label)} ${card.score.parts[part.key]}`).join(" · ")}</li>
        <li>${h(card.evidence.summary)}</li>
      </ul>
    </details>

  </article>`;
}

let foldFilter = "all";

function foldedHtml(current) {
  const entries = current.folded.filter((entry) => foldFilter === "all" || entry.alert.source === foldFilter);
  const next = nextInLine(current);
  const rows = entries
    .map(
      (entry) => `<li>
        <span class="src">${h(SOURCES[entry.alert.source].short)}</span>
        <span><span class="title">${h(entry.alert.title)}.</span> <span class="why-text">${h(entry.reason)} ${h(entry.detail)}</span></span>
        <span class="tag">${h(tagFor(entry.reason))}</span>
      </li>`
    )
    .join("");
  const nextLine = next
    ? `<p class="next-line">First in line tomorrow, if it is still open: <strong>${h(next.alert.title)}</strong> · ${h(next.detail)}</p>`
    : "";
  return rows + nextLine;
}

function tagFor(reason) {
  if (reason.startsWith("A repeat")) return "repeat";
  if (reason.startsWith("Waiting")) return "with them";
  if (reason.startsWith("Information")) return "no decision";
  if (reason.startsWith("A real decision, but nothing")) return "later";
  return "over budget";
}

function receiptsHtml() {
  const all = receipts.receipts().slice().reverse();
  if (!all.length) {
    return `<p class="empty">No receipts yet. Approve a card and the hash, the exact arguments and the undo window appear here.</p>`;
  }
  return all
    .map((record) => {
      const left = record.status === "approved" ? receipts.undoLeft(record) : 0;
      return `<div class="receipt ${record.status === "reversal" ? "reversal" : ""}">
        <div class="head">
          <span><strong>${h(record.kind === "hearth.reversal/v1" ? "Reversal" : "Approval")}</strong>
            · ${h(record.action || "")} · card ${h(record.card_id || "")}</span>
          <span class="hash">${h(record.short)}</span>
        </div>
        <div class="meta">${h(timeLabel(record.at))} · ${h(record.status)} ·
          ${record.kind === "hearth.reversal/v1" ? `reverses <code>${h(String(record.reverses).slice(0, 12))}</code>` : `undoable until ${h(timeLabel(record.undoable_until))}`}</div>
        ${record.args ? `<details><summary class="small">Exact arguments and hash input</summary><pre>${h(JSON.stringify(record.args, null, 2))}</pre><p class="small">sha256 ${h(record.hash)}</p></details>` : ""}
        ${
          record.status === "approved" && left
            ? `<div class="row"><button type="button" class="ghost small" data-undo="${h(record.id)}">Undo</button></div>`
            : ""
        }
      </div>`;
    })
    .join("");
}

function fieldTableHtml() {
  const rows = policyTable();
  return rows
    .map((row) => {
      const shared = row.shared_with.length;
      return `<div class="field-row">
        <span class="key">${h(row.field)}</span>
        <span class="val">${h(row.value)}
          ${shared ? `<span class="badge shared">shared on request</span>` : `<span class="badge kept">kept here</span>`}
          <span class="note">${h(row.note)}</span>
        </span>
      </div>`;
    })
    .join("");
}

function ledgerHtml() {
  const entries = ledger().slice().reverse();
  if (!entries.length) {
    return `<p class="empty">Nothing has left this page yet. Ask a peer, and the exact request body appears here with the fields that were withheld.</p>`;
  }
  return entries
    .map(
      (entry) => `<div class="entry">
        <div class="top"><span>${h(timeLabel(entry.at))} · ${h(entry.destination)}</span><span>${h(entry.purpose)}</span></div>
        <p class="req">“${h(entry.request)}”</p>
        <div class="sent">Sent: <code>${h(Object.keys(entry.payload || {}).join(", ") || "no fields")}</code></div>
        <div class="held">Withheld: <code>${h((entry.withheld || []).join(", ") || "none")}</code></div>
        <details><summary class="small">Exact body</summary><pre>${h(JSON.stringify(entry.payload, null, 2))}</pre></details>
        <details><summary class="small">What came back${entry.error ? " (error)" : ""}</summary><pre>${h(JSON.stringify(entry.error ? { error: entry.error } : entry.response, null, 2))}</pre></details>
      </div>`
    )
    .join("");
}

function render() {
  const current = day();
  const set = (selector, html) => {
    const node = document.querySelector(selector);
    if (node) node.innerHTML = html;
  };
  set("#demo-clock", `Reading the day at ${h(timeLabel(DEMO_NOW.toISOString()))} · demo data`);
  set("#count-total", current.counts.total);
  set("#count-cards", current.cards.length);
  renderBeforeAfter(current);
  set("#meters", meterHtml(current));
  set("#cards", current.cards.map(cardHtml).join(""));
  set("#budget-note", `${current.budget.cards_per_day} cards a day, enforced here in code. ${current.budget.safety_cards} safety card${current.budget.safety_cards === 1 ? "" : "s"} came outside that budget. ${current.counts.decisions_available} alerts actually needed a decision; the rest were repeats, notices or the other side's work.`);
  set("#folded-count", current.counts.folded);
  set("#folded-list", foldedHtml(current));
  set("#receipt-list", receiptsHtml());
  set("#field-table", fieldTableHtml());
  set("#ledger", ledgerHtml());
  renderFilters(current);
  renderModelForm();
}

function renderFilters(current) {
  const counts = current.counts.by_source;
  const used = ["all", ...Object.keys(SOURCES).filter((id) => counts[id])];
  const html = used
    .map((id) => {
      const label = id === "all" ? `All ${current.counts.folded}` : `${SOURCES[id].short} ${current.folded.filter((entry) => entry.alert.source === id).length}`;
      return `<button type="button" data-filter="${h(id)}" aria-pressed="${foldFilter === id}">${h(label)}</button>`;
    })
    .join("");
  document.querySelector("#fold-filters").innerHTML = html;
}

function renderModelForm() {
  const config = wording.settings();
  const select = document.querySelector("#model-router");
  if (!select.options.length) {
    select.innerHTML = wording.ROUTERS.map((router) => `<option value="${h(router.id)}">${h(router.name)}</option>`).join("");
  }
  select.value = config.router;
  document.querySelector("#model-base").value = config.base_url;
  document.querySelector("#model-name").value = config.model || "";
  document.querySelector("#model-key").value = config.key ? "••••••••" : "";
  const router = wording.ROUTERS.find((item) => item.id === config.router) || wording.ROUTERS[0];
  document.querySelector("#router-note").textContent = router.note;
  document.querySelector("#model-status").textContent = config.key
    ? `A key is saved for this site (${wording.keyHint()}). It is sent only to ${config.base_url}.`
    : "No key saved. The desk is fully usable without one.";
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

let lastMessage = "";

function toast(message) {
  lastMessage = message;
  const note = document.querySelector("#budget-note");
  if (!note) return;
  note.textContent = message;
  setTimeout(() => render(), 6000);
}

document.addEventListener("click", async (event) => {
  const target = event.target.closest("button");
  if (!target) return;
  const { approve, ask, decline, undo, reopen, rewrite, filter } = target.dataset;

  if (approve) {
    target.disabled = true;
    const result = await approveCard(approve, state.version);
    if (!result.ok) toast(result.reason);
    target.disabled = false;
  } else if (ask) {
    target.disabled = true;
    target.textContent = "Asking…";
    const result = await askPeer(ask);
    if (!result.ok) toast(result.reason);
    target.disabled = false;
  } else if (decline) {
    const result = await declineCard(decline, state.version);
    if (!result.ok) toast(result.reason);
  } else if (undo) {
    const result = await undoApproval(undo);
    if (!result.ok) toast(result.reason);
  } else if (reopen) {
    delete state.decisions[reopen];
    saveState();
    render();
  } else if (rewrite) {
    target.disabled = true;
    const result = await rewriteCard(rewrite);
    if (!result.ok) toast(result.reason);
    target.disabled = false;
  } else if (filter) {
    foldFilter = filter;
    render();
  } else if (target.id === "clear-ledger") {
    clearLedger();
    render();
  } else if (target.id === "model-delete") {
    wording.deleteSettings();
    render();
  }
});

document.querySelector("#model-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const router = document.querySelector("#model-router").value;
  const base_url = document.querySelector("#model-base").value.trim();
  const model = document.querySelector("#model-name").value.trim();
  const keyInput = document.querySelector("#model-key").value.trim();
  const previous = wording.settings();
  const key = keyInput.startsWith("••") ? previous.key : keyInput;
  wording.saveSettings({ router, base_url, model, key });
  render();
  toast(key ? "Settings saved for this site only." : "Settings saved. No key, so the desk stays in keyless mode.");
});

document.querySelector("#model-router").addEventListener("change", (event) => {
  const router = wording.ROUTERS.find((item) => item.id === event.target.value);
  if (!router) return;
  document.querySelector("#model-base").value = router.base_url;
  if (router.model) document.querySelector("#model-name").value = router.model;
  document.querySelector("#router-note").textContent = router.note;
});

// ---------------------------------------------------------------------------
// The page object, shared with the agent network's site actions
// ---------------------------------------------------------------------------

export const App = {
  page: {
    /** A plain-JSON view of the desk, for the agent and for tests. */
    getState() {
      const current = day();
      return {
        person: PERSON,
        read_at: DEMO_NOW.toISOString(),
        version: state.version,
        budget: current.budget,
        counts: current.counts,
        cards: current.cards.map((card) => ({
          id: card.id,
          rank: card.rank,
          lane: card.lane,
          title: card.title,
          who: card.who.institution,
          asks: card.asks,
          cost_now: card.cost.now,
          at_stake: card.cost.at_stake,
          if_skipped: card.if_skipped.text,
          reversible: card.reversible.can ? card.reversible.window : "no",
          deadline: card.deadline.text,
          state: decisionOf(card.id)?.state || "open",
          peer_answered: Boolean(peerOf(card.id)?.answer_hash),
        })),
        folded_count: current.counts.folded,
        shared_facts: project("hearth_desk").allowed,
      };
    },
    checkApprove,
    approveCard,
    declineCard,
    undoApproval,
    askPeer,
    rewriteCard,
    render,
  },
};

if (typeof window !== "undefined") {
  render();
}
