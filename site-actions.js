// The Hearth site's own operations, registered with the agent runtime.
// Only the names in agent-manifest.json -> actions.agentTools become website_<name> tools.
// Every one of them wraps a function on the page object, so the chat and the page's own
// buttons follow exactly the same rules.

import { App } from "./desk/app.js";

/**
 * Wraps the desk's page functions as actions.
 */
class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.approveAction());
    actions.register(SiteActions.declineAction());
    actions.register(SiteActions.askPeerAction());
    actions.register(SiteActions.undoAction());
  }

  static readStateAction() {
    return {
      name: "get_desk_state",
      description:
        "Read today's cards, their cost, deadline, undo window and state, the folded count and the facts about the person that may be shared. Call it before answering about the cards, and again in each turn that needs it: the visitor can also click the page. Changes nothing.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static approveAction() {
    return {
      name: "approve_card",
      description:
        "Run today's decision on one card. Call it only when the visitor asks to approve it, with the card id and the version from website_get_desk_state in the same turn: results from earlier turns are not kept. The browser asks the visitor to confirm first. It refuses a card that is already decided, past its deadline, or missing the peer check it needs, and says which button on the page completes it. Returns a hashed receipt with a 24-hour undo window. The demo records the approval on the desk; it has no live connection to the institution.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["cardId", "expectedVersion"],
        properties: {
          cardId: {
            type: "string",
            enum: ["card-1", "card-2", "card-3"],
            description: "The card id from website_get_desk_state.",
          },
          expectedVersion: {
            type: "integer",
            minimum: 0,
            description: "The version from website_get_desk_state in this turn. The desk refuses a mismatch.",
          },
        },
      },
      execute: (args) => App.page.approveCard(args.cardId, args.expectedVersion, { skipDialog: true }),
    };
  }

  static declineAction() {
    return {
      name: "decline_card",
      description:
        "Hold one card for today without approving it. Call it only when the visitor says not to do it. The card stays folded until the next reading and nothing is sent anywhere. Read website_get_desk_state in the same turn for the current version.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["cardId", "expectedVersion"],
        properties: {
          cardId: { type: "string", enum: ["card-1", "card-2", "card-3"], description: "The card id." },
          expectedVersion: { type: "integer", minimum: 0, description: "The version from this turn's read." },
        },
      },
      execute: (args) => App.page.declineCard(args.cardId, args.expectedVersion),
    };
  }

  static askPeerAction() {
    return {
      name: "ask_peer",
      description:
        "Ask the hospital, the pharmacy or the insurer behind one card, and return its own answer. Call it before approving a card that needs a fact only that institution holds, or when the visitor asks. The page shows a consent card with the destination, the request and every field that leaves, and the visitor decides; nothing is sent before that. Uses no model and costs nothing. Changes nothing on this desk.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["cardId"],
        properties: {
          cardId: {
            type: "string",
            enum: ["card-1", "card-2", "card-3"],
            description: "The card whose institution should be asked.",
          },
        },
      },
      execute: (args) => App.page.askPeer(args.cardId),
    };
  }

  static undoAction() {
    return {
      name: "undo_approval",
      description:
        "Reverse one approval inside its 24-hour window and write a second hashed receipt. Call it only when the visitor asks to undo a specific receipt. Read website_get_desk_state for the receipt ids.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["receiptId"],
        properties: {
          receiptId: { type: "string", minLength: 4, maxLength: 80, description: "The receipt id, such as rc_1a2b3c." },
        },
      },
      execute: (args) => App.page.undoApproval(args.receiptId),
    };
  }
}

export const registerActions = SiteActions.registerActions;
