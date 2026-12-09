// The clinic page's figures, and its incoming link to the family's desk.

import { SLOT, TIMELINE } from "./site-data.js";
import { HEARTH_ORIGIN } from "./hearth-origin.js";
import { ActionBridgeClient } from "./runtime/action-transport.js";

const won = (amount) => "₩" + Number(amount).toLocaleString("en-US");

const tile = (label, value, sub, alert = false) =>
  `<div class="tile ${alert ? "alert" : ""}"><div class="label">${label}</div><div class="value">${value}</div><div class="sub">${sub}</div></div>`;

export function render() {
  document.querySelector("#tiles").innerHTML = [
    tile("Appointment", "12 Dec", `${SLOT.escort_from}–${SLOT.escort_until}`),
    tile("Slot", "Held", SLOT.slot_status),
    tile("Answer due", "Tomorrow", "18:00 KST", true),
    tile("Escort fee if the ward books it", won(SLOT.escort_fee_krw), "charged to the family"),
  ].join("");

  const rows = [
    ["Service", SLOT.service],
    ["Escort needed", SLOT.escort_needed ? `Yes · ${SLOT.escort_reason}` : "No"],
    ["Present from", `${SLOT.escort_from} to ${SLOT.escort_until}`],
    ["If nobody answers", SLOT.on_no_answer],
    ["Transport", SLOT.transport],
    ["Ward", SLOT.ward],
    ["Rule version", SLOT.rule],
    ["Timeline", TIMELINE.map(([at, what]) => `${at} — ${what}`).join(" · ")],
  ];
  document.querySelector("#facts").innerHTML = rows
    .map(([key, value]) => `<tr><th>${key}</th><td>${value}</td></tr>`)
    .join("");
}

/** Where the family's desk lives: its own origin if configured, else this origin, unless
 *  ?hearth= names another. */
function hearthBridgeUrl() {
  const override = new URLSearchParams(location.search).get("hearth");
  if (override && /^https?:\/\/[a-z0-9.:[\]-]+/i.test(override)) {
    return new URL("/bridge/action-bridge.html", override).href;
  }
  if (HEARTH_ORIGIN) {
    const origin = HEARTH_ORIGIN.endsWith("/") ? HEARTH_ORIGIN : `${HEARTH_ORIGIN}/`;
    return new URL("bridge/action-bridge.html", origin).href;
  }
  return new URL("../bridge/action-bridge.html", location.href).href;
}

async function askHearth() {
  const button = document.querySelector("#ask-hearth");
  const status = document.querySelector("#handoff-status");
  const out = document.querySelector("#handoff-out");
  button.disabled = true;
  status.textContent = "Contacting the Hearth desk…";
  const client = new ActionBridgeClient(hearthBridgeUrl(), "Hearth");
  try {
    await client.connect();
    const catalog = await client.request("catalog");
    const entry = catalog.find((item) => item.name === "get_desk_summary");
    if (!entry) throw new Error("The desk does not share get_desk_summary with this site.");
    const data = await client.request("execute", { name: entry.name, args: {}, requestId: crypto.randomUUID() });
    out.innerHTML = `
      <strong>The family's desk answered</strong>
      <dl>
        <dt>Escort confirmed</dt><dd>${data.escort_confirmed ? "Yes" : "Not yet"}</dd>
        <dt>Cards open</dt><dd>${data.open_cards} of ${data.cards_total}</dd>
        <dt>As of</dt><dd>${new Date(data.as_of).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Seoul" })} KST</dd>
      </dl>
      <p class="small">${data.note}</p>`;
    status.textContent = "Answered by the desk's own code on the desk's origin.";
  } catch (error) {
    out.innerHTML = `<p class="small">The desk could not answer: ${error.message} Nothing was assumed.</p>`;
    status.textContent = "No answer.";
  } finally {
    client.dispose();
    button.disabled = false;
  }
}

if (typeof document !== "undefined") {
  render();
  document.querySelector("#ask-hearth").addEventListener("click", askHearth);
}
