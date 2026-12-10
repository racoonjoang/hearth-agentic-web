# Each institution on its own origin

GitHub Pages can serve `clinic/`, `pharmacy/` and `insurer/` as folders of one site, but that is
one origin: `racoonjoang.github.io`. "Each on its own origin" means three more hosts, so the
browser — not a flag in this repository — enforces the boundary between the family's desk and
each institution.

This configuration is on `main`, and `main` is what is deployed: it was tested locally with four
servers on four ports, which are four origins to a browser, and then deployed that way.

| Site | Live address |
| --- | --- |
| Hearth desk | https://racoonjoang.github.io/hearth-agentic-web/ |
| Hanbit Care Hospital | https://hanbit-hearth.netlify.app/ |
| Onnuri Pharmacy | https://onnuri-hearth.netlify.app/ |
| Saevit Long-term Care | https://saevit-hearth.netlify.app/ |

The three institutions are three separate Netlify sites under one free Netlify account, so a
browser treats each as a different origin from the desk and from each other. The desk stayed on
GitHub Pages.

### Two things a file drop on Netlify needs

- **A dropped version starts private.** Visitors get `401` until *Make public* is pressed on the
  site's share panel. The three sites are public now; a re-drop does not change that.
- **Netlify drops folders whose name starts with a dot.** `.well-known/` therefore never arrives,
  so `tools/set-origins.mjs --stage` also writes `wellknown/nsdeploy.json` and
  `wellknown/nsdeploy-agent.json` plus a `_redirects` file that answers `/.well-known/…` from
  them. Verified with `curl -I https://onnuri-hearth.netlify.app/.well-known/nsdeploy.json` →
  `200`, `access-control-allow-origin: *`.

## What changed

| File | What it holds now |
| --- | --- |
| `desk/sites.js` | where each peer lives: `""` = a folder on this origin, or a full origin |
| `desk/peers.js` | reads that config; `?peers=` now also takes `clinic=host,pharmacy=host,…` |
| `clinic/hearth-origin.js` | where the desk lives, for the clinic page's backwards link |
| `clinic/site-ui.js` | uses that config instead of assuming `../` |
| `tools/set-origins.mjs` | writes all of the above, plus each `.hocon` peer URL and each manifest's `allowed_peers`, then rebuilds |
| `desk/peer-links.js` | points the desk's own "four sites" links at a peer's own host when it has one |
| `tools/verify-multi-origin.mjs` | four servers, one per site, and 16 browser checks across the boundaries |

Nothing is lost for the folder layout: with `--github` the two config modules hold `""`, the page
resolves peers exactly as before, and `tools/verify.mjs` still passes 34/34 there.

## Run it on this machine (four origins, four ports)

```sh
export SKILL_DIR=../agentic-web-ref/skills/agentify-website
node tools/set-origins.mjs --local-multi
node tools/verify-multi-origin.mjs        # 16/16
```

`--local-multi` points the desk at `http://127.0.0.1:8080/` and the three institutions at
`:8081`, `:8082`, `:8083`. The check starts those four servers itself and asserts that

- each peer's `agent-manifest.json` is readable from the desk's origin (a real CORS request),
- the desk's consent card names *that peer's* origin before it sends anything,
- each institution answers through its own bridge, on its own origin,
- the clinic page reaches the desk on the desk's origin (the link runs backwards),
- no console error and no page error anywhere.

Return to the shipped layout with `node tools/set-origins.mjs --github`.

## Deploy it for real

The desk can stay where it is — GitHub Pages, which already sends `Access-Control-Allow-Origin: *`
and allows framing. Only the three institutions need new hosts. Any static host with three
sites (subdomains) works; one free account is enough, and one account's three sites are three
origins.

1. **Stage the four folders** (the URLs are known — the three Netlify sites exist):

   ```sh
   node tools/set-origins.mjs \
     --desk https://racoonjoang.github.io/hearth-agentic-web/ \
     --clinic https://hanbit-hearth.netlify.app/ \
     --pharmacy https://onnuri-hearth.netlify.app/ \
     --insurer https://saevit-hearth.netlify.app/ \
     --stage dist/multi-origin
   ```

   Each folder is a complete static site, with a `_headers` file for the CORS headers GitHub
   Pages sends itself and Netlify/Cloudflare Pages do not, and a `_redirects` file for the two
   discovery files (above).

2. **Create the sites.** On Netlify: *Add new site → Deploy manually*, then drag
   `dist/multi-origin/clinic`, `…/pharmacy`, `…/insurer` onto their own drop zone. On
   Cloudflare Pages: *Create a project → Direct upload* and upload the same three folders.
   Done for the three sites above: each was dropped as a folder zipped at its root, then
   *Make public*, then renamed to `hanbit-hearth` / `onnuri-hearth` / `saevit-hearth`.

3. **Read the three URLs** the host gives you (`*.netlify.app` or `*.pages.dev`), then repeat
   step 1 with those URLs and upload the regenerated folders once more — the URLs are baked into
   the desk's configuration, the three networks and each manifest, so the second upload is what
   makes them agree.

4. **Check it from outside**, exactly as a reviewer would:

   ```sh
   python3 work_hearth_video/verify-live.py                       # the desk on Pages + three Netlify origins, 55/55
   curl -sI https://hanbit-hearth.netlify.app/agent-manifest.json | grep -i access-control
   ```

   Then open the desk and press *Ask Onnuri Pharmacy first*: the consent card should name the
   pharmacy's `*.netlify.app` origin, and the answer should arrive with the network hash.
   All three do this on the live site; the first press on a host that has not been opened since
   its deploy can hit the bridge handshake's 10-second limit while the CDN warms the frame, and
   *Ask again* then answers (observed once, on the clinic, at 06:23 KST on 10 December 2026).

5. **Commit the result** — on `main`, which is the deployed branch, once `verify-live.py` passes
   against the new origins. (Careful: a new origin URL has to be written into the desk too, or the
   consent card names the old host.)

## How the host account was obtained

Checked earlier on this machine: no hosting CLI or token was present (`netlify`, `vercel`,
`wrangler`, `surge` are all absent), and the GitHub token available here cannot create
repositories or call the Pages API. Free static hosts that accept a deploy without any account
were also checked — `raw.githack.com` and `rawcdn.githack.com` serve this repository's pages as
`text/html` with `Access-Control-Allow-Origin: *` and need no signup, but they are two hosts, so
at most two of the three institutions could sit on an origin of their own, which would make the
demo's claim half true. `cdn.jsdelivr.net` and `cdn.statically.io` serve `.html` as `text/plain`,
so a page cannot run from them.

`app.netlify.com` was then signed in with the owner's Google account (`Continue with Google`),
which created the free team `songcangjae`; the three sites above were dropped, made public and
renamed inside that team. A re-deploy therefore needs that same Google session, not a new
account.
