// Renders the pharmacy review from the same object the agent reads.

import { REVIEW, CHECKS } from "./site-data.js";

const won = (amount) =>
  (amount < 0 ? "−₩" : "₩") + Math.abs(Number(amount)).toLocaleString("en-US");

const tile = (label, value, sub, alert = false) =>
  `<div class="tile ${alert ? "alert" : ""}"><div class="label">${label}</div><div class="value">${value}</div><div class="sub">${sub}</div></div>`;

export function render() {
  document.querySelector("#tiles").innerHTML = [
    tile("Flagged interaction", "1", "high severity", true),
    tile("Substitute", "Ready", REVIEW.in_stock ? "in stock today" : "not in stock"),
    tile("Price difference", won(REVIEW.price_difference_krw), "per box, against the flagged item"),
    tile("Family answer due", "Tomorrow", "12:00 KST"),
  ].join("");

  const rows = [
    ["Prescription", REVIEW.prescription],
    ["Ordered by", REVIEW.origin_prescriber],
    ["Review status", REVIEW.review_status],
    ["Flag", REVIEW.interaction],
    ["Proposed substitute", REVIEW.proposed_substitute],
    ["Pharmacist", REVIEW.pharmacist],
    ["Answer due", new Date(REVIEW.cutoff).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Seoul" }) + " KST"],
    ["Rule version", REVIEW.rule],
    ["As of", new Date(REVIEW.as_of).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Seoul" }) + " KST"],
  ];
  document.querySelector("#facts").innerHTML = rows
    .map(([key, value]) => `<tr><th>${key}</th><td>${value}</td></tr>`)
    .join("");

  document.querySelector("#checks").innerHTML = CHECKS.map(
    ([name, result, why]) => `<tr><th>${name}</th><td><strong>${result}</strong><br><span class="small">${why}</span></td></tr>`
  ).join("");
}

if (typeof document !== "undefined") render();
