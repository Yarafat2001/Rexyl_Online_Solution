# 02 — Audit of the Current Prototype (Core Problems & Decisions)

**Source:** `Rexyl Textile Limited — Website Prototype (5) (1).html`
**Method:** full read of markup, CSS, inline script and copy.
**Severity:** P0 = blocks launch / breaks trust; P1 = must fix before scale; P2 = quality gap.
**BRD cross-check:** `BUSINESS REQUIREMENTS DOCUMENT_REXYL.docx` v1.0. The BRD makes the AI Assistant a
Must-Have (FR-05), so findings A1/A3 are resolved by **repositioning and rebuilding** the assistant,
not by deleting the capability. Full reconciliation, gaps and change requests are in doc 09.

---

## 1. Findings

### A1 — AI-first homepage with a scripted bot that admits it is scripted · **P0**
**Evidence:** Inline section *"Every order starts with a conversation"* with panel header
`Ask Rexyl — Prototype: scripted replies, not a live AI`; floating `Ask Rexyl` button + drawer with the
same disclaimer; hero chips route into that chat; a `parse()` function pattern-matches keywords that
gives the impression of understanding but cannot handle anything outside its regexes.
**Why it is a problem:** The first content after the hero asks the buyer to trust a thing that
immediately says it is not real. It contradicts the brand's core promise ("straightforward about what
we do and cannot promise"). It also creates a second, parallel intake path that competes with the form.
**BRD conflict:** FR-05 makes AI-assisted buyer interaction a Must-Have with approved knowledge,
refusals and a route to inquiry. The prototype does not implement FR-05; it implements a regex script.
**Decision:** Keep the capability (BRD) but change the presentation and the implementation:
remove the inline section and the floating widget from the front door; publish the Communication
Standard first; add **one** scoped "Ask about Rexyl" section after the standard and capability finder
(plus a secondary header link); rebuild it as a real grounded assistant (RAG, citations, output
filters, fallback, handoff to brief). If the provider/DPA/budget gate is not cleared, ship an approved
knowledge search instead and do not label it AI (doc 09 §4.4).

### A2 — The professional communication process is never published · **P0**
**Evidence:** Process is described only as four internal verbs in `#how` ("Understand, Source,
Coordinate, Follow through") with no buyer responsibilities, no deliverables, no response times, no
escalation, no owner.
**Why it is a problem:** The buyer cannot tell what happens after they hit send. This is the single
largest conversion and trust gap on the site.
**Decision:** Publish the six-stage Communication Standard (doc 03) as the first content block after
the hero and as its own route `/how-we-communicate`.

### A3 — Two competing intake paths with no shared state · **P0**
**Evidence:** Chat collects fields into an in-memory `B` object, then "Send to inquiry form" prefills
via `pre()` and closes. The form itself has no persistence. Chat prefill is never reconciled with
fields the buyer already typed; refreshing loses everything.
**Decision:** One intake = one brief record. Category cards, material links and the assistant handoff
only prefill the brief (as editable suggestions). The assistant does not own a second intake path; it
ends at "Start the brief".

### A4 — Form is decorative and says so · **P0**
**Evidence:** `<form id="f" novalidate>` has no `action`, no network call; submit handler only toggles
DOM. Success panel text: *"This is a prototype, so nothing has been sent to Rexyl."* Validation is
client-side regex only, required fields are missing (e.g. quantity, timeline not enforced), no spam
protection, no attachments, no reference ID, no acknowledgment email, no server-side re-validation.
**Why it is a problem:** This is the actual conversion moment. Everything else is marketing.
**BRD conflict:** FR-04 requires that a valid inquiry be **processed**, generate a **confirmation** and
**reach the designated Rexyl contact**. The prototype does none of the three.
**Decision:** Build the real intake per docs 04/05/06: server validation with the same schema, persistence,
idempotency, CAPTCHA, reference ID, acknowledgment email, admin queue. Success only after 2xx.

### A5 — Content-editing and prototype controls exposed to visitors · **P1**
**Evidence:** Managing Director blockquote is `contenteditable="true"`; photo slots show `+ Photo`
buttons that only load a local object URL; `Presentation mode: hide photo controls` button in the
footer; video section has `Preview with a video file` and a `Placeholder video` tag.
**Why it is a problem:** Any visitor can rewrite the MD's message; controls create a "demo" impression;
none of the uploads persist.
**Decision:** Remove all of these from the public build. MD message and company content come from
approved content files/CMS. Real assets only — omit the block until an approved asset exists.

### A6 — Placeholder assets and unverified facts presented as content · **P1**
**Evidence:** Category and hero "photos" are CSS gradient patterns; company intro video is a
placeholder; facts strip shows `100%`, `2005`, `~20 yrs`, `Dhaka` with the note *"Figures are taken
from Rexyl's current website. Rexyl to confirm before publication."*
**Decision:** Content freeze: every factual claim gets `approved: true` + source + date before
publication. Missing photos use a deliberate, labelled design treatment (not fake "photo slots").
Video is removed until a real, approved file exists.

### A7 — Hash routing in a single HTML file; no real URLs or SEO surface · **P1**
**Evidence:** All pages are `<div class="page" id="...">` toggled from `location.hash`
(`#home`, `#products`, `#how`, `#about`, `#inquiry`); one `<title>` and one meta description for the
whole site; no canonical, no sitemap, no robots, no per-page metadata, no 404, `#inquiry` is a scroll
position inside `#about`.
**Decision:** Real routes with SSR/SSG, per-page metadata, 404, sitemap, canonical, Organization +
LocalBusiness structured data, and `/brief` as its own route.

### A8 — No privacy, consent or retention model · **P1**
**Evidence:** No privacy notice anywhere; no consent checkbox on the form; no statement on how inquiry
data, files or email addresses are stored or for how long.
**Decision:** Privacy page, explicit consent with versioned text, documented retention, deletion
request path, DPA with sub-processors (hosting, email, storage, optional LLM).

### A9 — Accessibility gaps · **P1**
**Evidence:** Mobile `MENU` button has no `aria-expanded` / `aria-controls`; category cards are
`div role="button" tabindex="0"` handling only `Enter` (not `Space`); chat inputs have no label
(placeholder only); several labels are 10–11px; carousel/auto-rotation and marquee animations are
purely decorative; progress bar has no semantic role; focus styles are inconsistent.
**Decision:** WCAG 2.2 AA. Real `<button>`/`<a>` elements, labelled inputs, visible focus, 16px minimum
body text on mobile, pause control for any auto-rotation, reduced-motion respected.

### A10 — Trust claims without evidence · **P1**
**Evidence:** "One partner on the ground", "Transparent Costing", "Partner factory names are shared
only with authorisation" — good intent, but unverifiable as written; no case evidence, no partner
capability detail (because it must be permissioned).
**Decision:** Keep the honest-role statements; convert other claims into process facts ("costing basis
shared in writing before sampling") that the system can actually demonstrate.

### A11 — No measurement, no SLA instrumentation, no audit trail · **P1**
**Evidence:** No analytics events, no timestamps, no owner, no stage tracking, no submission record.
**Decision:** Event taxonomy (`brief_started`, `brief_step_completed`, `brief_submitted`, …),
stage events table, SLA timers, funnel dashboard.

### A12 — Information architecture mixes "About" and "Inquiry" · **P2**
**Evidence:** Nav item is "About & Inquiry"; the form sits at the bottom of the About page; inquiry
has no standalone URL.
**Decision:** Separate `/about` and `/brief` in navigation; primary CTA opens `/brief`.

---

## 2. Keep / Remove / Add

| Keep (it works) | Remove from public build | Add |
|---|---|---|
| Category model (configurable: BRD four; Workwear pending approval) | Inline "Ask Rexyl" chat section as a first-block/full-width feature | Communication Standard section + route |
| Materials section (imported fabrics / raw materials) | Floating chat button and drawer | Guided sourcing brief (multi-step, resumable) |
| Four-step internal process + "Rexyl coordinates / partners produce" | Prototype labels and success disclaimer | Brief state machine + admin desk + embedded CRM (CR-09) |
| MD message (as approved content) | `contenteditable`, photo slots, video preview, presentation-mode toggle | SLA timers, acknowledgment email, reference ID |
| Business details and markets | Marquee ticker and auto-rotating hero (decorative noise) | **One grounded "Ask about Rexyl" section + assistant backend (BRD FR-05)** |
| Honest refusal to quote unconfirmed figures | Unverified factual strip until approved | Real routes, SEO, 404, privacy/consent |
| — | Separate chat intake path | Analytics + audit log + assistant evaluation |

---

## 3. What the form side must be able to answer

The "form side" observation requested: today the form is a visual mock. In the target system the form is
a **brief builder with a contract**. For every field the system must be able to answer:

| Question | Required answer in the build |
|---|---|
| Why do we ask this? | Each field maps to a qualification rule or a costing/sampling input. |
| Is it required? | Required fields validated on blur client-side and again on the server. |
| What if the buyer doesn't know? | Most commercial fields accept "Not sure yet"; qualification handles the gap. |
| Where does the value go? | `briefs.current_requirements` + immutable `brief_versions` snapshot on submit. |
| Who can see it? | Brief owner + assigned staff; buyer via signed token; never public. |
| What happens on submit? | Persist → version 1 → stage `SUBMITTED` → outbox events → acknowledgment email → SLA clock. |
| What if submit fails? | Error state with retry; draft preserved; support contact shown; no false success. |
| How is it protected? | Turnstile + honeypot + rate limit + idempotency key + Zod validation + size/type limits. |
| How is it tracked? | Events per step, submission timestamp, stage dwell time, SLA breach flag. |

---

## 4. Acceptance criteria for the redesign

1. No AI-first chat surface, floating widget or hero AI. The only assistant is one scoped section
   after the Communication Standard and capability finder, with citations, refusals and a handoff.
2. The Communication Standard is visible on the homepage before any product recommendation block and
   before the assistant.
3. Every intake path leads to the same brief record; refreshing or reopening the resume link restores it.
4. A brief submitted on the live site appears in the admin desk with reference ID, owner and SLA due time.
5. Success screen appears only after the server confirms persistence; the buyer receives an acknowledgment email.
6. No price, MOQ, lead time, capacity or certification is produced by the system without a human-authored record.
7. Axe reports zero critical/serious issues on the main templates; keyboard-only completion of the brief is possible.
8. Lighthouse mobile: Performance ≥ 90, Accessibility ≥ 95, Best Practices ≥ 95, SEO 100.
