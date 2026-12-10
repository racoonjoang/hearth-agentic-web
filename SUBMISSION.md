# Submission text (ready to paste)

Devpost asks for a description, a live URL, a repository, screenshots and a video. This text is
written in the order the judges score: Technological Implementation, Design, Potential Impact,
Quality of the Idea. Every number in it was checked against the live site or a primary
publication; the two outside figures carry their source at the bottom.

**All of the data in the demo is synthetic.** The person, the four institutions, the 41 alerts,
the amounts, the deadlines and the claim are invented. No real patient record, hospital,
pharmacy, insurer or claim is involved, and no regulatory certification is claimed: Hearth is a
prototype built on invented records, not a HIPAA-, GDPR-, ISO 27001- or PIPA-audited system.

---

## Hearth — the caregiver's three-card desk

**Yesterday, 41 care alerts arrived. Today asks for 3 decisions.**

Hearth is an open agentic website for one family caring for one person across four
institutions: a geriatric day-clinic, a medication-review pharmacy, a long-term care insurer and
a visiting care agency. The user is one **family caregiver** — an adult child coordinating her
parent's care around her own work, not a clinician and not a hospital case manager. The hospital,
the pharmacy and the insurer each publish their own agent
network; Hearth reads them over the open web, compresses the day into at most three decision
cards, and puts the four facts a caregiver actually needs on every card: who is asking, what it
costs now and what is at stake, what happens if it is skipped, and whether it can be undone.

### Technological Implementation

**What was built, in five lines.**

- **4 agent networks on 4 origins.** `hearth_desk` is the desk; `clinic_desk`, `pharmacy_desk`
  and `insurer_desk` are three separately built sites, each with its own manifest, resolved
  network, action bridge and copy of the published browser runtime — no shared server, no shared
  login, and no site-specific code in common. Each institution exposes exactly one read action
  and no write.
- **The desk on GitHub Pages, the three institutions on three Netlify hosts** — so the CORS
  request, the cross-origin frame and the caller-origin check all execute for real, not as a
  local folder switch.
- **The decisions are code, not inference**: `desk/engine.js` imports nothing but the alert log,
  and a test asserts it.
- **A real cross-site read** whose answer is produced by the peer's own code on the peer's own
  origin, with a hash of what was read.
- **24-hour undo** over SHA-256 receipts, and a privacy drawer that shows the literal request
  body and the fields it withheld.

(The fourth institution, **Mirae Home Care**, sends 11 of the 41 alerts as a **local data feed**
simulated inside the desk; it publishes no site and no network, so the desk never asks it over
the web. Four institutions sent alerts; three of them are origins the desk can call.)

#### The official MVP 0.3 profile, checked on all four sites

The challenge README asks every agentic website to publish four things. On 10 December 2026 each
of them was checked on the four deployed origins:

| What the challenge asks for | Hearth desk | Hanbit clinic | Onnuri pharmacy | Saevit insurer |
| --- | --- | --- | --- | --- |
| a public `.json` that describes the network | `agent-manifest.json` + `hearth_desk.network.json` | `agent-manifest.json` + `clinic_desk.network.json` | same, `pharmacy_desk` | same, `insurer_desk` |
| a runtime that runs that network in the browser | `runtime/index.js` boots on the page | its own copy, boots | its own copy, boots | its own copy, boots |
| an interface to interact with the network | desk page + "Ask the Hearth desk" | ward page + chat | pharmacy page + chat | plan page + chat |
| an interface to configure the LLM and keys | "Model settings (optional)" and the runtime's **⚙ AI model settings** | runtime **⚙ AI model settings** | runtime **⚙ AI model settings** | runtime **⚙ AI model settings** |

- Every `agent-manifest.json`, `<network>.network.json`, `links.json` and
  `.well-known/nsdeploy.json` answered **200** on all four origins with
  `Access-Control-Allow-Origin: *`, so another origin can read them.
- The challenge's own reference tooling was run against the deployment, not against a local
  copy. `build_network.mjs --check` reported **OK: these files are up to date** on all four
  networks (exit 0), and `check_partner.mjs` reported
  **OK: … can be called from https://racoonjoang.github.io** for all three peers (exit 0).
  The challenge repository ships no separate MVP 0.3 conformance script — these two scripts and
  the spec's §6 list are what it offers — so the §6 list is walked through here:

| §6 interoperability check | Where it happens in Hearth |
| --- | --- |
| publish a multi-agent network and a manifest from ordinary HTTPS | four origins, four manifests, four resolved networks |
| load and run it in a browser with the site's router, and the BYOK path | runtime boots on every page; the BYOK path is the one offered — the key panel takes the visitor's own router, key and model, and no model runs without that key |
| call an internal agent and a grounded capability | the desk's read-only site actions (`get_desk_summary`) and each peer's `get_*_status` bridge action |
| after approval load an exact named network from a second origin | the consent card, the manifest name match, the framed bridge on the peer |
| show the user key never reaches the peer | key stays in the caller's storage and goes only to the router the visitor chose |
| private context absent at the peer unless a field is allowed | the allow list and the ledger's withheld-field names |
| stop an invalid network, cycle, over-budget request and denied origin with visible errors | a name that does not match fails closed, a peer outside `allowed_peers` is refused, the runtime's composition limit stops a call back into the caller's own network, and card 2's over-budget approval is refused with its reason |

#### A real run against the deployment

Discovery needs one known thing — the other site's URL:

```text
hearth_desk → GET /pharmacy/agent-manifest.json          (network name matched exactly)
            → GET /pharmacy/pharmacy_desk.network.json   (front agent validated, definition hashed)
            → frame /pharmacy/bridge/action-bridge.html  (caller origin checked, read runs there)
            ← answer, as data, hashed and logged
/clinic/    → GET /hearth_desk/...  get_desk_summary      (the link runs backwards too)
```

`node tools/discovery-log.mjs --live`, the four deployed origins, no fixtures, produced:

```text
origin        .well-known  manifest  CORS  network        front agent    tools  definition sha256
hearth (desk) 200          200       *     hearth_desk    hearth_desk    1      fb63ab6518e1…
clinic        200          200       *     clinic_desk    clinic_desk    1      0b91b2ac9a54…
pharmacy      200          200       *     pharmacy_desk  pharmacy_desk  1      2e34274971f7…
insurer       200          200       *     insurer_desk   insurer_desk   1      3ee159e904fa…

GET https://onnuri-hearth.netlify.app/agent-manifest.json        → 200 · application/json · CORS *
GET https://onnuri-hearth.netlify.app/pharmacy_desk.network.json → 200 · application/json · CORS *
GET https://onnuri-hearth.netlify.app/bridge/action-bridge.html  → 200 · text/html  (framed on the peer)

body sent  {"needs_escort":true,"allergy_flags":["penicillin"],
            "mobility":"Walker; about 15 m without a rest","prescription":"RX-88213"}
withheld   diagnosis_code, diagnosis_text, resident_registration_number, medication_list,
           home_address, phone, insurance_member_id
answered   pharmacy_desk on https://onnuri-hearth.netlify.app · network sha256 2e34274971f7… · answer sha256 1d484001dd47…
```

This follows the **Worldwide Agentic Web MVP 0.3 profile (18 November 2026)** shipped with the
challenge — the reference spec that describes a site publishing what it can do, not a W3C
standard — rather than a private convention: a **Neuro SAN-style network per site**
(`<network>.network.json`, the HOCON data model serialised to JSON), published at discoverable
paths (`agent-manifest.json`, `links.json`, `agent-mcp.json`, `.well-known/nsdeploy*.json`) with
CORS, and a trust boundary the callee enforces (`callerOrigins`, schema validation, read-only).
What the profile buys is that the same artifact can be read by a browser runtime, by another
site's caller or by an MCP facade, and none of those needs the others to share a server. None of
the four is a copy of another: each has its own network definition, bridge and allow rules, and
the callee — never the caller — decides whether to answer.

#### Three engines, the same reviewer's path

The reviewer's path was run on the four live origins in three browser engines on 10 December
2026, with `tools/verify-cross-browser.mjs`:

| Engine | Result |
| --- | --- |
| Chromium 159.0.8154.6 | **36/36 checks** |
| Firefox 159.0 | **36/36 checks** |
| WebKit 27.2 (Playwright build) | **36/36 checks** |

Each run covers the same things across a real origin boundary: the 41 → 3 strip and the fixed
demo day, the model-settings panel on **all four sites** and an API-key field in each, the
consent card naming `https://onnuri-hearth.netlify.app`, the pharmacy's answer arriving through
a frame served by the pharmacy's host, the refusal on card 2, an approval with a hash receipt,
the 24-hour undo as a second receipt, the ledger's withheld fields, the three institution pages,
and the backward call from `hanbit-hearth.netlify.app` to the desk. No console error and no page
error in any engine. Reproduce with `BROWSER=firefox node tools/verify-cross-browser.mjs` (or
`webkit`, or `chromium`).

#### The "API key required" chip is the profile working, not a missing feature

The badge in the chat is the runtime telling the truth: this page's agent runs on **the
visitor's own model key**, which is exactly what the MVP profile allows ("site-provided default
router and model with optional visitor Bring-Your-Own-Key"). What matters for the judging is
what still works when no key is present:

- **The decision desk runs with no key at all.** 41 alerts → 3 cards, the three peer reads, the
  refusal, approvals, receipts, undo and the privacy drawer are all computed by
  `desk/engine.js`; there is no model in that path.
- **Each institution's optional chat is the visitor's choice.** On the clinic, pharmacy and
  insurer page the chat says "The chat needs your own model key… The page above works without
  it." The page's own facts, its bridge action and its published network work regardless.
- **The site operator pays nothing for inference — ₩0 per visit.** There is no publisher-funded
  model behind these pages, so no visitor's questions are billed to the institutions, and no key
  of ours is embedded in the bundle to leak. A visitor who wants the conversational layer brings
  a key, keeps it in their own browser, and can delete it in the same panel.

**The decisions are code, not inference, and that is tested.** The suite reads the same alert
log 41 ways, one clock reading per alert's arrival time. At every reading: all 41 alerts are
accounted for exactly once (3 cards + 38 explained folds); every high-safety alert is card 1 or a
repeat folded into it — **164 checks, 0 safety alerts missed**; the budget never exceeds three
non-safety cards and safety never spends it; and the compiled day is byte-identical even with a
model key saved. **20/20 unit tests, 34/34 browser checks, 66/66 HTTP checks against the live
deployment, 36/36 in each of three engines against the same deployment, and
`build_network.mjs --check` OK on all four networks.**

Trust boundary: a consent card names the destination origin, the purpose, the exact request and
the exact JSON body before any contact; an unvalidated or unfetchable peer fails closed and says
which step failed; every approval is a SHA-256 receipt over the card, the arguments, the origin
and the time.

**24-hour undo.** A receipt's `undoable_until` is exactly 24 hours after the approval — not
after the visit. An undo inside the window marks the approval `reversed` and appends a second
hashed record naming the original hash; an undo past the window changes nothing and the approval
stands. Both receipts remain in the list, so the page shows that something was approved and
reversed, not that nothing happened. Cards that cannot be taken back (a dispensed substitute)
say so instead of offering a button.

### Design

**1 comparison on the first screen.** 41 → 3. Under the headline, the two days sit side by side
— 41 alerts with the four senders that produced them (12 · 9 · 9 · 11), and 3 decisions with the
safety card named outside the budget. Beneath them, one cell per alert: 41 cells, three in lane
colours, 38 in grey. The compression is a shape before it is a sentence, and every number in it
is read from the same compiled day as the cards, so the two can never disagree.

**The day is printed, not implied.** Every page of the demo carries `Demo day: 2026-12-09
(fixed)` in its header, next to the clock line that says the same thing in words. A judge who
opens the site in January reads the day the video and the screenshots show, and does not have to
guess which day the amounts and deadlines belong to.

**1 ritual: the desk asks for three, once a day.** Not a dashboard, not a chat log — a page you
close. Each card carries the same four headings in the same order, so the second card is read
faster than the first. Cards are ordered by a score printed on the card itself, and a safety card
visibly "jumped the queue".

**38 folded alerts stay on the page.** Each keeps the rule that folded it — a repeat, an
institution still working, information only, or "over budget, first in line tomorrow". Folding
is visible, never silent.

**1 drawer shows what left.** The private record on one side, every outbound request with its
literal body on the other, withheld fields named. The most revealing screen in the demo is not
the card — it is the moment a caregiver sees that her mother's diagnosis was never in the
request. (In this prototype the record itself lives in the page's own browser storage and the
allow rules run in that page, because there is no server; a deployment moves the same projection
to the institution side.)

**The same page on any browser.** The layout, the consent card, the receipt strip and the
withheld-field table were checked in Chromium, Firefox and WebKit; the desk keeps one column on a
390 px phone with no sideways scroll, and the 41-cell strip never wraps into a second line.

### Potential Impact

**The setting, in three lines.** Long-term care in Korea is a public social-insurance scheme,
**Long-Term Care Insurance (LTCI, 노인장기요양보험)**, run by the National Health Insurance Service
(NHIS). A person who needs help with daily living for six months or more applies to an NHIS
centre, is visited and graded 1–5 (plus a cognitive-support grade for dementia), and the grade
fixes what the scheme pays for — home visits, day care, a nursing home, equipment — with the
family paying 15% of home care and 20% of facility care. A day-clinic visit allowance, a
medication review and a benefit claim, the three things on the demo's cards, are ordinary parts
of that routine, each billed and notified in that institution's own format.

**Scale, stated as scale.** At the end of 2025 the scheme recognised **1,235,045 people** (up
6.0% in a year) and paid **₩17.68 trillion** in benefits, up 9.3%. Spread over those recognised
people, that is about **₩1,193,000 a month per person**, or **US$904**. The arithmetic is one
division anyone can repeat: ₩17,684.0 billion ÷ 12 months ÷ 1,235,045 recognised people is the
published total over the published recipient count, and that figure ÷ ₩1,320 per US$1 is the
dollar amount. The rate used throughout this repository is **₩1,320 per US$1** (the Seoul market
closed at ₩1,319.9 on 9 December 2026 and the Bank of Korea's base rate was ₩1,316.80); the same
total is about **US$13.4 billion** a year. It is the size of the problem, not a result of this
prototype. The **41 → 3** on the first screen is one **synthetic demo day**, invented records
through the real engine. The two numbers answer different questions and are never added together.

The coordination of that care falls on one adult child per family: hospital, pharmacy, care
agency and insurer each with their own rules, forms and deadlines, arriving as messages and phone
calls. What is lost is not information — it is the family's attention, plus claims that lapse
because nobody answered in time.

Hearth measures the change in the units the caregiver feels: **41 alerts → 3 decisions a day**,
one four-part card built to be read in under a minute where five separate calls used to be, and
a claim deadline surfaced before it expires instead of being discovered after. In a pilot the
numbers to watch would be **time from alert to decision**, **claim deadlines met and missed**,
**duplicate calls to institutions per week**, and whether the caregiver can say what happens if
she skips a card — none of which this prototype measures; it shows the mechanism that would let
them be measured.

The same shape generalises to any family coordinating several institutions on one person's
behalf — disability services, rehabilitation, hospice — without changing the engine.

### Quality of the Idea

**The bottleneck is not information; it is judgment per minute.** Most agentic sites add one more
channel to the caregiver's day. Hearth takes the opposite position: the more agents there are,
the more a human needs a budget, an order and an evidence trail — so it enforces the budget in
code, lets safety break it, and replaces the model's opinion with the institutions' own
published evidence, fetched through the cross-site bridge.

The non-obvious part is the refusal: approving the claim before the insurer confirms the amount
is blocked with a reason, because an assistant that can be talked into an unfounded claim is a
liability, not a help.

**Portability was not assumed; it was run.** The same path passed in three engines, and the three
institutions were accepted by the challenge's own partner checker from the desk's origin. That is
the property the open agentic web is for: a page one team built can be read and run by another
team's page, without a shared server, a shared login or a private API.

### Current scope, limits and next steps

**What runs today.** Four static sites on four origins, four published networks, 41 synthetic
alerts and three cards, a real cross-site read through the peer's own bridge, hash receipts and a
24-hour undo. Approvals are recorded in the browser and labelled as such, every institution's
writes (dispensing, filing, booking) stay with that institution, and the demo clock is frozen at
9 December 2026 so every reviewer reads the same day. The private record is synthetic and lives
in this page; the allow rules run in the page, because the prototype has no server. No
regulatory certification of any kind is claimed.

**Stated limits.**

- Approval timestamps show the real click time; the desk reads a fixed demo day.
- Nothing is written back to an institution; there is no institution to write to.
- The model layer is optional and visitor-funded; without a key the chat stays closed and the
  desk above it still runs.
- The four origins stay online until at least **31 January 2027**, past the announcement, not
  only through the grading window.

**Next.** Write-back with each institution's own confirmation window (the runtime supports it;
the payment, dispensing and booking acknowledgements this prototype does not), the same allow
rules enforced server-side, receipts notarised by a third party instead of a local hash, a study
with family caregivers on whether three cards is the right budget, and two more origins of a
different kind — a home-care scheduler and a municipal service — to show the engine does not
depend on these three institutions.

### Built with

HTML · CSS · JavaScript (ES modules, no framework) · JSON · **Neuro SAN-style network JSON**
(the HOCON data model and resolved JSON artifact; this is not a running Neuro SAN server) ·
nsDeploy browser runtime · Web Crypto (SHA-256) · cross-origin `postMessage` / `MessageChannel` ·
static hosting (GitHub Pages, Netlify).

### Screenshots to upload (already captured, in `tools/screens/`)

1. `first-screen-41-to-3.png` — the strip under the headline: 41 alerts against 3 decisions,
   with one cell per alert.
2. `desktop-consent.png` — the consent card naming another origin, the request and the fields
   that leave.
3. `desktop-privacy.png` — the drawer: the private record on the left, the exact outbound body
   on the right, the withheld fields by name.
4. `desktop-cards.png` — the three cards, each with who, cost, if-skipped, reversible and the
   score that ranked it.
5. `clinic-handoff.png` — the hospital's page reading the family's desk (the link backwards).
6. `mobile-top.png` — the same desk at 390 px, with no sideways scroll.

The form asks for one screenshot as a required file and allows more in the image gallery; the
gallery gets all six, and `first-screen-41-to-3.png` is the one for the required field.

The cross-browser run keeps its own evidence in `tools/screens/cross-browser/` (one desk shot
per engine) and `tools/cross-browser-report.txt` (all 36 checks, per engine).

The discovery diagram is drawn twice: in the repository README (Mermaid) and on
https://racoonjoang.github.io/hearth-agentic-web/network.html, which also carries the real
call log. All six files were re-captured on 10 December 2026 from the live pages — the desk on
`racoonjoang.github.io`, the clinic on `hanbit-hearth.netlify.app` — so the `Demo day: 2026-12-09
(fixed)` badge and the peer origin named on the consent card are the deployed ones.

### Links

- Live: https://racoonjoang.github.io/hearth-agentic-web/
- Repository: https://github.com/racoonjoang/hearth-agentic-web
- Network and conformance page for reviewers: https://racoonjoang.github.io/hearth-agentic-web/network.html
- The three institutions on their own origins: https://hanbit-hearth.netlify.app/ ·
  https://onnuri-hearth.netlify.app/ · https://saevit-hearth.netlify.app/
- Video: uploaded to a public YouTube URL for the submission form, which takes a link and no
  file; the finished file is `hearth-demo-final.mp4` (1:52, 1920×1080, English subtitles, the
  author's own voice), kept out of the repository because it is a 15 MB binary. It was recorded
  off the deployment on 10 December 2026, so the first screen carries the 41 → 3 strip, the
  reviewer's path and the demo-day badge, and the consent card names
  `https://onnuri-hearth.netlify.app` as the peer origin
- Discovery log: `tools/discovery-log.txt` (regenerate with `node tools/discovery-log.mjs`)
- Cross-browser report: `tools/cross-browser-report.txt`
  (regenerate with `BROWSER=firefox|webkit|chromium node tools/verify-cross-browser.mjs`)
- Screenshots: `tools/screens/` — the six files listed above

### Source for the two outside figures

National Health Insurance Service, *2025 Long-term Care Insurance Statistical Yearbook*
(published 30 June 2026), as reported by Yonhap News on 30 June 2026:
<https://www.yna.co.kr/view/AKR20260629140000530> — recognised recipients 1,235,045 (up 6.0%);
benefit cost 17,684.0 billion won (up 9.3%); 65 and over 11,002,949.
