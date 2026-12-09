// Onnuri's site actions: one read of the review's own state.

import { REVIEW } from "./site-data.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.reviewAction());
  }

  static reviewAction() {
    return {
      name: "get_review_status",
      description:
        "Read the pharmacist's review: the flag and its severity, the proposed substitute, whether it is in stock, the price difference, the answer deadline and the rule version. Call it before answering about the medication review. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          prescription: { type: "string", description: "The prescription reference, such as RX-88213." },
          allergy_flags: { type: "array", items: { type: "string" }, description: "Shared context from a calling site, used for the allergy check." },
          needs_escort: { type: "boolean", description: "Shared context from a calling site." },
          mobility: { type: "string", description: "Shared context from a calling site." },
        },
      },
      execute: (args) => SiteActions.review(args),
    };
  }

  static review(args = {}) {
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
      pharmacist: REVIEW.pharmacist,
      cutoff: REVIEW.cutoff,
      rule: REVIEW.rule,
      as_of: REVIEW.as_of,
      note: REVIEW.note,
    };
  }
}

export const registerActions = SiteActions.registerActions;
