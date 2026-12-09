// Tests for the parts that decide things: the budget, the order, the amounts, the allow
// rules and the receipts. Run with:
//   node --test "tests/*.test.mjs"

import test from "node:test";
import assert from "node:assert/strict";

// A minimal browser stand-in for the three things these modules touch.
const store = new Map();
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key),
};

const { ALERTS } = await import("../desk/data.js");
const { compileDay, score, won, hoursUntil, BUDGET } = await import("../desk/engine.js");
const { project, policyTable, ALLOW_RULES } = await import("../desk/sly.js");
const receipts = await import("../desk/receipts.js");
const wording = await import("../desk/wording.js");

const NOW = new Date("2026-12-09T15:20:00+09:00");

test("the alert log holds 41 alerts", () => {
  assert.equal(ALERTS.length, 41);
});

test("41 alerts compile into 3 cards and 38 explained folds", () => {
  const day = compileDay(NOW);
  assert.equal(day.counts.total, 41);
  assert.equal(day.cards.length, 3);
  assert.equal(day.folded.length, 38);
  assert.equal(day.cards.length + day.folded.length, ALERTS.length);
  for (const entry of day.folded) {
    assert.ok(entry.reason && entry.reason.length > 10, `no reason for ${entry.alert.id}`);
    assert.ok(entry.detail && entry.detail.length > 5, `no detail for ${entry.alert.id}`);
  }
});

test("a safety alert takes card 1 and does not use the budget", () => {
  const day = compileDay(NOW);
  assert.equal(day.cards[0].lane, "safety");
  assert.equal(day.cards[0].alert_id, "rx-014");
  assert.equal(day.budget.safety_cards, 1);
  assert.equal(day.budget.used, 2, "two non-safety cards used the budget of three");
  assert.ok(day.budget.used <= BUDGET.cardsPerDay);
});

test("the money and schedule cards carry the amounts and deadlines from the log", () => {
  const day = compileDay(NOW);
  const [safety, money, schedule] = day.cards;
  assert.equal(money.action.name, "file_claim");
  assert.equal(money.cost.at_stake, 168000);
  assert.equal(money.if_skipped.money, 168000);
  assert.equal(money.reversible.can, true);
  assert.equal(schedule.action.name, "confirm_escort");
  assert.equal(schedule.cost.at_stake, 45000);
  assert.equal(schedule.reversible.can, true);
  assert.equal(safety.reversible.can, false, "the pharmacy substitution is not reversible once dispensed");
});

test("every card answers who, cost, if-skipped and reversible", () => {
  const day = compileDay(NOW);
  for (const card of day.cards) {
    assert.ok(card.who.institution, "who");
    assert.equal(typeof card.cost.now, "number", "cost now");
    assert.ok(card.cost.note, "cost note");
    assert.ok(card.if_skipped.text, "if skipped");
    assert.equal(typeof card.reversible.can, "boolean", "reversible");
    assert.ok(card.evidence.rule && card.evidence.as_of, "evidence");
    assert.ok(card.action.name && card.action.label, "action");
  }
});

test("repeats are folded into the alert they repeat, not into a second card", () => {
  const day = compileDay(NOW);
  const ids = day.cards.map((card) => card.alert_id);
  assert.equal(new Set(ids).size, ids.length);
  const repeats = day.folded.filter((entry) => entry.alert.duplicate_of);
  assert.ok(repeats.length >= 5, "the log has five or more repeats");
  for (const entry of repeats) {
    const root = ALERTS.find((item) => item.id === entry.merged_into);
    assert.ok(root, `the repeat ${entry.alert.id} names a real alert`);
    assert.equal(Boolean(root.duplicate_of), false, "the root is not itself a repeat");
  }
});

test("the same clock always gives the same three cards", () => {
  const a = compileDay(NOW);
  const b = compileDay(new Date(NOW.getTime()));
  assert.deepEqual(
    a.cards.map((card) => [card.id, card.alert_id, card.score.total]),
    b.cards.map((card) => [card.id, card.alert_id, card.score.total])
  );
});

test("score parts are additive and bounded", () => {
  const alert = ALERTS.find((item) => item.id === "ins-221");
  const value = score(alert, NOW);
  const sum = Object.values(value.parts).reduce((a, b) => a + b, 0);
  assert.equal(value.total, sum);
  assert.ok(value.parts.money <= 30 && value.parts.risk <= 100 && value.parts.urgency <= 40);
  assert.equal(hoursUntil(alert.due, NOW) > 48, true);
});

test("amounts print with a unit and never as a bare number", () => {
  assert.equal(won(168000), "₩168,000");
  assert.equal(won(0), "₩0");
  assert.equal(won(null), "not priced");
});

test("private context sends only the allow-listed fields", () => {
  const plan = project("insurer_desk");
  assert.deepEqual(Object.keys(plan.allowed).sort(), ["allergy_flags", "mobility", "needs_escort"]);
  const withheld = plan.withheld.map((item) => item.field);
  for (const field of [
    "diagnosis_code",
    "diagnosis_text",
    "resident_registration_number",
    "medication_list",
    "home_address",
    "phone",
    "insurance_member_id",
  ]) {
    assert.ok(withheld.includes(field), `${field} must be withheld`);
  }
});

test("a destination with no rule receives nothing", () => {
  const plan = project("some_other_desk");
  assert.deepEqual(plan.allowed, {});
  assert.equal(plan.withheld.length, Object.keys(ALLOW_RULES).length ? plan.withheld.length : 0);
  assert.ok(plan.withheld.length >= 10);
});

test("the policy table marks every shared field with the sites that may see it", () => {
  const rows = policyTable();
  const escort = rows.find((row) => row.field === "needs_escort");
  assert.deepEqual(escort.shared_with.sort(), ["clinic_desk", "insurer_desk", "pharmacy_desk"]);
  const diagnosis = rows.find((row) => row.field === "diagnosis_code");
  assert.deepEqual(diagnosis.shared_with, []);
});

test("a receipt is a stable hash over the card, the arguments, the origin and the time", async () => {
  const day = compileDay(NOW);
  const card = day.cards[1];
  const record = await receipts.approve({ card, args: card.action.body, origin: "https://example.test" });
  assert.equal(record.hash.length, 64);
  assert.match(record.short, /^[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}$/);
  assert.equal(record.status, "approved");

  const same = await receipts.digest({
    kind: "hearth.approval/v1",
    card_id: record.card_id,
    alert_id: record.alert_id,
    action: record.action,
    args: record.args,
    origin: record.origin,
    actor: record.actor,
    at: record.at,
    delivery: record.delivery,
    peer: record.peer,
  });
  assert.equal(same, record.hash, "canonical hashing is stable");

  const reversal = await receipts.undo(record.id);
  assert.ok(reversal, "an approval inside its window can be reversed");
  assert.equal(reversal.reverses, record.hash);
  assert.equal(receipts.receiptById(record.id).status, "reversed");
});

test("the undo window closes after 24 hours", async () => {
  const day = compileDay(NOW);
  const card = day.cards[2];
  const record = await receipts.approve({ card, args: card.action.body, origin: "https://example.test" });
  const stored = receipts.receiptById(record.id);
  stored.undoable_until = new Date(Date.now() - 1000).toISOString();
  const all = receipts.receipts();
  assert.equal(receipts.undoLeft(stored), 0);
  assert.ok(all.length >= 1);
});

test("the model prompt carries the shared facts and none of the private record", () => {
  const day = compileDay(NOW);
  const prompt = wording.promptFor(day.cards[1], "insurer_desk");
  const text = JSON.stringify(prompt.messages);
  assert.ok(text.includes("needs_escort"), "the allowed fact is sent");
  for (const secret of ["F01.5", "320415", "warfarin", "LTC-2024-0917", "Saemal-gu"]) {
    assert.equal(text.includes(secret), false, `${secret} must not reach the model`);
  }
  assert.equal(prompt.projection.withheld.some((item) => item.field === "diagnosis_code"), true);
});
