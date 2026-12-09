// Saevit's site actions. One read, nothing else: this site publishes no write.
//
// The page's own figures and the action's answer come from the same object in
// site-data.js, so an agent can never see a number the member's page does not show.

import { BENEFIT } from "./site-data.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.benefitAction());
  }

  static benefitAction() {
    return {
      name: "get_benefit_status",
      description:
        "Read the plan's remaining covered visits, the covered amount, the claim window, the claim eligibility, the rule version and the reading's as-of time. Call it before answering anything about cover, claims or the premium. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          needs_escort: {
            type: "boolean",
            description: "Shared context from a calling site. This record does not use it.",
          },
          allergy_flags: {
            type: "array",
            items: { type: "string" },
            description: "Shared context from a calling site. This record does not use it.",
          },
          mobility: {
            type: "string",
            description: "Shared context from a calling site. This record does not use it.",
          },
        },
      },
      execute: () => SiteActions.benefit(),
    };
  }

  static benefit() {
    return {
      remaining_visits: BENEFIT.remaining_visits,
      covered_amount_krw: BENEFIT.covered_amount_krw,
      claim_deadline: BENEFIT.claim_deadline,
      claim_eligible: BENEFIT.claim_eligible,
      benefit_year_ends: BENEFIT.benefit_year_ends,
      rule: BENEFIT.rule,
      as_of: BENEFIT.as_of,
      note:
        `Covered visits are counted per calendar year. ${BENEFIT.remaining_visits} remain of ` +
        `${BENEFIT.covered_visits_per_year}. A claim must be filed by the deadline shown; ` +
        "this site keeps filing and changes in the member's own account.",
    };
  }
}

export const registerActions = SiteActions.registerActions;
