// Private context (the spec calls it sly_data) and the allow rules that govern it.
//
// The record below never reaches a model or another site. Every outbound request is built
// from project(), which copies only the fields an allow rule names; the rest are recorded
// as withheld and shown in the desk's inspector. Deny by default: a field with no rule,
// or a destination with no entry, shares nothing.

import { PRIVATE_CONTEXT } from "./data.js";

/** Fields each destination may receive. Anything not listed is withheld. */
export const ALLOW_RULES = {
  // The family's own desk may hold every field locally; nothing is ever sent.
  "hearth_desk": [],
  insurer_desk: ["needs_escort", "allergy_flags", "mobility"],
  clinic_desk: ["needs_escort", "allergy_flags", "mobility"],
  pharmacy_desk: ["needs_escort", "allergy_flags", "mobility"],
  // A destination with no entry gets nothing at all.
  "*": [],
};

/** Why each field is withheld, in the words the inspector shows. */
export const FIELD_NOTES = {
  diagnosis_code: "A health diagnosis. Booking, paying and confirming never need it.",
  diagnosis_text: "A health diagnosis. It stays on this page, even for the hospital.",
  resident_registration_number: "A national ID. No request in this desk needs it.",
  medication_list: "The full medication list. The pharmacy has its own copy under its licence.",
  home_address: "A home address. The institutions already hold the one they need.",
  phone: "A phone number. Contact happens in the institutions' own systems.",
  insurance_member_id: "An insurance member number. The insurer knows it; a request only needs a claim to act on.",
  needs_escort: "Needed to book a slot: does she need someone with her.",
  allergy_flags: "Needed for a medication check.",
  mobility: "Needed to choose transport and a slot that fits.",
};

const LEDGER_KEY = "hearth.sly.ledger.v1";

/**
 * Split the private record into what may be sent and what must stay.
 *
 * @param {string} destination the network the request goes to.
 * @param {object} context the private record to project.
 * @returns {{allowed: object, withheld: Array<{field: string, note: string}>, policy: string[]}}
 */
export function project(destination, context = PRIVATE_CONTEXT) {
  const allow = ALLOW_RULES[destination] ?? ALLOW_RULES["*"];
  const allowed = {};
  const withheld = [];
  for (const [field, value] of Object.entries(context)) {
    if (allow.includes(field)) {
      allowed[field] = value;
    } else {
      withheld.push({ field, note: FIELD_NOTES[field] || "Not named by an allow rule." });
    }
  }
  return { allowed, withheld, policy: allow };
}

/**
 * The table the inspector shows: every field, and whether the last destination saw it.
 */
export function policyTable() {
  return Object.entries(PRIVATE_CONTEXT).map(([field, value]) => ({
    field,
    value,
    note: FIELD_NOTES[field] || "",
    shared_with: Object.entries(ALLOW_RULES)
      .filter(([destination, fields]) => destination !== "*" && fields.includes(field))
      .map(([destination]) => destination),
  }));
}

/** Read the outbound ledger from this browser. */
export function ledger() {
  try {
    return JSON.parse(localStorage.getItem(LEDGER_KEY) || "[]");
  } catch {
    return [];
  }
}

/** Add one entry to the ledger. Returns the stored entry. */
export function recordOutbound(entry) {
  const stored = { ...entry, id: entry.id || crypto.randomUUID(), at: entry.at || new Date().toISOString() };
  const all = ledger();
  all.push(stored);
  try {
    localStorage.setItem(LEDGER_KEY, JSON.stringify(all.slice(-40)));
  } catch {
    // A full or disabled storage must not break a request the visitor approved.
  }
  return stored;
}

/** Empty the ledger, for a fresh demo. */
export function clearLedger() {
  localStorage.removeItem(LEDGER_KEY);
}
