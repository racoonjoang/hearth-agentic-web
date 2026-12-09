# Each institution on its own origin

GitHub Pages can serve `clinic/`, `pharmacy/` and `insurer/` as folders of one site, but that is
one origin: `racoonjoang.github.io`. "Each on its own origin" means three more hosts, so the
browser — not a flag in this repository — enforces the boundary between the family's desk and
each institution.

This branch (`multi-origin`) contains everything needed for that, tested locally with four
servers on four ports, which are four origins to a browser.

## What changed

| File | What it holds now |
| --- | --- |
| `desk/sites.js` | where each peer lives: `""` = a folder on this origin, or a full origin |
| `desk/peers.js` | reads that config; `?peers=` now also takes `clinic=host,pharmacy=host,…` |
| `clinic/hearth-origin.js` | where the desk lives, for the clinic page's backwards link |
| `clinic/site-ui.js` | uses that config instead of assuming `../` |
| `tools/set-origins.mjs` | writes all of the above, plus each `.hocon` peer URL and each manifest's `allowed_peers`, then rebuilds |
| `tools/verify-multi-origin.mjs` | four servers, one per site, and 16 browser checks across the boundaries |

Nothing changes for the shipped layout: with `--github` the two config modules hold `""`, the
page resolves peers exactly as before, `tools/verify.mjs` still passes 34/34 and the live site
is untouched.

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

1. **Stage the four folders** (after the real URLs are known — see step 3):

   ```sh
   node tools/set-origins.mjs \
     --desk https://racoonjoang.github.io/hearth-agentic-web/ \
     --clinic https://hanbit-hearth.netlify.app/ \
     --pharmacy https://onnuri-hearth.netlify.app/ \
     --insurer https://saevit-hearth.netlify.app/ \
     --stage dist/multi-origin
   ```

   Each folder is a complete static site, with a `_headers` file for the CORS headers GitHub
   Pages sends itself and Netlify/Cloudflare Pages do not.

2. **Create the three sites.** On Netlify: *Add new site → Deploy manually*, then drag
   `dist/multi-origin/clinic`, `…/pharmacy`, `…/insurer` onto their own drop zone. On
   Cloudflare Pages: *Create a project → Direct upload* and upload the same three folders.
   (Netlify and Cloudflare both need a free account and an email confirmation; that step is the
   account holder's.)

3. **Read the three URLs** the host gives you (`*.netlify.app` or `*.pages.dev`), then repeat
   step 1 with those URLs and upload the regenerated folders once more — the URLs are baked into
   the desk's configuration, the three networks and each manifest, so the second upload is what
   makes them agree.

4. **Check it from outside**, exactly as a reviewer would:

   ```sh
   python3 work_hearth_video/verify-live.py                       # the desk on Pages, still 39/39
   curl -sI https://hanbit-hearth.netlify.app/agent-manifest.json | grep -i access-control
   ```

   Then open the desk and press *Ask Onnuri Pharmacy first*: the consent card should name the
   pharmacy's `*.netlify.app` origin, and the answer should arrive with the network hash.

5. **Commit the result** on this branch, then merge into `main` only after `verify-live.py`
   passes against the new origins.

## What no free host does without an account

Checked on this machine: no hosting CLI or token is present (`netlify`, `vercel`, `wrangler`,
`surge` are all absent), and the GitHub token available here cannot create repositories or call
the Pages API. Free static hosts that accept a deploy without any account were also checked —
`raw.githack.com` and `rawcdn.githack.com` serve this repository's pages as `text/html` with
`Access-Control-Allow-Origin: *` and need no signup, but they are two hosts, so at most two of
the three institutions could sit on an origin of their own, which would make the demo's claim
half true. `cdn.jsdelivr.net` and `cdn.statically.io` serve `.html` as `text/plain`, so a page
cannot run from them.

So the remaining step is a person signing in to one free host — not a code change.
