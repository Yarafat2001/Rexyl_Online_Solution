# 06 — Homepage & Intake Specification

**Rule:** the page introduces the **communication standard first**, the **capability recommendation
second**, and the **grounded assistant** third. No AI persona, no AI in the hero, no floating widget.

---

## 0. Wireframe (desktop → mobile order)

```text
┌──────────────────────────────────────────────────────────────┐
│ Markets · Dhaka hours · First response within 1 business day │  utility bar
├──────────────────────────────────────────────────────────────┤
│ LOGO        How we communicate  Capabilities  Materials  About│  header
│                                        [Start a brief]        │
├──────────────────────────────────────────────────────────────┤
│ Apparel sourcing from Bangladesh                             │
│ A clear way to start sourcing.                               │  hero
│ Tell us what you want to make…                               │
│ [Start your sourcing brief]  [See how we communicate]         │
│ 1 business day · One contact · No online price promises      │
├──────────────────────────────────────────────────────────────┤
│ THE REXYL COMMUNICATION STANDARD                             │
│ Six steps. Clear responsibilities. Defined timing.           │  ★ first
│ 1 Introduce → 2 Define → 3 Qualify → 4 Sample/cost →         │    content
│ 5 Commit → 6 Follow through                                  │    block
│ [What we will not do online]                                 │
├──────────────────────────────────────────────────────────────┤
│ CAPABILITIES — What are you looking to make?                 │  recommendation
│ [Knits] [Woven] [Denim] [Sweaters] (Workwear if approved)    │  (secondary)
│ "Not sure? Describe it in the brief."                        │
├──────────────────────────────────────────────────────────────┤
│ ASK ABOUT REXYL — one grounded assistant section             │  FR-05
│ "Answers use information approved by Rexyl. No prices."       │  secondary
│ [suggested question] [suggested question] [input] [Ask]      │
│ "For a specific requirement, start a brief."                 │
├──────────────────────────────────────────────────────────────┤
│ MATERIALS — imported fabrics & raw materials                 │
├──────────────────────────────────────────────────────────────┤
│ HOW WE WORK — Understand · Source · Coordinate · Follow      │
│ Rexyl coordinates | Partners manufacture                     │
├──────────────────────────────────────────────────────────────┤
│ WHY REXYL — one contact · visible process · honest roles     │
├──────────────────────────────────────────────────────────────┤
│ [Optional MD block — only with approved quote + portrait]    │
├──────────────────────────────────────────────────────────────┤
│ FINAL CTA — Have a product in mind? Start the brief.         │
├──────────────────────────────────────────────────────────────┤
│ Footer: Explore · Markets · Contact · Privacy/Terms          │
└──────────────────────────────────────────────────────────────┘
```

Mobile collapses to one column in the same order; the standard becomes a vertical timeline and the
capability cards become full-width buttons. The sticky CTA is **"Start a brief"**, not "Ask AI".

---

## 1. New homepage order

| # | Section | Job | Source of truth |
|---|---|---|---|
| 1 | Utility bar | Markets, hours, response promise | Business details |
| 2 | Header | Navigate; one primary CTA, one secondary assistant link | — |
| 3 | Hero | State the promise: clear process, named contact, defined response | §2.1 |
| 4 | **Communication Standard** | Teach the 6-stage process before selling anything | Doc 03 §7 |
| 5 | **Capability finder** | "What are you looking to make?" — recommendation search, prefills the brief | §2.3 |
| 6 | **Ask about Rexyl** | One grounded assistant section (BRD FR-05), secondary to the process | §2.4 |
| 7 | Materials | Imported fabrics and raw materials, factual | Approved content |
| 8 | How we work (detail) | Operational depth for buyers who want it | Doc 03 |
| 9 | Why Rexyl | Three evidence-based reasons | Approved content |
| 10 | Company / MD (optional) | Human trust, only with approved asset and quote | Approved content |
| 11 | Final CTA | Start the brief | — |
| 12 | Footer | Navigation, contact, legal, privacy | — |

**Removed:** the AI-first full-width chat section, the floating chat button/drawer, marquee ticker,
auto-rotating hero carousel, placeholder video block, photo-slot controls, presentation-mode toggle,
contenteditable quote, "Prototype" disclaimers, unverified statistics strip.

**Why the recommendation search stays:** it is a legitimate, low-friction way to help a buyer who does not
yet have vocabulary for their requirement. It is deterministic (category + market + quantity band), it
never pretends to be a person, and its only job is to prefill the brief.

**Why the assistant returns in a smaller role:** BRD FR-05 makes AI-assisted interaction a Must-Have.
The client's objection is to AI being the *front door*, not to the capability. One scoped section after
the standard and finder satisfies both. See doc 09 §4.

---

## 2. Section-by-section copy (final)

### 2.1 Hero

> **Eyebrow:** Apparel sourcing from Bangladesh
>
> **H1:** A clear way to start sourcing.
>
> **Sub:** Tell us what you want to make. We'll confirm what we need from you, name the person handling
> your requirement, and tell you when you'll hear back — every step in writing.
>
> **Primary CTA:** Start your sourcing brief
> **Secondary CTA:** See how we communicate
>
> **Trust line:** First response within 1 business day · One accountable contact · No price, MOQ or lead
> time promised online
>
> **Side panel (replaces the photo carousel):** a compact "What you'll need" card:
> product or reference, quantity band, target timeline, destination market, tech pack status (optional).
> *"About 4 minutes. No account needed. You can save and resume."*

No hero image carousel. One strong, real photograph of fabric or production if approved; otherwise a
typographic panel using the brand red/ink palette.

> **Copy gate:** "First response within 1 business day" and the response times in the standard are
> pending MD approval (CR-04). Until approved, use: *"We aim to respond within two business days ·
> One accountable contact · No price, MOQ or lead time promised online."*

### 2.2 Communication Standard (first content block)

> **Kicker:** The Rexyl communication standard
> **H2:** Six steps. Clear responsibilities. Defined timing.
> **Intro:** Every sourcing conversation follows the same process, whether you are a first-time buyer or
> an existing customer. Here is exactly what you provide, what we return, and when.
>
> | Step | You | We | Timing |
> |---|---|---|---|
> | 1 · Introduce | Name, company, country, market (2 minutes) | A reference number and a named contact | Immediate acknowledgment |
> | 2 · Define | Complete the guided brief | A completeness check and only the missing questions | — |
> | 3 · Qualify | Answer what we ask | A written decision: proceed, needs information, or decline with a reason | Within 2 business days of a complete brief |
> | 4 · Sample & cost | Approve the plan | Sampling plan and costing basis in writing | Agreed per brief |
> | 5 · Commit | Confirm the order and terms | Confirmed order and production schedule | Agreed per brief |
> | 6 · Follow through | Give timely approvals and feedback | Production updates, QC checkpoints, shipping documents | At agreed checkpoints |
>
> **Callout — What we will not do online:**
> We do not quote prices, confirm minimum order quantities or lead times, or claim certifications on this
> website. Those are confirmed in writing by a named person, after we understand your requirement.
>
> **Links:** Start your brief → · Read the full standard →

Design notes: five equal columns on desktop with a connecting rule; vertical timeline on mobile; each
step is a real `<li>` with a heading, not a background image; step numbers are decorative `aria-hidden`.

### 2.3 Capability finder (recommendation search)

> **Kicker:** Capabilities
> **H2:** What are you looking to make?
> **Sub:** Choose a category. We'll open the brief with that choice already filled in. You can change it.
>
> Cards: **Knits** (polos, tees, sweats, knit tops) · **Woven** (shirts, trousers, jackets, chinos) ·
> **Denim** (jeans, jackets, washes) · **Sweaters** (flat knit, jacquard, blends) · **Workwear**
> (uniforms, coveralls, durable garments — *only if Rexyl confirms capability, CR-06*)
>
> Each card: category name, one line of examples, `Start a {category} brief →`.
>
> **Under the cards:** "Not sure which category fits? Describe the product in your own words and we'll
> confirm it during qualification." → opens the brief at the description step.

Behavior: clicking a card creates/continues a draft and routes to `/brief?category=knits`; the category
is preselected but editable. No chat. No modal assistant. No claim about price or capability beyond
"we work across these categories" (approved copy only).

### 2.4 Ask about Rexyl (the single assistant section)

> **Kicker:** Before you start
> **H2:** Questions about Rexyl, our categories or the process?
> **Body:** Ask the Rexyl assistant. It answers only from information Rexyl has approved, and it tells
> you when it doesn't know. It cannot quote prices, minimum quantities, lead times or certifications.
> **Suggested questions:** "What categories do you work with?" · "What happens after I submit a brief?"
> · "Do you source imported fabrics?"
> **Footnote:** For a specific requirement, start a sourcing brief — that is the fastest route to a
> human answer.

Behavior:
- One entry point: this section, a secondary header link ("Ask about Rexyl"), and a footer link. No
  floating chat bubble.
- The panel streams the answer, lists source titles ("Based on: Materials, approved 10 Dec 2026") and
  shows a clear fallback when the answer is not in approved knowledge.
- Every answer ends with two actions: **Start a brief** and **Email the team**.
- Commercial questions return the standard refusal text (doc 03 §4) and never a number.
- Handoff carries suggested fields into the brief (category, quantity band, market, materials) as
  editable suggestions; nothing is submitted.
- Not a primary CTA: the button is secondary style; the header's filled button remains "Start a brief".
- If the assistant feature flag is off or the provider fails, the section renders the static FAQ and a
  link to the brief — it never renders an empty chat box.

### 2.5 Materials

> **Kicker:** Materials
> **H2:** Imported fabrics and raw materials, coordinated with your order.
> **Body:** If your requirement depends on fabric or raw material sourced outside Bangladesh, we
> coordinate that alongside your manufacturing partner. Availability, options and cost depend on your
> specification and are confirmed after the brief is reviewed.
> **CTA:** Discuss materials in your brief →

Two cards: *Imported clothing fabrics*, *Imported raw materials*. No prices, no lead times, no "we
guarantee availability".

### 2.6 How we work (detail)

> **H2:** From requirement to production follow-through.
>
> 1. **Understand** — product, quantity band, specifications, destination and timeline.
> 2. **Source** — identify suitable manufacturing partners and, where required, imported fabrics or raw materials.
> 3. **Coordinate** — align costing basis, sampling, materials and production requirements.
> 4. **Follow through** — quality follow-up and production communication at agreed checkpoints.
>
> **Two-column honesty block:**
> **Rexyl coordinates.** One accountable contact for sourcing, costing, sampling and follow-up.
> **Manufacturing partners produce.** Partner factories manufacture the goods. Rexyl does not own them
> and does not share their names without authorisation.

### 2.7 Why Rexyl

> **Kicker:** Why Rexyl
> **H2:** Three reasons buyers keep the conversation going.
>
> 1. **One accountable contact.** Your brief has a named owner from first review to follow-through.
> 2. **A process you can see.** Every stage, question and response is recorded against your reference number.
> 3. **Straight answers about roles.** We coordinate; partners manufacture. We do not quote what we have not confirmed.

Each reason is a process fact the system actually enforces — not an adjective.

### 2.8 Company / MD (optional, gated)

Only rendered when an approved quote, approved portrait and approval date exist in the content source.
Otherwise the section is omitted entirely. No placeholder text, no editable block.

### 2.9 Final CTA

> **H2:** Have a product in mind? Start with the brief.
> **Sub:** About four minutes. You'll get a reference number, a named contact and a clear next step.
> **Button:** Start your sourcing brief
> **Secondary:** Questions first? Ask about Rexyl, or email info@rexyl.net

### 2.10 Footer

Columns: Explore (How we communicate, Capabilities, Materials, About) · Markets (USA, Middle East,
Nordic Europe) · Contact (address, phone, email, hours) · Legal (Privacy, Terms, Data requests).
Bottom line: company name, registration details (when confirmed), copyright, "Response times are in
Dhaka business hours."

---

## 3. Intake specification — the guided brief

### 3.1 Structure

| Step | Title | Fields | Notes |
|---|---|---|---|
| 1 | **You** | Full name, business email, company, country, buyer type, primary market | Creates draft + token; resume link emailed if email present |
| 2 | **The product** | Category, description/reference, fabric/material needs, tech pack status | Description min 20 chars; category chips |
| 3 | **The order** | Quantity band, timeline band, destination country, compliance standards (conditional on Workwear) | "Not sure yet" allowed everywhere |
| 4 | **Files & notes** | Optional attachments (tech pack, reference images), free-text notes | Upload via presigned URL; scan status shown |
| 5 | **Review & consent** | Summary of all answers, edit links, privacy consent, submit | Consent text versioned; submit disabled until consent |

Progress indicator: `Step 2 of 5 · The product`, with a real `<progress>`-like accessible element and a
"Save and finish later" action that emails the resume link.

### 3.2 Microcopy

- Step 1: *"We use this only to reply to your brief. No account needed."*
- Step 2: *"Describe it the way you'd describe it to a colleague. A tech pack is helpful but not required."*
- Step 3: *"Bands are enough. Exact figures can be confirmed later."*
- Step 4: *"PDF, PNG, JPG, DOCX or ZIP. Up to 15 MB each, 5 files."*
- Step 5 consent: *"I agree that Rexyl Textile Limited may use these details to respond to my inquiry, as described in the Privacy Notice (version 2026-01)."*
- Submit button: **Submit sourcing brief** (never "Send" alone).
- Success: **"Brief received — RX-2026-000123"** + owner + response-by date + "Check your email for the acknowledgment."

### 3.3 Validation

- On blur: format and required checks with inline text, `aria-describedby`, `aria-invalid`.
- On step advance: validate that step only; focus the first invalid field; announce the error count.
- On submit: full client validation, then server validation. Server errors map to fields by path.
- Never rely on colour alone; every error has text and an icon.
- Email: format + MX/domain sanity (soft flag, not a hard block).
- Attachments: type/size checked before upload; server re-checks magic bytes.

### 3.4 States

| State | UI |
|---|---|
| Idle | Normal |
| Saving | Quiet "Saving…" near the step title; no spinner takeover |
| Saved | "Saved" for 2s; resume link available |
| Save failed | Persistent inline banner: "We couldn't save. Your answers are still here. Retry." |
| Uploading | Per-file progress, cancel, retry |
| Scanning | "Checking file…" until CLEAN |
| Submitting | Button disabled with progress text; form locked; "Do not close this page" |
| Submitted | Success panel with reference, owner, SLA date, status link, email confirmation |
| Submit failed | Error panel with reason category, retry, and `info@rexyl.net` fallback; draft preserved |
| Needs info | Banner with numbered questions and reply box |
| Withdrawn | Confirmation and retention note |

### 3.5 Accessibility

- Each step is a `<fieldset>` with a `<legend>`; one `<h1>` per page, steps as `<h2>`.
- Focus moves to the step heading on advance; focus returns to the first error on failure.
- Keyboard: all chips and cards are `<button>`/`<a>`; Space and Enter both work; no keyboard traps.
- Touch targets ≥ 44×44 px; body text ≥ 16 px; inputs `font-size: 16px` to prevent iOS zoom.
- Progress and errors announced via a polite live region; submit status via assertive.
- Reduced motion disables step transitions.
- Works at 200% zoom and 320 px width with no horizontal scroll.
- Assistant: input has a visible label, answers appear in a live region, citations are links with
  context, fallback and error states are textual, focus stays in the panel while open, `Esc` closes it,
  and the transcript is reachable in DOM order (no focus trap for the inline section).

### 3.6 Analytics events (server-authoritative where possible)

| Event | Properties |
|---|---|
| `brief_started` | source, category (if prefilled), device class |
| `brief_step_completed` | step, seconds_on_step |
| `brief_save_failed` | reason |
| `brief_attachment_added` | type, size_band |
| `brief_submitted` | category, quantity_band, timeline_band, has_files |
| `brief_submit_failed` | reason |
| `brief_resumed` | via link |
| `brief_abandoned` | last step, days_inactive |
| `capability_selected` | category, source |
| `communication_standard_viewed` | scroll depth |
| `assistant_open` | source (section, header, footer, brief) — diagnostic only |
| `assistant_answer` | turns, has_citations, latency_ms, fallback (boolean) |
| `assistant_fallback` | reason (commercial_terms, low_confidence, no_context, guardrail, provider_error) |
| `assistant_handoff` | suggested_fields_count, target (brief) |
| `assistant_feedback` | rating |

No PII in analytics properties. Email, free text and assistant transcripts never leave the application
database. BRD's `ai_assistant_open` maps to `assistant_open`; it is a diagnostic event, not a KPI
(see doc 09 §10).

---

## 4. Content governance

Every string rendered from content files carries:

```json
{ "value": "…", "approved": true, "approvedBy": "MD", "approvedOn": "2026-12-01", "source": "internal" }
```

CI blocks the build if a section marked `requiresApproval` renders an unapproved value. This replaces
the prototype's habit of publishing placeholder facts with a small disclaimer.

---

## 5. What the buyer sees after submit (status page)

`/status/{token}` — read-only:

- Reference, category, submitted date.
- Current stage with a plain-language explanation.
- Named owner and response-by date.
- Open questions (if any) with a reply box.
- Files received.
- Link to privacy notice and withdrawal request.

No internal notes, no partner names, no pricing.
