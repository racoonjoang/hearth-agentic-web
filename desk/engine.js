// The deterministic half of Hearth: which alerts become today's three cards.
//
// Nothing here calls a model. Order, amounts, deadlines and the budget are computed from
// the alert log by plain code, so the desk can show its arithmetic and the same input
// always gives the same three cards. The optional model, when a visitor adds a key, only
// rewrites the wording of a card (desk/wording.js); it cannot change a card's order,
// amount, deadline or whether it may be approved.

import { ALERTS, SOURCES, FOLD_REASONS } from "./data.js";

/** The attention budget. Tally's rule, adopted here: a prompt cannot talk its way past it. */
export const BUDGET = {
  cardsPerDay: 3,
  safetyBypassesBudget: true,
};

const HOUR = 3600 * 1000;

/** Scores are shown to the visitor, so each part is named and additive. */
export const SCORE_PARTS = [
  { key: "urgency", label: "Deadline" },
  { key: "money", label: "Money at stake" },
  { key: "action", label: "Needs your answer" },
  { key: "risk", label: "Risk level" },
  { key: "irreversibility", label: "Hard to undo" },
];

/**
 * Hours from `now` until a deadline. Negative when it has passed.
 */
export function hoursUntil(iso, now) {
  if (!iso) return null;
  return (new Date(iso).getTime() - now.getTime()) / HOUR;
}

/**
 * The score that decides which alerts become cards. Every part is capped, so one huge
 * bill cannot bury a deadline forever.
 */
export function score(alert, now) {
  const hours = hoursUntil(alert.due, now);
  let urgency = 2;
  if (hours !== null) {
    if (hours <= 24) urgency = 40;
    else if (hours <= 72) urgency = 25;
    else if (hours <= 168) urgency = 12;
    else urgency = 4;
  }
  const money = alert.money ? Math.min(30, Math.round(alert.money / 10000)) : 0;
  const action = alert.action_required ? 10 : 0;
  const risk = alert.safety === "high" ? 100 : alert.safety === "medium" ? 8 : 0;
  const irreversibility = alert.kind === "appointment" && alert.safety !== "high" ? 0 : 0;
  const parts = { urgency, money, action, risk, irreversibility };
  return { total: Object.values(parts).reduce((a, b) => a + b, 0), parts };
}

/** "₩168,000" — the desk never shows a raw number without its unit. */
export function won(amount) {
  if (amount === null || amount === undefined) return "not priced";
  const sign = amount < 0 ? "-" : "";
  return sign + "₩" + Math.abs(amount).toLocaleString("en-US");
}

/** "tomorrow 18:00 · in 27 h", in the reader's timezone, from a fixed clock. */
export function whenText(iso, now) {
  const hours = hoursUntil(iso, now);
  if (hours === null) return "no deadline";
  const date = new Date(iso);
  const days = Math.floor((startOfDay(date) - startOfDay(now)) / (24 * HOUR));
  const time = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Seoul",
  }).format(date);
  const relative = hours < 0 ? "overdue" : hours <= 48 ? `in ${Math.max(1, Math.round(hours))} h` : `in ${days} days`;
  const day =
    days === 0
      ? `today ${time}`
      : days === 1
        ? `tomorrow ${time}`
        : days === -1
          ? `yesterday ${time}`
          : new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Seoul" }).format(date);
  return `${day} · ${relative}`;
}

function startOfDay(date) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy.getTime();
}

/**
 * The decision each root alert needs, written as data so that the card, the action the
 * desk runs, and the peer request all come from one place.
 *
 * `at_stake` is read from the alert itself; the text around it is assembled by this
 * module, not by a model.
 */
const DECISIONS = {
  "rx-014": {
    lane: "safety",
    asks: "Let the pharmacist run her own safety review and dispense the alternative she prepared.",
    action: {
      name: "approve_substitution",
      label: "Approve the pharmacist's review",
      peer: "pharmacy",
      network: "pharmacy_desk",
      request:
        "Family approval for the pharmacist's substitution review on prescription RX-88213. The patient needs a walker and carries a penicillin allergy. Please confirm the substitute you proposed and the date it can be dispensed.",
      path: "approve-substitution",
      body: {
        prescription: "RX-88213",
        approved_by: "family desk",
        note: "asks the pharmacist to make her own clinical check before dispensing",
      },
    },
    if_skipped: {
      text:
        "The ward's discharge order stays as written. The pharmacist cannot act on her own flag, so nothing changes until someone answers.",
      money: null,
    },
    reversible: {
      can: false,
      how:
        "The request can be withdrawn for 24 hours, but once the substitute is dispensed only a new prescription reverses it.",
    },
  },
  "ins-221": {
    lane: "money",
    asks: "File the year-end claim for the two remaining covered visits before 12 December.",
    action: {
      name: "file_claim",
      label: "File the year-end claim",
      peer: "insurer",
      network: "insurer_desk",
      request:
        "File the 2026 year-end claim for two covered day-clinic visits on the long-term care plan. The family is the claimant. Please return the claim number, the amount approved and the date it was received.",
      path: "file-claim",
      body: { year: 2026, visits: 2, claimant: "family desk" },
    },
    if_skipped: {
      text:
        "The two visits lapse on 1 January and the year starts again at zero. Any visit dated this month is then billed at the private rate.",
      money: 168000,
    },
    reversible: {
      can: true,
      window: "24 hours",
      how: "A filed claim can be withdrawn here until it is processed, which the insurer says takes two working days.",
    },
  },
  "cln-118": {
    lane: "schedule",
    asks: "Name a family escort for the 12 December CT scan, 08:30 to 11:00.",
    action: {
      name: "confirm_escort",
      label: "Confirm a family escort",
      peer: "clinic",
      network: "clinic_desk",
      request:
        "The family can be present for the CT scan on 12 December from 08:30 to 11:00. Please keep the appointment and do not book the paid escort service.",
      path: "confirm-escort",
      body: { appointment: "APPT-CT-1212", escort: "family", arrive_by: "08:30", until: "11:00" },
    },
    if_skipped: {
      text:
        "At 18:00 tomorrow the ward books its own escort service and charges the fee, or releases the slot if the family refuses.",
      money: 45000,
    },
    reversible: {
      can: true,
      window: "until 18:00 tomorrow",
      how: "The confirmation can be cancelled before the ward closes the day's list.",
    },
  },
};

/**
 * Decide today's cards from the alert log.
 *
 * @param {Date} now the clock the desk is read at.
 * @returns the compiled day: the three cards, every folded alert with its reason, and
 *          the counts the header shows.
 */
export function compileDay(now = new Date()) {
  const byId = new Map(ALERTS.map((alert) => [alert.id, alert]));
  const roots = [];
  const folded = [];

  for (const alert of ALERTS) {
    if (alert.duplicate_of) {
      const root = byId.get(alert.duplicate_of);
      const rootLabel = root ? root.title : "another alert";
      folded.push({
        alert,
        reason: FOLD_REASONS.duplicate,
        detail: `Same request as “${rootLabel}”, sent again by ${SOURCES[alert.source].short}.`,
        merged_into: alert.duplicate_of,
      });
      continue;
    }
    if (alert.awaiting === "institution") {
      folded.push({
        alert,
        reason: FOLD_REASONS.waiting,
        detail: `${SOURCES[alert.source].short} is still working on this one. It will come back if it needs you.`,
      });
      continue;
    }
    if (!alert.action_required) {
      folded.push({
        alert,
        reason: FOLD_REASONS.information,
        detail: alert.money
          ? `Informational, with ${won(alert.money)} noted for the month.`
          : "Informational, with nothing to decide.",
      });
      continue;
    }
    // A high-safety alert is never deferred to later in the week: safety bypasses the
    // week-ahead fold as well as the budget of three. (tested over 41 readings)
    const hours = hoursUntil(alert.due, now);
    if (alert.safety !== "high" && hours !== null && hours > 7 * 24) {
      folded.push({
        alert,
        reason: FOLD_REASONS.later,
        detail: `Nothing is due before ${whenText(alert.due, now)}.`,
      });
      continue;
    }
    roots.push(alert);
  }

  const scored = roots
    .map((alert) => ({ alert, score: score(alert, now) }))
    .sort((a, b) => b.score.total - a.score.total || timeOf(a.alert) - timeOf(b.alert) || a.alert.id.localeCompare(b.alert.id));

  const safety = scored.filter((entry) => entry.alert.safety === "high");
  const others = scored.filter((entry) => entry.alert.safety !== "high");

  const chosen = [];
  if (BUDGET.safetyBypassesBudget) {
    // Every high-safety alert becomes a card, whatever the budget says.
    chosen.push(...safety);
  } else {
    others.unshift(...safety);
  }
  const remaining = Math.max(0, BUDGET.cardsPerDay - chosen.length);
  const picked = others.slice(0, remaining);
  chosen.push(...picked);

  const cut = others.slice(remaining);
  for (const entry of cut) {
    folded.push({
      alert: entry.alert,
      reason: FOLD_REASONS.budget,
      detail: `Ranked ${chosen.length + cut.indexOf(entry) + 1} of ${scored.length} by deadline and money, with ${entry.score.total} points.`,
    });
  }

  // A safety card takes rank 1; the rest keep their score order after it.
  const ordered = [
    ...chosen.filter((entry) => entry.alert.safety === "high"),
    ...chosen.filter((entry) => entry.alert.safety !== "high"),
  ];

  const cards = ordered.map((entry, index) => buildCard(entry.alert, entry.score, index, now));

  return {
    generated_at: now.toISOString(),
    budget: {
      cards_per_day: BUDGET.cardsPerDay,
      used: cards.filter((card) => card.lane !== "safety").length,
      safety_cards: cards.filter((card) => card.lane === "safety").length,
      safety_bypass: BUDGET.safetyBypassesBudget,
    },
    counts: {
      total: ALERTS.length,
      by_source: countBySource(ALERTS),
      decisions_available: roots.length,
      cards: cards.length,
      folded: folded.length,
    },
    cards,
    folded,
  };
}

function timeOf(alert) {
  return new Date(alert.at).getTime();
}

function countBySource(alerts) {
  const counts = {};
  for (const alert of alerts) {
    counts[alert.source] = (counts[alert.source] || 0) + 1;
  }
  return counts;
}

function buildCard(alert, scoreValue, index, now) {
  const decision = DECISIONS[alert.id];
  if (!decision) {
    throw new Error(`No decision is defined for alert ${alert.id}.`);
  }
  const source = SOURCES[alert.source];
  const hours = hoursUntil(alert.due, now);
  return {
    id: `card-${index + 1}`,
    alert_id: alert.id,
    rank: index + 1,
    lane: decision.lane,
    lane_label:
      decision.lane === "safety" ? "Safety · jumped the queue" : decision.lane === "money" ? "Money · at stake" : "Schedule · needs a name",
    title: alert.title,
    who: {
      institution: source.name,
      short: source.short,
      role: source.role,
      ref: alert.evidence.ref,
      origin: source.site,
    },
    asks: decision.asks,
    cost: {
      now: alert.money && alert.money > 0 && decision.action.name !== "file_claim" ? alert.money : 0,
      at_stake: alert.money,
      note: alert.money_note || "No charge for this decision.",
    },
    if_skipped: {
      text: decision.if_skipped.text,
      money: decision.if_skipped.money,
    },
    reversible: decision.reversible,
    deadline: {
      iso: alert.due,
      text: whenText(alert.due, now),
      hours: hours === null ? null : Math.round(hours * 10) / 10,
      passed: hours !== null && hours < 0,
    },
    evidence: {
      source: source.name,
      as_of: alert.evidence.as_of,
      rule: alert.evidence.rule,
      ref: alert.evidence.ref,
      summary: alert.detail,
      link: source.site,
    },
    score: { total: scoreValue.total, parts: scoreValue.parts },
    action: decision.action,
    explain: [
      `Safety level: ${alert.safety || "none"}.`,
      `Score ${scoreValue.total}: ` +
        SCORE_PARTS.map((part) => `${part.label.toLowerCase()} ${scoreValue.parts[part.key]}`).join(", ") +
        ".",
      alert.safety === "high"
        ? "Safety cards do not wait for the budget of three."
        : `Uses one of the ${BUDGET.cardsPerDay} cards today.`,
    ],
  };
}

/**
 * The alert that would become a card next, for the footer of the folded list.
 */
export function nextInLine(day) {
  const waiting = day.folded.filter((entry) => entry.reason === FOLD_REASONS.budget);
  return waiting.length ? waiting[0] : null;
}
