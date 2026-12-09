# Submission text (draft, ready to paste)

Devpost wants a description, a live URL, a repository, screenshots and a video. This draft is
written to be read in the order the judges score: Technological Implementation, Design,
Potential Impact, Quality of the Idea. Every paragraph starts with a number.

Numbers marked ⚠️ are from secondary sources and should be re-checked against the primary
publication before pasting (links at the bottom).

---

## Hearth — the caregiver's three-card desk

**Yesterday, 41 care alerts arrived. Today asks for 3 decisions.**

Hearth is an open agentic website for one family caring for one person across four
institutions. The hospital, the pharmacy and the insurer each publish their own agent network;
Hearth reads them, compresses the day into at most three decision cards, and puts the four
facts a caregiver actually needs on every card: who is asking, what it costs now and what is at
stake, what happens if it is skipped, and whether it can be undone.

### Technological Implementation

**4 agent networks are published, not one.** `hearth_desk` is the desk; `clinic_desk`,
`pharmacy_desk` and `insurer_desk` are separate sites with their own manifest, resolved
network, action bridge and browser runtime. Each exposes exactly one read action and no write.
The desk asks a peer by fetching its manifest, resolving the network by exact name, validating
the front agent, hashing the definition, then loading the peer's `bridge/action-bridge.html`
in a hidden frame — the peer's own code, on the peer's own origin, checks the caller's origin
and validates the arguments before answering. The link also runs backwards: the hospital's page
reads the family's desk.

Because none of that needs a model, **the whole demonstration runs with no API key**: 41
alerts → 3 cards, three peer reads, approvals, receipts, undo and the privacy drawer. With a
visitor's own key (BYOK, any OpenAI-compatible endpoint), the chat can also run a peer network
on the visitor's router.

The decisions are code, not inference. Budget, safety bypass, ranking, amounts and deadlines
are computed by `desk/engine.js` and unit-tested; the model's one job is rewriting a card's
sentence, and it receives only allow-listed fields.

Trust boundary: a consent card names the destination origin, the purpose, the exact request and
the exact JSON body before any contact; an unvalidated or unfetchable peer fails closed and says
which step failed; every approval is a SHA-256 receipt over the card, the arguments, the origin
and the time, reversible for 24 hours with a second hashed receipt.

Built on the `agentify-website` skill from the official repository; `build_network.mjs --check`
passes on all four networks, and 15 unit tests plus 27 browser checks pass.

### Design

**1 ritual: the desk asks for three, once a day.** Not a dashboard, not a chat log — a page you
close. Each card carries the same four headings in the same order, so the second card is read
faster than the first. Cards are ordered by a score printed on the card itself, so the order is
arguable rather than mysterious, and a safety card visibly "jumped the queue".

**38 folded alerts stay on the page**, each with the rule that folded it — a repeat, an
institution still working, information only, or "over budget, first in line tomorrow". Folding
is visible, never silent.

**1 drawer shows what left**: the private record on one side, every outbound request with its
literal body on the other, withheld fields named. The demo's most-used screen is not the card —
it is the moment a caregiver sees that her mother's diagnosis was never in the request.

### Potential Impact

**1.235 million people** are covered by Korea's long-term care insurance, with 17.7 trillion won
of benefits paid in 2025 ⚠️, and the coordination falls on one adult child per family: hospital,
pharmacy, care agency and insurer each with their own rules, forms and deadlines, arriving as
messages and phone calls. What is lost is not information — it is the family's attention, plus
claims that lapse because nobody answered in time.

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
the demo clock is frozen at 9 December 2026 so every reviewer reads the same day.

### Links

- Live: https://racoonjoang.github.io/hearth-agentic-web/
- Repository: https://github.com/racoonjoang/hearth-agentic-web
- Video: `hearth-demo-final.mp4` (1:52, 1920×1080, English subtitles)
- Network page for reviewers: https://racoonjoang.github.io/hearth-agentic-web/network.html

### Numbers to re-check before submitting

- Long-term care insurance recipients 1,235,045 and benefits 17.7 trillion won (2025 annual
  report, National Health Insurance Service, published 2026-06-30) ⚠️ — from a news summary,
  confirm against the report itself.
- 65 and over: 11 million, 20.3% of the population, 2025 ⚠️ — Statistics Korea.
