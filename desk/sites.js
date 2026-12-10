// Where each peer site lives, written by tools/set-origins.mjs.
//
// "" means the peer is a folder on this page's own origin: the folder layout
// (racoonjoang.github.io/hearth-agentic-web/clinic/), where the browser treats all four sites
// as one origin. The deployed configuration is the three hosts below instead.
//
// A full origin with a trailing slash means that institution is served from its own host, so
// the manifest fetch, the framed bridge and the caller check run across a real origin
// boundary. Run `node tools/set-origins.mjs --help` for the layouts this tool writes.
export const PEER_ORIGINS = {
  clinic: "https://hanbit-hearth.netlify.app/",
  pharmacy: "https://onnuri-hearth.netlify.app/",
  insurer: "https://saevit-hearth.netlify.app/",
};
