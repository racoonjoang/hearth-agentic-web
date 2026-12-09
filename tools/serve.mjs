// A static server for local checks of the four sites.
//
//   node tools/serve.mjs --port 8080
//   node tools/serve.mjs --port 8081        # the peer sites, as a second origin
//
// It differs from `python3 -m http.server` in the two ways the spec needs: the public
// agent artifacts are served with `Access-Control-Allow-Origin: *` at any depth (so a desk
// on one origin can read a peer's manifest and network file on another), and nothing is
// ever served with a framing header (so a peer's action bridge can load in a hidden frame).
// This matches what GitHub Pages does for a hosted copy.

import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import http from "node:http";
import path from "node:path";

const ROOT = path.resolve(process.env.SERVE_ROOT || path.join(import.meta.dirname, ".."));

function arg(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  return index > 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}

const PORT = Number(arg("port", process.env.PORT || 8080));
const HOST = arg("host", process.env.HOST || "127.0.0.1");

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
};

/** Files any caller may read across origins, at any depth. */
const isPublicArtifact = (urlPath) =>
  /\/(agent-manifest|agent-mcp|links)\.json$/.test(urlPath) ||
  /\.network\.json$/.test(urlPath) ||
  /\/\.well-known\/[^/]+\.json$/.test(urlPath);

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${HOST}:${PORT}`);
  let pathname = decodeURIComponent(url.pathname);
  if (pathname.endsWith("/")) pathname += "index.html";
  const file = path.join(ROOT, pathname);
  if (!file.startsWith(ROOT)) {
    response.writeHead(403).end("Forbidden");
    return;
  }
  let info;
  try {
    info = await stat(file);
    if (info.isDirectory()) {
      response.writeHead(301, { Location: pathname + "/" }).end();
      return;
    }
  } catch {
    response.writeHead(404, { "Content-Type": "text/plain" }).end("Not found");
    return;
  }
  const headers = {
    "Content-Type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream",
    "Cache-Control": "no-store",
  };
  if (isPublicArtifact(pathname)) headers["Access-Control-Allow-Origin"] = "*";
  if (isPublicArtifact(pathname) && request.method === "OPTIONS") {
    headers["Access-Control-Allow-Methods"] = "GET, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type";
  }
  if (pathname.endsWith("/runtime/sandbox-worker.js")) {
    headers["Content-Security-Policy"] = "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'";
  }
  response.writeHead(200, headers);
  createReadStream(file).pipe(response);
});

server.listen(PORT, HOST, () => {
  console.log(`Hearth local server: http://${HOST}:${PORT}/  (root ${ROOT})`);
});
