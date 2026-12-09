// The read Hanbit shares with other agent sites, through its action bridge.

import { SLOT } from "../site-data.js";

class BridgeActions {
  /** The slot's state is on the public ward page, so any calling site may read it. */
  static CALLERS = ["*"];

  static registerActions(actions) {
    actions.register({
      name: "get_slot_status",
      description:
        "Read the CT appointment's slot state, whether an escort is needed, the escort fee, the answer deadline and the rule version. Holds no personal data. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          appointment: { type: "string" },
          needs_escort: { type: "boolean" },
          mobility: { type: "string" },
          allergy_flags: { type: "array", items: { type: "string" } },
        },
      },
      execute: (args = {}) => {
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
          rule: SLOT.rule,
          as_of: SLOT.as_of,
          note: SLOT.on_no_answer,
        };
      },
    });
  }
}

export const registerActions = BridgeActions.registerActions;
