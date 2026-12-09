// Renders the insurer's member record from the one data object the agent also reads.

import { BENEFIT, NOTES } from "./site-data.js";

const won = (amount) => "₩" + Number(amount).toLocaleString("en-US");

const tile = (label, value, sub, alert = false) =>
  `<div class="tile ${alert ? "alert" : ""}"><div class="label">${label}</div><div class="value">${value}</div><div class="sub">${sub}</div></div>`;

export function render() {
  document.querySelector("#tiles").innerHTML = [
    tile("Remaining visits", BENEFIT.remaining_visits, `of ${BENEFIT.covered_visits_per_year} a year`),
    tile("Covered care left", won(BENEFIT.remaining_visits * BENEFIT.covered_amount_krw), `${won(BENEFIT.covered_amount_krw)} a visit`),
    tile("Claim window", "12 Dec", "filed by 18:00 KST", true),
    tile("Benefit year ends", "31 Dec", "then the count starts again"),
  ].join("");

  const rows = [
    ["Plan", BENEFIT.plan],
    ["Member reference", BENEFIT.member_reference],
    ["Visits used", `${BENEFIT.covered_visits_used} of ${BENEFIT.covered_visits_per_year}`],
    ["Claim eligible", BENEFIT.claim_eligible ? "Yes, for visits dated in 2026" : "No"],
    ["Private rate after the cover runs out", won(BENEFIT.private_rate_krw) + " a visit"],
    ["Monthly premium", won(BENEFIT.premium_krw)],
    ["Rule version", BENEFIT.rule],
  ];
  document.querySelector("#facts").innerHTML = rows
    .map(([key, value]) => `<tr><th>${key}</th><td>${value}</td></tr>`)
    .join("");
  document.querySelector("#facts").insertAdjacentHTML(
    "beforeend",
    NOTES.map((note) => `<tr><th>Note</th><td>${note}</td></tr>`).join("")
  );
  document.querySelector("#as-of").textContent = `As of ${new Date(BENEFIT.as_of).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Seoul",
  })} KST · ${BENEFIT.updated_by}`;
}

if (typeof document !== "undefined") render();
