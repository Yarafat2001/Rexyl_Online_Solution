# 01 — System Introduction

## 1. The problem, stated honestly

An international buyer landing on an apparel sourcing website has three questions, in this order:

1. *Can you make what I need?*
2. *If I contact you, what actually happens — and when?*
3. *Who is accountable if it goes wrong?*

The current prototype answers question 1 well (four categories, materials, process), answers question 2 badly (a scripted "AI" chat that admits it is not AI, plus a form that admits it sends nothing), and does not answer question 3 at all.

That is the core design problem: **the communication process is hidden behind an imitation of intelligence.**

A buyer does not need a chatbot to feel modern. A buyer needs to know that a named human will read their requirement, ask only the questions that are missing, and come back inside a stated timeframe. That is what wins the first order.

---

## 2. What the system is

**Rexyl Sourcing Desk** is a communication-first buyer intake and sourcing coordination system.

It has three surfaces:

| Surface | Audience | Job |
|---------|----------|-----|
| **Public site** | Buyers | Teach the communication standard; present capability; offer a grounded assistant; open a brief |
| **Buyer brief portal** | Buyers | Complete, resume, attach, submit and track one brief |
| **Rexyl desk (admin)** | Rexyl team | Triage, qualify, request missing info, respond, advance stages, meet SLAs; work accounts, contacts, activities and the pipeline (CRM, Phase 3B) |

One record flows through all three. No parallel inboxes, no lost emails, no "the chatbot said".

---

## 3. Who it serves

### Buyers
- Apparel brands, fashion retailers, importers, wholesalers, sourcing companies and promotional buyers.
- Primary growth markets: USA. Secondary: Middle East. Existing connection: Nordic Europe.
- Typically first-time contacts. They will not create an account to ask a question.

### Rexyl team
- Managing Director (visibility, escalations, approvals).
- Sourcing / merchandising lead (owns qualification).
- Coordinator (triage, missing information, follow-up).
- Future: finance and QC roles.

### Manufacturing partners
- Not users of the system. Referenced internally only, with permission before any name is shared.

---

## 4. What the system does

1. Publishes a **communication standard** — what the buyer provides, what Rexyl returns, in what order and by when.
2. Captures a **structured sourcing brief** in 4–6 minutes, with optional guided help.
3. **Persists and versions** the brief; the buyer can resume by link without an account.
4. **Triages and qualifies** with a deterministic rules engine plus human decision.
5. **Requests only missing information**, in writing, against a deadline.
6. **Records every stage change** with actor, reason and timestamp.
7. **Measures SLA performance** and escalates breaches automatically.
8. **Answers approved pre-sales questions** through a grounded assistant (BRD FR-05), with citations,
   refusal rules and a handoff to the brief.
9. Optionally uses AI to **suggest field extraction** from free text — never to quote or commit.

## 5. What the system deliberately does not do

| Not done | Why |
|----------|-----|
| Quote price, MOQ, lead time, capacity or certification online | These are commercially and legally binding; only a named person may confirm them in writing. |
| Present a scripted bot as "AI" | The prototype's regex replies admit they are not live AI. BRD FR-05 requires approved-knowledge answers, refusals and a route to inquiry; that is a real grounded assistant or nothing. |
| Put AI in the hero or as the primary CTA | The buyer's first question is "what happens if I contact you?", not "can I chat?". Process comes first; the assistant supports it. |
| Let visitors edit published content | The prototype's `contenteditable` MD quote would let any visitor rewrite the MD's message. |
| Show a success screen it cannot back up | Success must mean "persisted and acknowledged", not "the form disappeared". |
| Collect a tech pack before consent and retention terms exist | Uploads are personal/business data; they need a policy and a scan pipeline. |
| Promise partner factory names | Names are shared only with authorisation. |
| Require an account to start | Account creation is a conversion tax on a first conversation. A signed draft token is enough. |

---

## 6. The operating idea in one paragraph

A buyer writes "I need 5,000 polo shirts for the US market, tech pack ready, delivery by June."
The system turns that sentence into a structured record: category Knits, quantity band 1,000–5,000,
market USA, tech pack Yes, timeline Within 3 months. It opens a brief, gives the buyer a reference
number and a named owner, and tells them exactly what happens next and when. Rexyl's coordinator sees
only the gaps, not a wall of text. Every message, file and decision is attached to the same record.
Nothing is promised that a person has not confirmed.

If the buyer has a pre-sales question ("Do you work with imported fabrics?"), the grounded assistant
answers from approved content, cites its source, refuses commercial terms, and offers the brief. It is
a shortcut to understanding — not a replacement for the conversation that produces an order.

That is the product.

---

## 7. The real introduction copy

### 7.1 Short version (footer, social, one-pager)

> **Rexyl Sourcing Desk** is the structured way to start apparel sourcing with Rexyl Textile Limited.
> Tell us what you need to make. We confirm what is missing, name the person handling it, and respond
> within one business day — through a defined six-stage process, with a grounded assistant for
> pre-sales questions and a named person for every decision.

### 7.2 Homepage hero (final)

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
> **Trust line:** One business day to first response · One accountable contact · No price, MOQ or lead
> time promised online

### 7.3 Introduction for stakeholders (BRD opening)

> Rexyl Textile Limited connects international apparel buyers with manufacturing partners in Bangladesh
> across knits, woven, denim, sweaters and workwear, including imported fabrics and raw materials.
>
> Today that connection begins in email. The quality of the first exchange decides whether a buyer
> continues — and today the first exchange is unstructured, slow to qualify and impossible to measure.
>
> Rexyl Sourcing Desk makes the first exchange a designed process. The public site publishes the
> communication standard. The buyer completes a guided brief. The system opens a versioned record,
> assigns one owner, sets a response deadline, and tracks the requirement through six stages from
> introduction to delivery follow-through.
>
> The result is not a more impressive website. It is a shorter, more predictable path from a stranger's
> first message to a qualified order — with nothing promised that Rexyl cannot keep.

---

## 8. Naming and voice

- **Product name:** Rexyl Sourcing Desk.
- **Assistant name:** **"Ask about Rexyl"** (the Rexyl assistant). Not "Rexyl AI", not "Rexyl Bot",
  not "virtual agent". It is a scoped information assistant, and the label says so.
- **Never claim:** that the assistant can negotiate, quote, confirm capacity or approve an order.
- **Suggested-question label:** *"Answers use information approved by Rexyl. For commercial terms,
  a person will reply after you submit a brief."*
- **Smart fill (optional):** if built, label suggestions as *"Check and edit"*; never auto-submit.
- **Voice:** plain, specific, calm, accountable. Short sentences. No hype adjectives. No "revolutionary",
  "seamless", "cutting-edge". Say what happens, when, and who does it.
- **Rule of thumb:** every sentence on the site should survive the question *"can we prove or do this?"*

### 8.1 Assistant copy (final)

> **Kicker:** Before you start
> **H2:** Questions about Rexyl, our categories or the process?
> **Body:** Ask the Rexyl assistant. It answers only from information Rexyl has approved, and it tells
> you when it doesn't know. It cannot quote prices, minimum quantities, lead times or certifications.
> **Suggested questions:** "What categories do you work with?" · "What happens after I submit a brief?"
> · "Do you source imported fabrics?"
> **Footnote:** For a specific requirement, start a sourcing brief — that is the fastest route to a
> human answer.
