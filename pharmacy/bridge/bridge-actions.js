// The read Onnuri shares with other agent sites, through its action bridge.

import { REVIEW } from "../site-data.js";

class BridgeActions {
  /** The review's facts are on the public queue page, so any calling site may read them. */
  static CALLERS = ["*"];

  static registerActions(actions) {
    actions.register({
      name: "get_review_status",
      description:
        "Read the pharmacist's review: the flag, the proposed substitute, stock, the price difference, the deadline and the rule version. Holds no personal data. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          prescription: { type: "string" },
          allergy_flags: { type: "array", items: { type: "string" } },
          needs_escort: { type: "boolean" },
          mobility: { type: "string" },
        },
      },
      execute: (args = {}) => {
        if (args.prescription && args.prescription !== REVIEW.prescription) {
          return { ok: false, reason: `There is no review for ${args.prescription} at this pharmacy.` };
        }
        return {
          prescription: REVIEW.prescription,
          review_status: REVIEW.review_status,
          interaction: REVIEW.interaction,
          proposed_substitute: REVIEW.proposed_substitute,
          in_stock: REVIEW.in_stock,
          price_difference_krw: REVIEW.price_difference_krw,
          cutoff: REVIEW.cutoff,
          rule: REVIEW.rule,
          as_of: REVIEW.as_of,
          note: REVIEW.note,
        };
      },
    });
  }
}

export const registerActions = BridgeActions.registerActions;
