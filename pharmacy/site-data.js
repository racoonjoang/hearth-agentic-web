// Onnuri Pharmacy's review record for one prescription. Synthetic demo data.

export const REVIEW = {
  prescription: "RX-88213",
  origin_prescriber: "Hanbit Care Hospital · discharge medication order, 8 December",
  review_status: "Flagged by the pharmacist · waiting for the family's go-ahead",
  interaction: "The new painkiller (ibuprofen 400 mg) with the blood thinner already on the list (warfarin 2 mg): bleeding risk, high severity, drug check v4.2",
  proposed_substitute: "Acetaminophen 500 mg, three times a day as written on the order",
  substitute_ready: true,
  in_stock: true,
  price_difference_krw: -2400,
  pharmacist: "Ji-won Seo, pharmacist (licence KR-•••-4471)",
  cutoff: "2026-12-10T12:00:00+09:00",
  rule: "Drug interaction check v4.2",
  as_of: "2026-12-09T09:55:00+09:00",
  note:
    "The pharmacist cannot act on her own flag. The family's approval lets her run her own review and dispense the substitute; the clinical judgment stays with her.",
};

export const CHECKS = [
  ["Dose against the order", "Passed", "The substitute is written on the same order."],
  ["Allergy list", "Penicillin only", "The substitute is not a penicillin."],
  ["Interaction with the current list", "One flag", "The flagged item is the new painkiller, not the substitute."],
  ["Stock", "In stock", "Same-day dispensing from the store."],
];
