// The optional model. A visitor's own key, a visitor's own router (spec §4, BYOK).
//
// The model has one narrow job: rewrite the wording of a card the deterministic engine has
// already built. It never chooses the order, the amount, the deadline, or whether a card
// may be approved, and it never sees the private record. What it receives is exactly what
// the inspector shows: the allow-listed fields of this request.

import { project } from "./sly.js";

const SETTINGS_KEY = "hearth.model.v1";

export const ROUTERS = [
  {
    id: "otari",
    name: "Otari (hosted, default)",
    base_url: "https://api.otari.ai/api/v1",
    model: "alibaba/qwen3.8-flash",
    note: "The router named in this site's manifest. A key from otari.ai.",
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    base_url: "https://openrouter.ai/api/v1",
    model: "",
    note: "A key from openrouter.ai. Type a model name, such as the one on its model page.",
  },
  {
    id: "gemini",
    name: "Google Gemini (OpenAI-compatible)",
    base_url: "https://generativelanguage.googleapis.com/v1beta/openai",
    model: "",
    note: "A key from Google AI Studio. Type the model name from Google's model list, such as the current flash model.",
  },
  {
    id: "openai",
    name: "OpenAI-compatible endpoint",
    base_url: "",
    model: "",
    note: "Any endpoint that speaks /chat/completions and allows browser calls.",
  },
];

/** Stored settings for this origin, or the default router with no key. */
export function settings() {
  try {
    const stored = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "null");
    if (stored) return stored;
  } catch {
    // A broken entry is treated as no settings.
  }
  return { router: "otari", base_url: ROUTERS[0].base_url, model: ROUTERS[0].model, key: "" };
}

export function saveSettings(next) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
}

export function deleteSettings() {
  localStorage.removeItem(SETTINGS_KEY);
}

export function hasKey() {
  return Boolean(settings().key);
}

/** Last four characters only, for the status line. Never the key itself. */
export function keyHint() {
  const value = settings().key || "";
  return value ? `…${value.slice(-4)}` : "no key";
}

/**
 * The exact request body that would be sent, built from allow-listed fields only.
 */
export function promptFor(card, peerId) {
  const projection = project(peerId || card.action.network);
  const facts = {
    lane: card.lane_label,
    institution: card.who.institution,
    alert: card.title,
    what_is_asked: card.asks,
    deadline: card.deadline.text,
    cost_now_krw: card.cost.now,
    at_stake_krw: card.cost.at_stake,
    if_skipped: card.if_skipped.text,
    reversible: card.reversible,
    evidence: { as_of: card.evidence.as_of, rule: card.evidence.rule, ref: card.evidence.ref },
    shared_facts_about_the_person: projection.allowed,
  };
  return {
    projection,
    messages: [
      {
        role: "system",
        content:
          "You write one short paragraph for a family caregiver reading a decision card. " +
          "Use only the facts given. Do not give medical advice, do not recommend a treatment, " +
          "and do not change any number, date or order. Two sentences at most. Plain, calm English.",
      },
      {
        role: "user",
        content: JSON.stringify(facts),
      },
    ],
  };
}

/**
 * Ask the visitor's own model to rewrite a card's sentence.
 *
 * @returns {Promise<{text: string, request: object, response_status: number}>}
 */
export async function rewrite(card, peerId) {
  const config = settings();
  if (!config.key) throw new Error("No key is saved for this site.");
  if (!config.base_url || !config.model) throw new Error("Choose a router and a model first.");
  const prompt = promptFor(card, peerId);
  const body = {
    model: config.model,
    messages: prompt.messages,
    temperature: 0.2,
    max_tokens: 180,
    stream: false,
  };
  const endpoint = config.base_url.replace(/\/$/, "") + "/chat/completions";
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.key}`,
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`The model router answered ${response.status}. Nothing was changed.`);
  }
  const data = await response.json();
  const text = data?.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error("The router returned no text. Nothing was changed.");
  return {
    text,
    request: { endpoint, body: { ...body, messages: prompt.messages } },
    projection: prompt.projection,
    response_status: response.status,
  };
}
