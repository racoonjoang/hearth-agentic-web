// Point each of the four Hearth sites at its own host, then rebuild.
//
//   node tools/set-origins.mjs --github          # the folder layout on GitHub Pages: one origin, subpaths
//   node tools/set-origins.mjs --local-multi     # four origins on this machine, one port each
//   node tools/set-origins.mjs --desk URL --clinic URL --pharmacy URL --insurer URL
//   node tools/set-origins.mjs --stage dist/multi-origin   # (after any of the above) write
//                                                          # the four folders + _headers
//
// Unlike tools/set-origin.mjs, which moves one hosted base, this tool gives every site its own
// base URL. A peer served from another host is a genuinely different origin to the browser, so
// the manifest fetch, the framed bridge and the caller-origin check run across a real boundary.
//
// What it rewrites (nothing else):
//   hearth_desk.hocon          the three peer network URLs (link labels and tools)
//   clinic|pharmacy|insurer .hocon   the desk's network URL
//   agent-manifest.json        allowed_peers: the three peer origins
//   clinic/agent-manifest.json allowed_peers: the desk origin
//   desk/sites.js              where each peer lives ("" = a folder on this origin)
//   clinic/hearth-origin.js    where the desk lives ("" = one folder up on this origin)
import { readFile, writeFile, mkdir, cp, rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const GITHUB = {
  desk: "https://racoonjoang.github.io/hearth-agentic-web/",
  clinic: "https://racoonjoang.github.io/hearth-agentic-web/clinic/",
  pharmacy: "https://racoonjoang.github.io/hearth-agentic-web/pharmacy/",
  insurer: "https://racoonjoang.github.io/hearth-agentic-web/insurer/",
};
const LOCAL_MULTI = {
  desk: "http://127.0.0.1:8080/",
  clinic: "http://127.0.0.1:8081/",
  pharmacy: "http://127.0.0.1:8082/",
  insurer: "http://127.0.0.1:8083/",
};
const PEERS = ["clinic", "pharmacy", "insurer"];

const argv = process.argv.slice(2);
const flag = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : null;
};
const has = (name) => argv.includes(`--${name}`);

if (has("help") || argv.length === 0) {
  console.log(await readFile(path.join(import.meta.dirname, "set-origins.mjs"), "utf8").then((t) => t.split("\n").slice(0, 18).join("\n").replace(/^\/\/ ?/gm, "")));
  process.exit(0);
}

const stageDir = flag("stage");

let layout;
if (has("github")) layout = GITHUB;
else if (has("local-multi")) layout = LOCAL_MULTI;
else {
  layout = {};
  for (const site of ["desk", ...PEERS]) {
    const value = flag(site);
    if (!value) {
      console.error(`Missing --${site} URL. Use --github, --local-multi, or all four --<site> URLs.`);
      process.exit(1);
    }
    layout[site] = value.endsWith("/") ? value : `${value}/`;
  }
}

const normalise = (url) => url.replace(/\/+$/, "");
const sameOriginUnder = (child, parent) => {
  const c = new URL(child);
  const p = new URL(parent);
  return c.origin === p.origin && (c.pathname + "/").startsWith(p.pathname.endsWith("/") ? p.pathname : p.pathname + "/");
};

// --- 1. the two hocon families: every URL that names a network -----------------------
async function rewriteHocon(file, pattern, replacement) {
  const full = path.join(ROOT, file);
  const before = await readFile(full, "utf8");
  const after = before.replace(pattern, replacement);
  if (after !== before) {
    await writeFile(full, after, "utf8");
    console.log(`rewrote ${file}`);
  }
  return after !== before;
}

for (const site of PEERS) {
  await rewriteHocon(
    "hearth_desk.hocon",
    new RegExp(`https?://[^\\s"',]+/${site}_desk`, "g"),
    `${normalise(layout[site])}/${site}_desk`
  );
  await rewriteHocon(
    `${site}/${site}_desk.hocon`,
    /https?:\/\/[^\s"',]+\/hearth_desk/g,
    `${normalise(layout.desk)}/hearth_desk`
  );
}

// --- 2. the manifests' allowed_peers ------------------------------------------------
async function setAllowedPeers(file, origins) {
  const full = path.join(ROOT, file);
  const text = await readFile(full, "utf8");
  const list = JSON.stringify(origins).replace(/","/g, '", "');
  const after = text.replace(/"allowed_peers":\s*\[[^\]]*\]/, `"allowed_peers": ${list}`);
  if (after === text) return;
  await writeFile(full, after, "utf8");
  console.log(`rewrote ${file} allowed_peers -> ${origins.join(", ") || "(none)"}`);
}

await setAllowedPeers("agent-manifest.json", [...new Set(PEERS.map((site) => new URL(layout[site]).origin))]);
await setAllowedPeers("clinic/agent-manifest.json", [new URL(layout.desk).origin]);

// --- 3. the two page-level config modules -------------------------------------------
const peerModule = `// Where each peer site lives, written by tools/set-origins.mjs.
//
// "" means the peer is a folder on this page's own origin: the folder layout
// (racoonjoang.github.io/hearth-agentic-web/clinic/), where the browser treats all four sites
// as one origin. The deployed configuration is the three hosts below instead.
//
// A full origin with a trailing slash means that institution is served from its own host, so
// the manifest fetch, the framed bridge and the caller check run across a real origin
// boundary. Run \`node tools/set-origins.mjs --help\` for the layouts this tool writes.
export const PEER_ORIGINS = {
${PEERS.map((site) => `  ${site}: "${sameOriginUnder(layout[site], layout.desk) ? "" : layout[site]}",`).join("\n")}
};
`;
const hearthModule = (origin) => `// Where the family's desk lives, written by tools/set-origins.mjs.
//
// "" means the desk is one folder up on this site's own origin (the hosted subpath layout).
// A full origin with a trailing slash means the desk is served from its own host, and this
// page reaches it across an origin boundary — the browser enforces it, not this code.
export const HEARTH_ORIGIN = ${origin ? `"${origin}"` : '""'};
`;

await writeFile(path.join(ROOT, "desk", "sites.js"), peerModule, "utf8");
await writeFile(
  path.join(ROOT, "clinic", "hearth-origin.js"),
  hearthModule(sameOriginUnder(layout.clinic, layout.desk) ? "" : layout.desk),
  "utf8"
);
console.log("wrote desk/sites.js and clinic/hearth-origin.js");

// --- 4. rebuild the published networks ----------------------------------------------
execFileSync("sh", [path.join(ROOT, "tools", "build.sh")], { stdio: "inherit", env: process.env });

// --- 5. optional: stage one folder per site, ready to drop on a host -----------------
if (stageDir) {
  const out = path.resolve(ROOT, stageDir);
  await rm(out, { recursive: true, force: true });
  const siteFiles = {
    desk: ["index.html", "network.html", "styles.css", "assistant.css", "site.js", "site-actions.js", "agent-mcp.json", "agent-manifest.json", "links.json", "hearth_desk.network.json", "README.md", "SUBMISSION.md", "desk", "bridge", "runtime", ".well-known", ".nojekyll"],
    clinic: ["index.html", "styles.css", "site.js", "site-actions.js", "site-data.js", "site-ui.js", "hearth-origin.js", "agent-mcp.json", "agent-manifest.json", "links.json", "clinic_desk.network.json", "bridge", "runtime", ".well-known"],
    pharmacy: ["index.html", "styles.css", "site.js", "site-actions.js", "site-data.js", "site-ui.js", "agent-mcp.json", "agent-manifest.json", "links.json", "pharmacy_desk.network.json", "bridge", "runtime", ".well-known"],
    insurer: ["index.html", "styles.css", "site.js", "site-actions.js", "site-data.js", "site-ui.js", "agent-mcp.json", "agent-manifest.json", "links.json", "insurer_desk.network.json", "bridge", "runtime", ".well-known"],
  };
  const headers = (network) => `# Netlify / Cloudflare Pages: the agent artifacts are public, and a caller on another
# origin has to be able to read them. GitHub Pages sends these itself; these hosts do not.
/agent-manifest.json
  Access-Control-Allow-Origin: *
/${network}.network.json
  Access-Control-Allow-Origin: *
/links.json
  Access-Control-Allow-Origin: *
/agent-mcp.json
  Access-Control-Allow-Origin: *
/.well-known/nsdeploy.json
  Access-Control-Allow-Origin: *
/.well-known/nsdeploy-agent.json
  Access-Control-Allow-Origin: *
/runtime/sandbox-worker.js
  Content-Security-Policy: default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'
`;
  for (const [site, files] of Object.entries(siteFiles)) {
    const dir = path.join(out, site);
    await mkdir(dir, { recursive: true });
    for (const entry of files) {
      await cp(path.join(ROOT, site === "desk" ? "." : site, entry), path.join(dir, entry), { recursive: true }).catch(() => {});
    }
    await writeFile(path.join(dir, "_headers"), headers(`${site === "desk" ? "hearth" : site}_desk`), "utf8");
    // Netlify drops folders whose name starts with a dot from a dropped bundle, so the two
    // discovery files are published a second time under a plain folder, with _redirects
    // answering /.well-known/… where GitHub Pages serves the real files.
    await mkdir(path.join(dir, "wellknown"), { recursive: true });
    for (const name of ["nsdeploy.json", "nsdeploy-agent.json"]) {
      await cp(path.join(ROOT, site === "desk" ? "." : site, ".well-known", name), path.join(dir, "wellknown", name)).catch(() => {});
    }
    await writeFile(
      path.join(dir, "_redirects"),
      `/.well-known/nsdeploy.json        /wellknown/nsdeploy.json        200
/.well-known/nsdeploy-agent.json  /wellknown/nsdeploy-agent.json  200
`,
      "utf8"
    );
    console.log(`staged ${path.relative(ROOT, dir)}/`);
  }
  console.log(`\nFour folders under ${path.relative(ROOT, out)}/ — each one is a complete site.`);
}

console.log(`\ndesk    ${layout.desk}`);
for (const site of PEERS) console.log(`${site.padEnd(7)} ${layout[site]}`);
