# Two-minute video: script and shot list

Rules that shape this: **under 2:00**, the browser actually running, **your own voice** (no
AI voice), English narration. Five beats, one screen each. Record at 1920×1080 or a phone at
1080×1920; either is fine, but keep the text legible.

Narration is written to be read aloud at a calm pace — about 300 words for 120 seconds. The
Korean line under each beat is only for you, not for the recording.

---

## 0:00–0:12 · Cold open (no clicking yet)

**Screen:** the top of `https://<your-site>/` — the headline and the four meter chips.

> "Yesterday this family got forty-one care alerts. From a hospital, a pharmacy, an insurer
> and a care agency. Today, this desk asks them for three decisions."

*KO: 41건 → 3건. 숫자만 말하고 바로 넘어갑니다.*

## 0:12–0:32 · The card answers four questions

**Screen:** scroll to the three cards; point at card 1, open “Why this card”.

> "Every card answers four questions before anyone clicks: who is asking, what it costs now and
> what is at stake, what happens if it is skipped, and whether it can be undone. The order, the
> amounts and the budget of three are computed by code — not by a language model. A safety alert
> skips the queue: that is why this one is card one."

*KO: Who / Cost / If skipped / Reversible. 순서·금액은 코드가 계산.*

## 0:32–0:58 · Ask a peer, with consent

**Screen:** click **Ask Onnuri Pharmacy first** → the consent card is visible, pause on it.

> "The pharmacy flagged a new painkiller against a blood thinner. Before anything leaves this
> page, the family sees the site, its origin, the exact request, and every field that will be
> sent. Her diagnosis and her national ID are not in it."

**Screen:** click **Allow**; the answer appears with a network hash and an answer hash.

> "The pharmacy's own code answers, on the pharmacy's origin. This desk never runs another
> site's code, and no model is involved — that is why this works with no key at all."

*KO: 동의 카드 → 허용 → 상대 오리진에서 상대 코드가 답합니다. 키 없이 동작.*

## 0:58–1:22 · Approval, receipt, undo

**Screen:** click **Approve the pharmacist's review** → dialog → confirm → the receipt strip.

> "Approval is a decision, so the desk asks twice and then writes a receipt: a SHA-256 hash over
> the card, the exact arguments, the origin and the time. It can be undone for twenty-four
> hours — and the undo writes its own receipt."

**Screen:** click card 2's **File the year-end claim** without asking Saevit → the refusal line.

> "Try to claim money before the insurer confirms the amount, and the desk refuses, and says
> why. That is the difference between an assistant and a button."

*KO: 승인 → 해시 영수증 → 24시간 되돌리기. 보험사 확인 전 승인은 거절.*

## 1:22–1:44 · What leaves the page

**Screen:** scroll to **What leaves this page**; the field table on the left, the ledger on the right; open one entry's exact body.

> "This is the privacy record. Everything on the left stays here. On the right is every request
> that left, byte for byte, with the withheld fields named. Deny by default — three fields are
> allowed, seven never move."

*KO: 왼쪽은 남는 것, 오른쪽은 나간 것 그대로. 허용 3개, 차단 7개.*

## 1:44–2:00 · The other direction, and close

**Screen:** switch to `/clinic/` and click **Ask the Hearth desk**; the answer shows “Escort confirmed: Not yet”.

> "One more thing. Most examples go one way. Here the hospital's page asks the family's desk,
> in the other direction, and gets a real answer. Four institutions, one family, three
> decisions a day — and the person's judgment stays with the person."

*KO: 병원 페이지가 가족 데스크에 역으로 물어봅니다. 마지막 문장은 천천히.*

---

## Recording checklist

- [ ] Keyless the whole way (nothing to type, no key on screen).
- [ ] Browser zoom ~110%, window 1440 wide, no bookmarks bar.
- [ ] `tools/verify.mjs` ran first, so localStorage is fresh? No — clear it instead: open the
      page, run `localStorage.clear()` once, reload. Approvals should be empty at the start.
- [ ] Record the peer answer arriving in real time (it takes about a second — do not cut it).
- [ ] Check the audio: your voice only, no TTS, no music with a copyright claim.
- [ ] Trim to 1:55 or less. Anything past 2:00 is not watched.

## Text for the Devpost description

Put these four headings first, in this order, and lead each with a number:

1. **Technological Implementation** — four published agent networks, a browser runtime per site,
   a bridge that runs a peer's read on the peer's origin, consent before any contact, schematic
   validation with fail-closed errors, hashed receipts and a 24-hour reversal, plus the
   `agentify-website` build/check tooling passing on all four networks.
2. **Design** — one ritual ("today asks for three"), four fixed questions per card, a visible
   folded list with a reason per alert, and an inspector that shows the exact bytes that left.
3. **Potential Impact** — 1.235 million people in Korea's long-term care insurance scheme and the
   adult children who coordinate them; 41 → 3 alerts a day; missed claims priced in won.
4. **Quality of the Idea** — the bottleneck is not information but the caregiver's attention: a
   budget enforced in code, a safety bypass, and peer evidence fetched without a model.

Then: the live URL, the repository, the screenshot, and one short paragraph on what is not
built yet (no server, no write-back, synthetic data).
