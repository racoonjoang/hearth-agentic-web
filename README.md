# Hearth · the caregiver's three-card desk

> **Yesterday, 41 care alerts arrived. Today asks for 3 decisions.**

Hearth is an open agentic website for one family caring for one person across four
institutions: a geriatric day-clinic, a medication-review pharmacy, a long-term care insurer
and a visiting care agency. The hospital, the pharmacy and the insurer each publish their own
agent network; Hearth reads them, compresses the day into at most **three decision cards**, and
makes every card answer four questions before anyone clicks:

| | |
| --- | --- |
| **Who** | which institution, which desk, which reference |
| **Cost** | what it costs now, and what is at stake |
| **If skipped** | what happens, and what it costs, if nobody answers |
| **Reversible?** | yes or no, and for how long |

A safety alert **bypasses the budget of three** and takes card 1. Everything else is folded —
38 of the 41 today — and every folded alert stays visible with the rule that folded it.

**There is no medical advice anywhere in it.** The pharmacist's flag stays the pharmacist's;
the card asks permission for *her* to proceed, not for a treatment. The desk's amounts,
deadlines, ranking and budget are computed by plain code, never by a model.

All data is synthetic. No real person, hospital, pharmacy, insurer or claim is involved.

---

## Live demo

- **Live, keyless: https://racoonjoang.github.io/hearth-agentic-web/**
- **Two-minute demo video:** `hearth-demo-final.mp4` (1920×1080, English subtitles) —
  voice-over by the author, no AI voice, no music.

Hosted, the four sites are subpaths of one origin, so the live page runs the same keyless flow
with the peers same-origin. For the two-origin behaviour (a real consent card naming another
origin, CORS headers and a cross-origin bridge), run it locally as below.

---

## Quick start (no key, no account, no build)

```sh
node tools/set-origin.mjs --local       # point the four sites back at the two local ports
node tools/serve.mjs --port 8080        # the desk
node tools/serve.mjs --port 8081        # the peers, as a second origin
```

Open **http://127.0.0.1:8080/?peers=127.0.0.1:8081**

This repository is checked in pointed at its GitHub Pages origin, so the two-port demo starts
with `set-origin --local` and the hosted copy with `set-origin https://racoonjoang.github.io/hearth-agentic-web`.
The desk's peer folders are resolved relative to the page, so both layouts work from any subpath.

The `?peers=` switch points the desk at the peer origin. Without it the four sites are
same-origin (the hosted layout, subpaths of one site); with it they are three separate origins,
which is what a real deployment would be — the consent card, the CORS headers and the
cross-origin bridge all run for real.

`python3 -m http.server` will **not** do: it sends no `Access-Control-Allow-Origin`, so a peer's
manifest and bridge cannot be read from another origin. `tools/serve.mjs` adds that header on
the public agent artifacts at any depth, exactly as GitHub Pages does.

## The keyless demo, in six clicks

1. **Read the top.** 41 alerts read, 3 cards today, 1 safety outside the budget, 38 folded.
2. **Card 1 (safety).** The pharmacy flagged a new painkiller against the blood thinner on the
   list. *Ask Onnuri Pharmacy first* → a consent card names the origin, the purpose, the exact
   request and the fields that leave → **Allow** → Onnuri's own code answers from its own
   origin, and the card shows the network hash and the answer hash.
3. **Approve it.** A dialog repeats the cost, the consequence and the undo window; the desk
   writes a SHA-256 receipt and offers **Undo** for 24 hours.
4. **Card 2 (money).** Approve it *before* asking the insurer and the desk refuses, with the
   reason: the claim amount comes from the insurer's record, not from this page. Ask Saevit,
   then approve, then undo — the reversal writes a second hashed receipt.
5. **“What leaves this page”.** The private record on the left (diagnosis, national ID,
   medication list, address, phone, member number) and, on the right, every outbound request
   with its exact JSON body and the withheld fields by name.
6. **Open the clinic page** and press *Ask the Hearth desk*: the link runs the other way, and
   the ward's page reads the family's desk in a hidden frame on the desk's origin. The answer
   carries no amount and no name.

Optional, with your own key: ⚙ AI model settings takes any OpenAI-compatible endpoint. The model
may rewrite one card's sentence; it cannot reorder cards, change a number or approve anything,
and it receives only the allow-listed fields.

## Layout

```text
index.html                 the desk (product surface)
network.html               network and conformance page for reviewers
desk/
  data.js                  41 synthetic alerts, the private record, the institutions
  engine.js                deterministic compile: budget, safety bypass, score, folds
  sly.js                   private context, allow rules, outbound ledger
  receipts.js              canonical hashing, approval receipts, 24-hour undo
  peers.js                 manifest + network validation, bridge reads, consent plan
  wording.js               optional BYOK model, one paragraph, no decisions
  app.js                   the page object the site actions wrap
site-actions.js            get_desk_state, approve_card, decline_card, ask_peer, undo_approval
site.js                    mounts the runtime chat and the page's own confirm dialog
hearth_desk.hocon          source of truth → hearth_desk.network.json (generated)
agent-manifest.json        networks, router, allowed_peers, actions, discovery copies
links.json                 peer link map
bridge/                    action bridge the build writes + the read Hearth shares
runtime/                   the agentify-website browser runtime, unchanged (Apache-2.0)
clinic/ pharmacy/ insurer/ the three peer sites: page, actions, bridge read, network
tests/                     node --test over the parts that decide things
tools/                     serve, build, set-origin, verify (Playwright)
```

Each peer site is a complete agentic website on its own: `agent-manifest.json`, a resolved
network, a bridge that shares exactly one read, `site-actions.js`, `site.js`, `runtime/`,
`links.json`, `agent-mcp.json` and `.well-known/nsdeploy*.json`.

## How a peer call actually works

1. The visitor approves a card that names the institution, its **origin**, the purpose and the
   exact request text, plus the exact JSON body that will be sent.
2. The desk fetches the peer's `agent-manifest.json`, finds the entry whose name matches the
   network exactly, fetches the network definition, validates the front agent, and hashes the
   definition (that hash is shown with the answer).
3. The desk loads the peer's `bridge/action-bridge.html` in a hidden frame. The peer checks the
   caller's origin against the origins it shares that read with, validates the arguments
   against the action's schema, and executes **on its own origin**.
4. The answer returns as data; the desk hashes it, shows it, and logs the whole exchange.

No model is involved in any of this, so the demo works with no key. With a key, the chat can
additionally run a peer *network* (the runtime's partner tools), with the runtime's own consent
card naming the site.

### Private context (sly_data)

Deny by default. Only three fields pass to a peer or a model — `needs_escort`, `allergy_flags`,
`mobility` — and the desk shows the rest by name: `diagnosis_code`, `diagnosis_text`,
`resident_registration_number`, `medication_list`, `home_address`, `phone`, `insurance_member_id`.
A destination with no allow-rule entry receives nothing.

## Verification

```sh
export SKILL_DIR=../agentic-web-ref/skills/agentify-website   # the official skill, cloned
./tools/build.sh                       # build + --check all four networks
node --test "tests/*.test.mjs"         # 15 tests over the desk's decisions
PORT=8280 node tools/verify.mjs        # 27 browser checks in a real Chromium
```

Results at the time of writing:

- `tools/build.sh` — **OK** for all four networks (no warnings, no stale files, bridges written).
- `node --test` — **15/15 pass**.
- `tools/verify.mjs` — **27/27 pass**, no console error and no page error on any of the five
  pages; screenshots in `tools/screens/`.

`tools/verify.mjs` runs the whole keyless flow: consent card content, three peer reads through
three different bridges, the two refusals the desk explains, two approvals with hash receipts,
a reversal receipt, the privacy drawer, the mobile layout, and the backward link from the clinic
page. On this machine Playwright needed a local Chromium plus its system libraries; where a
Chromium is installed normally, it runs as-is.

### Official tooling

- `build_network.mjs` (the `agentify-website` skill) parses each `.hocon` with the runtime's own
  parser, validates it, writes the published network, the discovery files and the bridge, and
  `--check` fails on anything stale, empty or contradictory.
- `check_partner.mjs` reads a peer the way a caller does. Run it against any network URL:

  ```sh
  node $SKILL_DIR/scripts/check_partner.mjs http://127.0.0.1:8081/insurer/insurer_desk --origin http://127.0.0.1:8080
  ```

## Deploying (GitHub Pages)

Deployed at **https://racoonjoang.github.io/hearth-agentic-web/** — branch `main`, folder `/`.
To repeat it elsewhere:

```sh
node tools/set-origin.mjs https://<user>.github.io/<repo>   # rewrites the peer URLs, rebuilds
git init && git add -A && git commit -m "Hearth: three-card care desk"
git remote add origin https://github.com/<user>/<repo>.git && git push -u origin main
# Settings → Pages → Deploy from a branch → main / root
```

- GitHub Pages sends `Access-Control-Allow-Origin: *`, so a peer's manifest, network and bridge
  are readable from the desk, and `bridge/` is framable. Nothing else is needed.
- Hosted, the four sites are subpaths of one origin, so the **runtime** skips its consent card
  for a same-origin peer; the desk's **own** consent card always appears, and the desk never
  contacts anything without it. For the two-origin behaviour in production, serve `clinic/`,
  `pharmacy/` and `insurer/` from their own host and run `set-origin` with that origin.
- Set a restrictive CSP later if wanted; the runtime works with Trusted Types. Run
  `verify.mjs` again after the first deploy.
- Keep the site up until **18 January 2027, 17:00 PT** (the challenge's grading window).

There is no `_headers` file: GitHub Pages does not read one, and does not need it. On Netlify
or Cloudflare Pages, use the header snippet in the skill's `references/bundle_and_hosting.md`.

## Limits, stated plainly

- **Static and local.** Approvals are recorded in this browser with a hash; nothing is sent to
  an institution, because there is no institution to send it to. Every card says so.
- **No write is shared between sites.** A peer read cannot change anything. Real write-back
  would need the peer's own confirmation window (the runtime supports it; this prototype does
  not use it).
- **One model job.** The model may rewrite one paragraph. Ranking, amounts, deadlines, budget
  and permission are code.
- **Frozen clock.** The desk reads the day at **9 December 2026, 15:20 KST** so the demo says the
  same thing whenever a reviewer opens it. `desk/app-clock.js` is the only place to change.
- **Synthetic data.** The 41 alerts, the person, the institutions and the amounts are invented.
- **`?peers=` is a demo switch.** On the hosted subpath layout, peers are same-origin; the
  switch reproduces the multi-origin reality locally.

## Credits

- Runtime: `agentify-website` skill runtime from
  [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web), Apache-2.0,
  copied unchanged (`runtime/LICENSE.txt`); a copy of nsdeploy's runtime with the edits listed in
  `runtime/README.md`.
- Profile: [Worldwide Agentic Web MVP 0.3](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md), 18 November 2026.
- Everything else here is the author's own work, offered under Apache-2.0.
