// Where the family's desk lives, written by tools/set-origins.mjs.
//
// "" means the desk is one folder up on this site's own origin (the hosted subpath layout).
// A full origin with a trailing slash means the desk is served from its own host, and this
// page reaches it across an origin boundary — the browser enforces it, not this code.
export const HEARTH_ORIGIN = "https://racoonjoang.github.io/hearth-agentic-web/";
