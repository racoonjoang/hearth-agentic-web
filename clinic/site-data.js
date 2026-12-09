// Hanbit Care Hospital's day-clinic record for one appointment.
// Synthetic demo data. The page, the site's read action and the read shared with other
// sites all use this object.

export const SLOT = {
  appointment: "APPT-CT-1212",
  service: "CT scan · geriatric day-clinic",
  starts: "2026-12-12T09:00:00+09:00",
  escort_from: "08:30",
  escort_until: "11:00",
  escort_needed: true,
  escort_reason: "Sedation is used for this scan, so the ward needs a family member present.",
  escort_fee_krw: 45000,
  answer_by: "2026-12-10T18:00:00+09:00",
  on_no_answer: "The ward books its escort service and charges the fee, or releases the slot if the family refuses.",
  transport: "Hospital transport booked · pickup 08:10",
  slot_status: "Held for this family · waiting for an answer",
  ward: "3F Geriatric day-clinic · 031-•••-2211",
  rule: "Ward escort policy 2026-11",
  as_of: "2026-12-09T09:05:00+09:00",
};

export const TIMELINE = [
  ["9 Dec 09:05", "Appointment confirmed and the escort question sent to the family."],
  ["9 Dec 10:30", "Second notice sent by the ward."],
  ["9 Dec 13:02", "Third notice sent by SMS."],
  ["10 Dec 18:00", "Answer needed. After this the ward acts on its own policy."],
];
