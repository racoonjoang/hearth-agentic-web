// Hanbit's site actions: one read of the appointment's own state.

import { SLOT } from "./site-data.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.slotAction());
  }

  static slotAction() {
    return {
      name: "get_slot_status",
      description:
        "Read the CT appointment's slot state, whether an escort is needed and why, the escort fee, the answer deadline, the transport booking and the rule version. Call it before answering about the appointment or the escort. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          appointment: {
            type: "string",
            description: "The appointment reference from the calling site, such as APPT-CT-1212.",
          },
          needs_escort: { type: "boolean", description: "Shared context from a calling site." },
          mobility: { type: "string", description: "Shared context from a calling site." },
          allergy_flags: { type: "array", items: { type: "string" }, description: "Shared context from a calling site." },
        },
      },
      execute: (args) => SiteActions.slot(args),
    };
  }

  static slot(args = {}) {
    if (args.appointment && args.appointment !== SLOT.appointment) {
      return { ok: false, reason: `The ward holds no appointment ${args.appointment}.` };
    }
    return {
      appointment: SLOT.appointment,
      slot_status: SLOT.slot_status,
      escort_needed: SLOT.escort_needed,
      escort_window: `${SLOT.escort_from}–${SLOT.escort_until} on 12 December`,
      escort_fee_krw: SLOT.escort_fee_krw,
      cutoff: SLOT.answer_by,
      transport: SLOT.transport,
      rule: SLOT.rule,
      as_of: SLOT.as_of,
      note: SLOT.on_no_answer,
    };
  }
}

export const registerActions = SiteActions.registerActions;
