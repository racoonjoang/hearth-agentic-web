// Asking a peer site, without a model in the loop.
//
// Two mechanisms run here, both from the published spec:
//
// 1. The peer's `agent-manifest.json` and network definition are fetched and validated
//    (spec §3.2), so the desk can say which network answered and hash what it read.
// 2. The peer's shared read is executed by the peer's own code, on the peer's origin, in
//    the peer's action bridge (the runtime's cross-site action transport). The desk never
//    runs a peer's page code in its own context.
//
// Nothing is fetched until the visitor allows it on the desk's consent card, and every
// request leaves with only the fields an allow rule names (desk/sly.js).

import { SOURCES } from "./data.js";
import { PEER_ORIGINS } from "./sites.js";
import { project } from "./sly.js";
import { digest } from "./receipts.js";
import { ActionBridgeClient } from "../runtime/action-transport.js";

/** What each peer is asked, and which of its shared reads answers. */
export const PEER_CALLS = {
  insurer: {
    action: "get_benefit_status",
    purpose: "Check the remaining covered visits and the claim window on the long-term care plan.",
    args: {},
  },
  clinic: {
    action: "get_slot_status",
    purpose: "Check that the 12 December CT slot is still held and what the ward needs from the family.",
    args: { appointment: "APPT-CT-1212" },
  },
  pharmacy: {
    action: "get_review_status",
    purpose: "Check the pharmacist's review, her proposed substitute and whether it is in stock.",
    args: { prescription: "RX-88213" },
  },
};

/**
 * `?peers=` names a host for the peers, in one of two forms:
 *
 *   ?peers=127.0.0.1:8081                                  one host, each peer in its folder
 *   ?peers=clinic=127.0.0.1:8081,pharmacy=127.0.0.1:8082    one host per peer
 *
 * A bare host keeps the peer's folder path (the two-port demo); an absolute origin replaces
 * the base entirely, which is what a real per-site deployment looks like.
 */
function peerHostOverride(peerId) {
  try {
    const raw = new URLSearchParams(location.search).get("peers");
    if (!raw) return null;
    for (const part of raw.split(",")) {
      const [name, value] = part.includes("=") ? part.split("=", 2) : ["*", part];
      if (name.trim() !== "*" && name.trim() !== peerId) continue;
      const host = (value || "").trim();
      if (!/^(https?:\/\/)?[a-z0-9.:\[\]-]+$/i.test(host)) return null;
      return host;
    }
    return null;
  } catch {
    return null;
  }
}

/** The peer's base: its own origin when one is configured, else its folder on this origin. */
function siteBase(peerId) {
  const source = SOURCES[peerId];
  if (!source || !source.site) throw new Error(`No site is published for ${peerId}.`);
  const override = peerHostOverride(peerId);
  if (override) {
    if (/^https?:\/\//i.test(override)) {
      return new URL(override.endsWith("/") ? override : `${override}/`);
    }
    const url = new URL(source.site, document.baseURI);
    url.host = override;
    return url;
  }
  const own = PEER_ORIGINS[peerId];
  if (own) return new URL(own.endsWith("/") ? own : `${own}/`);
  return new URL(source.site, document.baseURI);
}

function networkName(peerId) {
  return SOURCES[peerId].network.split("/").pop();
}

export function networkUrl(peerId) {
  return new URL(networkName(peerId), siteBase(peerId)).href.replace(/\/$/, "");
}

export function bridgeUrl(peerId) {
  return new URL("bridge/action-bridge.html", siteBase(peerId)).href;
}

/**
 * Work out exactly what a request would contain, for the consent card and the inspector.
 * Nothing is sent here.
 */
export function plan(peerId, card) {
  const call = PEER_CALLS[peerId];
  const source = SOURCES[peerId];
  const projection = project(networkName(peerId));
  const base = siteBase(peerId);
  const request = card?.action?.request || call.purpose;
  const payload = {
    ...projection.allowed,
    ...(call.args || {}),
  };
  return {
    peer: peerId,
    label: source.short,
    institution: source.name,
    origin: base.origin,
    bridge: bridgeUrl(peerId),
    network: networkUrl(peerId),
    action: call.action,
    purpose: call.purpose,
    request,
    payload,
    projection,
  };
}

/**
 * Fetch and validate a peer's published network, so the desk can show where the answer
 * came from and hash the definition it answered under.
 */
export async function readNetwork(peerId) {
  const networkUrlValue = networkUrl(peerId);
  // The site base is the folder that holds the manifest: the network name is its last segment.
  const base = new URL(networkUrlValue.replace(/\/[^/]+$/, "/"));
  const networkNameValue = networkUrlValue.split("/").pop();
  const manifestUrl = new URL("agent-manifest.json", base);
  const response = await fetch(manifestUrl.href, { credentials: "omit" });
  if (!response.ok) throw new Error(`The peer's manifest answered ${response.status}.`);
  const manifest = await response.json();
  const entry = (manifest.networks || []).find((network) => network.name === networkNameValue);
  if (!entry) throw new Error(`The peer publishes no network named ${networkNameValue}.`);
  const networkResponse = await fetch(new URL(entry.hocon, base).href, { credentials: "omit" });
  if (!networkResponse.ok) throw new Error(`The peer's network file answered ${networkResponse.status}.`);
  const text = await networkResponse.text();
  const network = JSON.parse(text);
  const names = new Set((network.tools || []).map((tool) => tool.name));
  if (!entry.front_man || !names.has(entry.front_man)) {
    throw new Error(`The peer's front agent ${entry.front_man} is not in its network.`);
  }
  return {
    manifest_url: manifestUrl.href,
    network_url: new URL(entry.hocon, base).href,
    network: networkNameValue,
    front_man: entry.front_man,
    agents: [...names],
    definition_hash: await digest(text),
    brand: manifest.brand || entry.name,
  };
}

/**
 * Ask the peer's shared read through its action bridge.
 *
 * @param {object} planValue the plan from plan().
 * @returns {{data: object, catalog: object[], network: object}}
 */
export async function ask(planValue) {
  const network = await readNetwork(planValue.peer);
  const client = new ActionBridgeClient(planValue.bridge, planValue.label);
  try {
    await client.connect();
    const catalog = await client.request("catalog");
    const entry = catalog.find((item) => item.name === planValue.action);
    if (!entry) {
      throw new Error(`${planValue.label} does not share ${planValue.action} with this site.`);
    }
    const data = await client.request("execute", {
      name: entry.name,
      args: { ...planValue.args, ...planValue.payload },
      requestId: crypto.randomUUID(),
    });
    return { data, catalog, network };
  } finally {
    client.dispose();
  }
}
