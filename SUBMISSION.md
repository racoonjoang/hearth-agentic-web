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
a visiting care agency. The hospital, the pharmacy and the insurer each publish their own agent
network; Hearth reads them over the open web, compresses the day into at most three decision
cards, and puts the four facts a caregiver actually needs on every card: who is asking, what it
costs now and what is at stake, what happens if it is skipped, and whether it can be undone.

### Technological Implementation

**4 agent networks are published, not one, each on its own origin.** `hearth_desk` is the desk;
`clinic_desk`, `pharmacy_desk` and `insurer_desk` are separate sites with their own manifest,
resolved network, action bridge and browser runtime. Each exposes exactly one read action and no
write. Discovery needs one known thing — the other site's URL:

```text
hearth_desk → GET /pharmacy/agent-manifest.json          (network name matched exactly)
            → GET /pharmacy/pharmacy_desk.network.json   (front agent validated, definition hashed)
            → frame /pharmacy/bridge/action-bridge.html  (caller origin checked, read runs there)
            ← answer, as data, hashed and logged
/clinic/    → GET /hearth_desk/...  get_desk_summary      (the link runs backwards too)
```

A real run — `node tools/discovery-log.mjs`, two origins, no fixtures — produced:

```text
origin        .well-known  manifest  CORS  network        front agent    tools  definition sha256
hearth (desk) 200          200       *     hearth_desk    hearth_desk    1      9c8406305ee7…
clinic        200          200       *     clinic_desk    clinic_desk    1      0b91b2ac9a54…
pharmacy      200          200       *     pharmacy_desk  pharmacy_desk  1      2e34274971f7…
insurer       200          200       *     insurer_desk   insurer_desk   1      3ee159e904fa…

GET …/pharmacy/agent-manifest.json        → 200 · application/json · CORS *
GET …/pharmacy/pharmacy_desk.network.json → 200 · application/json · CORS *
GET …/pharmacy/bridge/action-bridge.html  → 200 · text/html  (framed on the peer)

body sent  {"needs_escort":true,"allergy_flags":["penicillin"],
            "mobility":"Walker; about 15 m without a rest","prescription":"RX-88213"}
withheld   diagnosis_code, diagnosis_text, resident_registration_number, medication_list,
           home_address, phone, insurance_member_id
answered   pharmacy_desk on its own origin · network sha256 2e34274971f7… · answer sha256 1d484001dd47…
```

This is the Worldwide Agentic Web MVP 0.3 shape rather than a private convention: a Neuro-SAN
style network per site (`<network>.network.json`), published at discoverable paths
(`agent-manifest.json`, `links.json`, `agent-mcp.json`, `.well-known/nsdeploy*.json`) with CORS,
and a trust boundary the callee enforces (`callerOrigins`, schema validation, read-only). What
the profile buys is that the same artifact can be read by a browser runtime, by another site's
caller or by an MCP facade, and none of those needs the others to share a server. The four
origins are four published sites, not one server pretending: hosted, they are subpaths of a
single GitHub Pages site (a hosting convenience), so the two-origin mode is the default local
run (`?peers=`), and the log above comes from that mode, where the browser itself enforces CORS,
the cross-origin frame and the caller check.

Because none of that needs a model, **the whole demonstration runs with no API key**: 41 alerts
→ 3 cards, three peer reads, approvals, receipts, undo and the privacy drawer. With a visitor's
own key (BYOK, any OpenAI-compatible endpoint), the chat can also run a peer network on the
visitor's router.

**The decisions are code, not inference, and that is tested.** `desk/engine.js` imports nothing
but the alert log — no network, no storage, no model module — and a test asserts it. The suite
reads the same log 41 ways, one clock reading per alert's arrival time. At every reading: all 41
alerts are accounted for exactly once (3 cards + 38 explained folds); every high-safety alert is
card 1 or a repeat folded into it — **164 checks, 0 safety alerts missed**; the budget never
exceeds three non-safety cards and safety never spends it; and the compiled day is byte-identical
even with a model key saved. **20/20 unit tests, 32/32 browser checks, `build_network.mjs
--check` OK on all four networks.**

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

**1 comparison on the first screen: 41 → 3.** Under the headline, the two days sit side by side
— 41 alerts with the four senders that produced them (12 · 9 · 9 · 11), and 3 decisions with the
safety card named outside the budget. Beneath them, one cell per alert: 41 cells, three in lane
colours, 38 in grey. The compression is a shape before it is a sentence, and every number in it
is read from the same compiled day as the cards, so the two can never disagree.

**1 ritual: the desk asks for three, once a day.** Not a dashboard, not a chat log — a page you
close. Each card carries the same four headings in the same order, so the second card is read
faster than the first. Cards are ordered by a score printed on the card itself, and a safety card
visibly "jumped the queue".

**38 folded alerts stay on the page**, each with the rule that folded it — a repeat, an
institution still working, information only, or "over budget, first in line tomorrow". Folding
is visible, never silent.

**1 drawer shows what left**: the private record on one side, every outbound request with its
literal body on the other, withheld fields named. The demo's most-used screen is not the card —
it is the moment a caregiver sees that her mother's diagnosis was never in the request.

### Potential Impact

**1.24 million people** were recognised under Korea's long-term care insurance at the end of
2025 — 1,235,045, up 6.0% in a year — and benefits paid reached **17.68 trillion won**, up 9.3%
(1,207,651 people actually used a benefit, 1.54 million won per person per month). The
coordination of that care falls on one adult child per family: hospital, pharmacy, care agency
and insurer each with their own rules, forms and deadlines, arriving as messages and phone calls.
What is lost is not information — it is the family's attention, plus claims that lapse because
nobody answered in time.

Hearth measures the change in the units the caregiver feels: **41 alerts → 3 decisions a day**,
one 40-second card instead of five phone calls, and a claim window that cannot quietly close.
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

### What is not built yet

No server, so approvals are recorded in the browser and clearly labelled as such; no shared
writes (dispensing, filing, booking all stay with the institutions); synthetic data throughout;
the demo clock is frozen at 9 December 2026 so every reviewer reads the same day; no regulatory
certification of any kind.

### Links

- Live: https://racoonjoang.github.io/hearth-agentic-web/
- Repository: https://github.com/racoonjoang/hearth-agentic-web
- Network and conformance page for reviewers: https://racoonjoang.github.io/hearth-agentic-web/network.html
- Video: `hearth-demo-final.mp4` (1:52, 1920×1080, English subtitles)
- Discovery log: `tools/discovery-log.txt` in the repository (regenerate with `node tools/discovery-log.mjs`)
- Screenshots: `tools/screens/` in the repository

### Source for the two outside figures

National Health Insurance Service, *2025 Long-term Care Insurance Statistical Yearbook*
(published 30 June 2026), as reported by Yonhap News on 30 June 2026:
<https://www.yna.co.kr/view/AKR20260629140000530> — recipients 1,235,045; benefit cost
17,684.0 billion won; benefit users 1,207,651; 1.54 million won per user per month; 65 and over
11,002,949.
