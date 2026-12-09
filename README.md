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

A safety alert **bypasses the budget of three** (and the week-ahead fold) and takes card 1.
Everything else is folded — 38 of the 41 today — and every folded alert stays visible with the
rule that folded it.

**There is no medical advice anywhere in it.** The pharmacist's flag stays the pharmacist's;
the card asks permission for *her* to proceed, not for a treatment. The desk's amounts,
deadlines, ranking and budget are computed by plain code, never by a model.

All data is **synthetic**. No real person, hospital, pharmacy, insurer, claim or record is
involved, and no regulatory certification is claimed: this is a prototype on invented records,
not a HIPAA-, GDPR- or ISO-audited system.

**Demo day: 2026-12-09 (fixed).** The desk reads that one day, and every page says so in its
header, so a reviewer who opens this in January reads exactly the day the video and the
screenshots show.

### Who is holding the desk

The desk belongs to one **family caregiver** — the adult child of the 82-year-old receiving
care, coordinating a hospital, a pharmacy, an insurer and a care agency on top of her own work.
Not a clinician and not a hospital's case manager: the one clinical judgment in the demo is the
pharmacist's, and the page only carries her flag and asks permission for her to proceed.

### The Korean setting, in three lines

Long-term care in Korea is a public social-insurance scheme, **Long-Term Care Insurance (LTCI,
노인장기요양보험)**, run by the National Health Insurance Service (NHIS). A person who needs help
with daily living for six months or more applies to an NHIS centre, is visited and graded (1–5,
plus a cognitive-support grade for dementia), and the grade fixes what the scheme covers — home
visits, day care, a nursing home, equipment — with the family paying 15% of home care and 20% of
facility care. A day-clinic visit allowance, a medication review and a benefit claim are ordinary
parts of that routine, and each institution notifies and asks in its own format.

### Amounts, and the dollars beside them

Every amount in the demo is in **won (KRW)**: the two remaining day-clinic visits are **₩84,000**
each, the claim at stake is **₩985,000**, and the escort the ward would book is **₩45,000**. At
the Bank of Korea's rate of **₩1,320 to US$1 on 9 December 2026** those are about **$64**, **$746**
and **$34**. The rate is a snapshot of one day; the won amounts are the real ones.

---

## Live demo

- **Live, keyless: https://racoonjoang.github.io/hearth-agentic-web/**
- **Demo video:** `hearth-demo-final.mp4` (1:52, 1920×1080, English subtitles) —
  voice-over by the author, no AI voice, no music. Its opening twelve seconds are the current
  first screen (the badge, the 41 → 3 strip, the reviewer's path); the narration is the original
  recording, unchanged.

Hosted, the four sites are subpaths of one origin, so the live page runs the same keyless flow
with the peers same-origin. For the two-origin behaviour (a real consent card naming another
origin, CORS headers and a cross-origin bridge), run it locally as below.

### The first screen is the comparison

Under the headline, one strip sets the two days side by side: **yesterday, 41 alerts** on the
left with the senders that produced them (Hanbit Clinic 12 · Onnuri Pharmacy 9 · Saevit LTC 9 ·
Mirae Care 11), **today, 3 decisions** on the right with the safety card named outside the
budget. Below them, one cell per alert — 41 cells, the first three in their lane colours and
the other 38 in paper grey — so the compression is a shape, not a claim. Every number in it is
read from `compileDay()`, so the strip and the cards can never disagree.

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
tools/                     serve, build, set-origin, verify (Playwright), discovery-log
```

Each peer site is a complete agentic website on its own: `agent-manifest.json`, a resolved
network, a bridge that shares exactly one read, `site-actions.js`, `site.js`, `runtime/`,
`links.json`, `agent-mcp.json` and `.well-known/nsdeploy*.json`.

## Open web: four sites that find each other

### What discovery looks like

Each of the four sites is an ordinary static folder that publishes the same four artifacts, and
the only thing one site needs to know about another is its URL:

```mermaid
flowchart LR
  subgraph desk[hearth_desk · the family's desk]
    D["index.html<br/>desk/engine.js → 3 cards"]
  end
  subgraph clinic[clinic_desk · Hanbit Care Hospital]
    C[".well-known/nsdeploy.json<br/>agent-manifest.json<br/>clinic_desk.network.json<br/>bridge/action-bridge.html"]
  end
  subgraph pharmacy[pharmacy_desk · Onnuri Pharmacy]
    P[".well-known/nsdeploy.json<br/>agent-manifest.json<br/>pharmacy_desk.network.json<br/>bridge/action-bridge.html"]
  end
  subgraph insurer[insurer_desk · Saevit Long-term Care]
    I[".well-known/nsdeploy.json<br/>agent-manifest.json<br/>insurer_desk.network.json<br/>bridge/action-bridge.html"]
  end
  D -- "1 GET agent-manifest.json" --> P
  D -- "2 GET pharmacy_desk.network.json, hash it" --> P
  D -- "3 frame bridge/action-bridge.html" --> P
  P -- "4 answer, as data" --> D
  D -- "same three steps" --> C
  D -- "same three steps" --> I
  C -- "5 the other direction: get_desk_summary" --> D
```

A caller needs no registry and no key: it reads `agent-manifest.json`, matches the network name
exactly, fetches the definition named there, checks that the manifest's front agent exists in
it, and hashes what it read. The link also runs backwards — the ward's page calls
`get_desk_summary` on the family's desk.

### Where this meets the open profile

The [Worldwide Agentic Web MVP 0.3](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md)
asks for three things that are the same thing seen from three sides: a **common multi-agent
representation** (`<network>.network.json`, a Neuro-SAN-style front agent plus its tools), a
**publication** an ordinary static host can serve (`agent-manifest.json`, `links.json`,
`agent-mcp.json`, `.well-known/nsdeploy*.json`, all with CORS), and a **trust boundary** that
the callee enforces (`callerOrigins`, schema validation, and a read that cannot write). Hearth
uses that profile without extending it: the four origins discover each other by fetching
published files over plain HTTP, and the multi-origin part is the part that makes the profile
worth having — the same network can be read by a browser runtime, by another site's caller, or
by an MCP facade, and none of them needs the others to share a server.

### The discovery, from a real run

`node tools/discovery-log.mjs` starts the desk on one origin and the three peers on another,
reads the four origins the way a stranger would, asks the pharmacy through its bridge, and
writes what it saw to `tools/discovery-log.txt`. This is that output, trimmed:

```text
origin        .well-known  manifest  CORS  network        front agent    tools  definition sha256
hearth (desk) 200          200       *     hearth_desk    hearth_desk    1      9c8406305ee7…
clinic        200          200       *     clinic_desk    clinic_desk    1      0b91b2ac9a54…
pharmacy      200          200       *     pharmacy_desk  pharmacy_desk  1      2e34274971f7…
insurer       200          200       *     insurer_desk   insurer_desk   1      3ee159e904fa…
```

Every one of those rows is a `GET` on a public path from a different origin, answered with
`Access-Control-Allow-Origin: *` — the desk and the caller share no code, no cookie and no
server.

### The call, as it actually went

```text
GET http://127.0.0.1:8181/pharmacy/agent-manifest.json         → 200 · application/json · CORS *
GET http://127.0.0.1:8181/pharmacy/pharmacy_desk.network.json  → 200 · application/json · CORS *
GET http://127.0.0.1:8181/pharmacy/bridge/action-bridge.html   → 200 · text/html  (framed on the peer)
     the bridge then loads its own runtime modules from its own origin, never from the desk

request  Family approval for the pharmacist's substitution review on prescription RX-88213.
         The patient needs a walker and carries a penicillin allergy. …
body     {"needs_escort":true,"allergy_flags":["penicillin"],
          "mobility":"Walker; about 15 m without a rest","prescription":"RX-88213"}
withheld diagnosis_code, diagnosis_text, resident_registration_number, medication_list,
         home_address, phone, insurance_member_id
answered pharmacy_desk on http://127.0.0.1:8181
network  sha256 2e34274971f7…cba4ff      answer sha256 1d484001dd47…8d32ca
         round trip 293 ms from the click to the rendered answer, consent card included
```

The four steps in code:

1. The visitor approves a card that names the institution, its **origin**, the purpose, the
   exact request text, and the exact JSON body that will be sent.
2. The desk fetches the peer's `agent-manifest.json`, finds the entry whose name matches the
   network exactly, fetches the network definition, validates the front agent, and hashes the
   definition (that hash is shown with the answer).
3. The desk loads the peer's `bridge/action-bridge.html` in a hidden frame and connects to it
   over a `MessageChannel`. The peer's own code checks the caller's origin against the origins
   it shares that read with, validates the arguments against the action's schema, and executes
   **on its own origin**.
4. The answer returns as data; the desk hashes it, shows it, and logs the whole exchange.

No model is involved in any of this, so the demo works with no key. With a key, the chat can
additionally run a peer *network* (the runtime's partner tools), with the runtime's own consent
card naming the site.

### Origin boundaries, not one server pretending to be four

The four sites share a repository, not a process. Each has its own network, its own bridge and
its own allow rules; none of them runs inside another's page, and no request carries a session
between them. On GitHub Pages they are four folders under one host, which is a hosting
convenience, so the honest multi-origin version is the default local mode:

```sh
node tools/set-origin.mjs --local
node tools/serve.mjs --port 8080    # the desk
node tools/serve.mjs --port 8081    # the peers, a different origin
# http://127.0.0.1:8080/?peers=127.0.0.1:8081
```

In that mode the browser itself enforces the boundary: the manifest fetch is cross-origin and
fails without CORS, the bridge frame is a different origin, and `callerOrigins` is checked by
the callee. The log above came from that mode. The same check runs on the hosted subpath layout
too (`tools/verify.mjs` exercises both), and both paths go through the same code.

The private record is demo data held in this page, and the allow rules that decide what leaves
run in this page's code, because there is no server to run them. That is a prototype's
boundary, not a deployment's: with a real institution, the same projection belongs on the
institution's side, and the peak value in this repository is that the rules are one named table
(`desk/sly.js`) rather than scattered `if`s.

### One origin per institution (branch `multi-origin`)

GitHub Pages can only give the four sites one origin. The branch `multi-origin` adds the
configuration for a real per-site deployment — each institution on its own host, with the
desk's consent card naming that host — and `tools/set-origins.mjs` writes it everywhere it is
needed (the page config, each `.hocon` peer URL, each manifest's `allowed_peers`).
`tools/verify-multi-origin.mjs` runs four servers on four ports, which a browser treats as four
origins, and checks 16 things across those boundaries, including the clinic's backwards link.
[`MULTI-ORIGIN.md`](MULTI-ORIGIN.md) has the commands and the exact deploy steps.

### Private context (sly_data)

Deny by default, and the rules are per destination network, not per page. Only three fields
ever pass to a peer or a model — `needs_escort`, `allergy_flags`, `mobility` — and the desk
shows the rest by name: `diagnosis_code`, `diagnosis_text`, `resident_registration_number`,
`medication_list`, `home_address`, `phone`, `insurance_member_id`. A destination with no
allow-rule entry receives nothing. The peer's bridge never sees the private record: it receives
the allow-listed projection plus the action's own arguments, which is exactly the body printed
above. Neither does the model: `desk/wording.js` builds its prompt from the same projection,
and a unit test fails if any private value appears in it.

## Verification

```sh
export SKILL_DIR=../agentic-web-ref/skills/agentify-website   # the official skill, cloned
./tools/build.sh                       # build + --check all four networks
node --test "tests/*.test.mjs"         # 20 tests over the desk's decisions
PORT=8280 node tools/verify.mjs        # 33 browser checks in a real Chromium
node tools/discovery-log.mjs           # a real discovery + call log, written to tools/discovery-log.txt
```

Results at the time of writing:

- `tools/build.sh` — **OK** for all four networks (no warnings, no stale files, bridges written).
- `node --test` — **20/20 pass**.
- `tools/verify.mjs` — **34/34 pass**, no console error and no page error on any of the five
  pages; screenshots in `tools/screens/`.

### Deterministic rules, proved without a model

`desk/engine.js` imports nothing but the alert log — no network, no storage, no model module —
and a test asserts exactly that. The tests then read the same log **41 ways**: one clock reading
per alert's own arrival time. At every one of those 41 readings:

- every alert is accounted for exactly once — 41 in, 3 cards and 38 explained folds out;
- every high-safety alert is a card at rank 1, or a repeat folded into one: 4 safety alerts ×
  41 readings = **164 checks, 0 safety alerts missed**;
- the budget holds: never more than 3 non-safety cards, and a safety card never spends it;
- the day is identical run to run, even with a model key saved in the browser. The model may
  rewrite one card's sentence; it cannot move a card, a price or a deadline.

One rule became stricter while writing these tests: the “nothing is due this week” fold used to
run before the safety check, so a safety alert read more than seven days early could be
deferred to later in the week. It cannot now — safety bypasses the week-ahead fold as well as
the budget, and the 41 readings cover it. At the demo's frozen reading the three cards are
unchanged.

### The 24-hour undo, in one paragraph

An approval writes a receipt whose SHA-256 covers the card, the alert, the action, the exact
arguments, the origin, the actor, the time, the delivery note and the peer answer hash.
`undoable_until` is exactly 24 hours after that timestamp, not after the visit. An undo inside
the window marks the approval `reversed` and appends a second record (`hearth.reversal/v1`) that
names the original hash; an undo past the window returns nothing and leaves the approval
standing. Both receipts stay in the list, so the page shows that something was approved and
reversed rather than that nothing happened. Tests cover the exact window length, the refusal
after it, and the shape of the reversal.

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
- Hosted on GitHub Pages alone, the four sites are subpaths of one origin, so the **runtime**
  skips its consent card for a same-origin peer; the desk's **own** consent card always appears,
  and the desk never contacts anything without it.
- **Deployed, the three institutions have their own hosts**, so the runtime's card appears too:
  the clinic at https://hanbit-hearth.netlify.app/, the pharmacy at
  https://onnuri-hearth.netlify.app/, the insurer at https://saevit-hearth.netlify.app/, each a
  separate Netlify site with the desk still on GitHub Pages. `desk/sites.js` carries those three
  origins, and `node tools/set-origins.mjs --github` puts the repository back to the subpath
  layout if you want the single-origin version.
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
  same thing whenever a reviewer opens it; the header badge `Demo day: 2026-12-09 (fixed)` states
  it on every page. `desk/app-clock.js` is the only place to change.
- **Synthetic data.** The 41 alerts, the person, the institutions and the amounts are invented,
  and the private record exists only in this page's storage. The allow rules that filter it run
  in the page, not in a server, because there is no server here.
- **No compliance claim.** Nothing here is certified, audited or approved under any health-data
  regulation (HIPAA, GDPR, ISO 27001, SOC 2, or Korea's PIPA). The privacy properties described
  above are what the code does with invented records, not a legal claim.
- **One day, one household.** The engine is not tuned against a corpus of real caregiver logs.
- **Two kinds of number, never mixed.** National figures such as Korea's 1,235,045 LTCI recipients
  describe the size of the scheme; `41 → 3` is one synthetic demo day computed from invented
  records. Nothing here measures a real caregiver's week yet — a pilot would measure time from
  alert to decision, claim deadlines met or missed, duplicate calls per week, and whether the
  caregiver can say what happens if she skips a card.
- **`?peers=` is a demo switch.** On the hosted subpath layout, peers are same-origin; the
  switch reproduces the multi-origin reality locally.

## Credits

- Runtime: `agentify-website` skill runtime from
  [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web), Apache-2.0,
  copied unchanged (`runtime/LICENSE.txt`); a copy of nsdeploy's runtime with the edits listed in
  `runtime/README.md`.
- Profile: [Worldwide Agentic Web MVP 0.3](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md), 18 November 2026.
- Everything else here is the author's own work, offered under Apache-2.0.
