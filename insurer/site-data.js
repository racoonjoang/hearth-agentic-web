// Saevit Long-term Care's member record for one plan, as the page shows it.
//
// Synthetic demo data. The page, the site's read action and the read shared with other
// agent sites all read this one object, so what a peer's agent receives is exactly what
// the member's own page shows.

export const BENEFIT = {
  plan: "Saevit Long-term Care · Standard plan",
  member_reference: "LTC-2024-0917",
  covered_visits_per_year: 24,
  covered_visits_used: 22,
  remaining_visits: 2,
  covered_amount_krw: 84000,
  private_rate_krw: 84000,
  claim_deadline: "2026-12-12T18:00:00+09:00",
  benefit_year_ends: "2026-12-31T23:59:59+09:00",
  claim_eligible: true,
  premium_krw: 68400,
  rule: "LTC benefit schedule 2026-B",
  as_of: "2026-12-08T17:40:00+09:00",
  updated_by: "Saevit claims system",
};

export const NOTES = [
  "A claim filed before the deadline is processed in two working days.",
  "Visits dated after 31 December count against the 2027 year.",
  "Nothing on this page can approve, prescribe or advise on care.",
];
