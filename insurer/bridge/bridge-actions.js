// The read Saevit shares with other agent sites, through its action bridge.
// It runs in a hidden frame on this origin. Same data, same code, same answer as the page's
// own read action — no page state is involved.

import { BENEFIT } from "../site-data.js";

class BridgeActions {
  /** Only public figures, so any calling site may ask. */
  static CALLERS = ["*"];

  static registerActions(actions) {
    actions.register({
      name: "get_benefit_status",
      description:
        "Read the plan's remaining covered visits, the covered amount, the claim window and eligibility, the rule version and the as-of time. Holds no personal data. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          needs_escort: { type: "boolean" },
          allergy_flags: { type: "array", items: { type: "string" } },
          mobility: { type: "string" },
        },
      },
      execute: () => ({
        remaining_visits: BENEFIT.remaining_visits,
        covered_amount_krw: BENEFIT.covered_amount_krw,
        claim_deadline: BENEFIT.claim_deadline,
        claim_eligible: BENEFIT.claim_eligible,
        benefit_year_ends: BENEFIT.benefit_year_ends,
        rule: BENEFIT.rule,
        as_of: BENEFIT.as_of,
        note:
          `Covered visits are counted per calendar year. ${BENEFIT.remaining_visits} remain of ` +
          `${BENEFIT.covered_visits_per_year}. Filing and changes stay in the member's own account.`,
      }),
    });
  }
}

export const registerActions = BridgeActions.registerActions;
