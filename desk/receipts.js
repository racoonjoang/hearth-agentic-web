// Approvals, hash receipts and the 24-hour undo window.
//
// An approval produces a receipt that binds what the visitor saw to what ran: the card,
// the exact arguments, the origin that would run it, the time, and a SHA-256 hash over a
// canonical form of all of it. The undo record is written the same way, so a reversal is
// as checkable as the thing it reverses.

const STORE_KEY = "hearth.receipts.v1";
export const UNDO_WINDOW_HOURS = 24;

/** Stable JSON: keys sorted, so the same decision always hashes the same way. */
export function canonical(value) {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object") {
    return (
      "{" +
      Object.keys(value)
        .sort()
        .map((key) => JSON.stringify(key) + ":" + canonical(value[key]))
        .join(",") +
      "}"
    );
  }
  return JSON.stringify(value ?? null);
}

/** SHA-256 over the canonical form, as hex. */
export async function digest(value) {
  const bytes = new TextEncoder().encode(typeof value === "string" ? value : canonical(value));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The short form a person can compare: first 12 hex characters, grouped. */
export function shortHash(hex) {
  return `${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
}

function read() {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) || "[]");
  } catch {
    return [];
  }
}

function write(records) {
  localStorage.setItem(STORE_KEY, JSON.stringify(records));
}

export function receipts() {
  return read();
}

export function receiptById(id) {
  return read().find((record) => record.id === id);
}

/**
 * Record an approval.
 *
 * @param {object} input card, arguments, origin, and the peer response if one was read.
 * @returns the stored receipt.
 */
export async function approve({ card, args, origin, peerAnswer, actor = "family desk", delivery = "Recorded on this desk." }) {
  const at = new Date();
  const body = {
    kind: "hearth.approval/v1",
    card_id: card.id,
    alert_id: card.alert_id,
    action: card.action.name,
    args,
    origin,
    actor,
    at: at.toISOString(),
    delivery,
    peer: peerAnswer ? { network: card.action.network, answer_hash: peerAnswer.answer_hash } : null,
  };
  const hash = await digest(body);
  const record = {
    ...body,
    id: `rc_${hash.slice(0, 16)}`,
    hash,
    short: shortHash(hash),
    undoable_until: new Date(at.getTime() + UNDO_WINDOW_HOURS * 3600 * 1000).toISOString(),
    status: "approved",
  };
  const all = read();
  all.push(record);
  write(all);
  return record;
}

/**
 * Reverse an approval inside its window.
 *
 * @returns the reversal record, or null when the window has closed or there is nothing
 *          to reverse.
 */
export async function undo(receiptId) {
  const all = read();
  const original = all.find((record) => record.id === receiptId && record.status === "approved");
  if (!original) return null;
  if (new Date(original.undoable_until).getTime() < Date.now()) return null;
  const at = new Date();
  const body = {
    kind: "hearth.reversal/v1",
    reverses: original.hash,
    card_id: original.card_id,
    action: original.action,
    at: at.toISOString(),
  };
  const hash = await digest(body);
  original.status = "reversed";
  original.reversed_at = at.toISOString();
  const reversal = {
    ...body,
    id: `rv_${hash.slice(0, 16)}`,
    hash,
    short: shortHash(hash),
    status: "reversal",
  };
  all.push(reversal);
  write(all);
  return reversal;
}

/** Milliseconds left in an undo window, or 0. */
export function undoLeft(receipt) {
  return Math.max(0, new Date(receipt.undoable_until).getTime() - Date.now());
}

export function resetReceipts() {
  localStorage.removeItem(STORE_KEY);
}
