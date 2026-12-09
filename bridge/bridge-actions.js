// The reads Hearth shares with other agent sites, through its action bridge.
//
// The build names this file in bridge/agent-manifest.json. When the hospital's page asks
// the family's desk something, this code runs in a hidden frame on Hearth's origin — no
// page here, no page state, only what the desk publishes.
//
// What goes out is only what the desk's cards already say in public: which of today's
// three are still open, and whether the escort for the scan was confirmed. No name, no
// diagnosis, no amount, nothing from the private record.

import { compileDay } from "../desk/engine.js";
import * as receiptStore from "../desk/receipts.js";
import { DEMO_NOW } from "../desk/app-clock.js";

class BridgeActions {
  /** Every site may ask: the answer is the same for anyone, and holds no private field. */
  static CALLERS = ["*"];

  static registerActions(actions) {
    actions.register(BridgeActions.summaryAction());
  }

  static summaryAction() {
    return {
      name: "get_desk_summary",
      description:
        "Read what the family's desk has decided today: which of the three cards are still open, and whether the escort for the 12 December scan is confirmed. Holds no personal data. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => BridgeActions.summary(),
    };
  }

  static summary() {
    const day = compileDay(DEMO_NOW);
    const latest = receiptStore.receipts();
    const byCard = new Map();
    for (const record of latest) {
      if (record.kind === "hearth.approval/v1") byCard.set(record.card_id, record);
    }
    const cards = day.cards.map((card) => {
      const record = byCard.get(card.id);
      return {
        id: card.id,
        lane: card.lane,
        title: card.title,
        state: record && record.status === "approved" ? "approved" : "open",
        action: card.action.name,
      };
    });
    return {
      as_of: DEMO_NOW.toISOString(),
      desk: "Hearth · family desk",
      cards_total: cards.length,
      open_cards: cards.filter((card) => card.state === "open").length,
      escort_confirmed: cards.some((card) => card.action === "confirm_escort" && card.state === "approved"),
      cards,
      note: "Public card states only. Amounts, names and the private record stay on the desk's own page.",
    };
  }
}

export const registerActions = BridgeActions.registerActions;
