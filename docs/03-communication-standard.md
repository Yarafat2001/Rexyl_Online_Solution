# 03 — The Rexyl Communication Standard

This is the contract the website publishes and the system enforces. It is the first thing a visitor
should understand after the headline. It exists so that neither side has to guess.

---

## 1. Principles

1. **One owner.** Every brief has exactly one named Rexyl person accountable at any time.
2. **The buyer provides facts; Rexyl provides decisions.** The site never blurs the two.
3. **Written and versioned.** Every stage change, question and answer is attached to the brief record.
4. **No promise without a person.** Price, MOQ, lead time, capacity and certifications are confirmed
   only in a written response from an authorised staff member, after a brief exists.
5. **Silence is a failure.** A missed SLA is escalated automatically; the buyer receives a revised date.
6. **Ask once.** If the brief already contains the answer, Rexyl does not ask again.
7. **Say no clearly.** If Rexyl cannot serve a requirement, the buyer is told why (in category terms) promptly.

### 1.1 Where the assistant fits (BRD FR-05)

The assistant is **pre-stage support**, not a stage. It may answer approved questions about Rexyl,
categories, materials handling, markets and the process. It must refuse commercial terms and must
always offer the brief. It never owns a brief, never sends an external commitment and never replaces
the named owner.

> Assistant rule: **it explains the standard; it does not negotiate it.**

### 1.2 Approval status of these commitments

The response times in §3 are a **proposal** (BRD change request CR-04). They may be published only
after the Managing Director confirms Rexyl can operate them. Until then, customer-facing copy says
"we aim to respond within two business days" and the internal SLA dashboard is used as a target, not a
public promise.

The BRD explicitly commits to no uptime SLA (NFR §7); that is about hosting availability, not about
response behaviour. Do not conflate the two in customer copy.

---

## 2. Timezone and clock

- All commitments are in **Dhaka business time (Asia/Dhaka, UTC+6)**, Monday–Saturday, 08:00–17:00.
- "Business day" = a day in that window, excluding Friday and published holidays.
- The system stores all timestamps in UTC and renders them in the buyer's locale plus Dhaka time.

---

## 3. The six stages

| # | Stage | Owner | Buyer provides | Rexyl returns | Commitment |
|---|-------|-------|----------------|---------------|------------|
| 1 | **Introduce** | Buyer | Name, business email, company, country, buyer type, market | Reference ID, named contact, confirmation of receipt | Automatic acknowledgment immediately; human review within **1 business day** |
| 2 | **Define the requirement** | Buyer | Category, product description/reference, fabric, quantity band, timeline band, destination, compliance needs, tech pack status, optional files | Completeness check; a list of only the missing items | Within **1 business day** of submission |
| 3 | **Qualify** | Rexyl | Answers to missing-item questions | Written decision: **Proceed**, **Needs information**, or **Decline (with reason category)**; a short next-step plan | Within **2 business days** of a complete brief |
| 4 | **Sample & cost** | Joint | Reference approvals, sample feedback, target price band if known | Sampling plan, material confirmation, costing basis, approval points | Dates agreed in writing per brief (no site-wide promise) |
| 5 | **Commit** | Joint | PO / terms acceptance, final specifications | Order confirmation, production schedule, QC plan, logistics terms | Per brief |
| 6 | **Follow-through** | Rexyl | Timely approvals and feedback | Updates at agreed checkpoints, exception alerts, final QC report, shipping documents | At each agreed checkpoint |

### Stage 1 detail — Introduce
Fields: full name, business email, company name, country, buyer type, primary market.
The form is short on purpose. Nothing commercial is asked yet.

### Stage 2 detail — Define
Fields: category (Knits / Woven / Denim / Sweaters / Workwear / Other), free-text product description,
fabric / material needs (imported fabrics, imported raw materials, both, not sure), quantity band
(under 1,000 / 1,000–5,000 / 5,000–20,000 / 20,000+ / not sure), target timeline (within 3 months /
3–6 months / 6+ months / flexible), tech pack status (yes / reference or sample / not yet),
destination country, optional compliance standards, optional attachments, free-text notes.

### Stage 3 detail — Qualify
The system checks completeness against the brief schema, applies capability rules (category supported,
market served, quantity band within partner capability if known), and queues the brief to the owner.
The owner writes the decision using a template, then advances the stage. A decision is mandatory;
"no response" is not a valid outcome.

---

## 4. Refusal rules (enforced in code and copy)

The public site, automated emails and any AI helper must **never** produce:

- unit price, FOB price, quotation or cost estimate;
- minimum order quantity as a commitment;
- production or delivery lead time as a commitment;
- factory capacity, audit status or certification claims;
- partner factory names;
- guarantees of quality, compliance or acceptance of any order.

When a buyer asks, the response is standard:

> "Pricing, minimum quantities, lead times and certifications depend on the confirmed brief and the
> manufacturing partner. I can't confirm them here. Once your brief is submitted, a named Rexyl contact
> will review it and answer in writing within the stated time."

---

## 5. Escalation

| Trigger | Automatic action | Human action |
|---|---|---|
| Brief at a stage reaches 80% of SLA | Reminder to owner | Owner updates or asks for extension with a date |
| SLA breached | Flag `sla_breached`, notify sourcing lead, add to daily digest | Lead reassigns or sends the buyer a revised date with an apology |
| Brief unowned > 4 business hours | Alert to coordinator | Assign owner |
| Buyer submits missing-info reply | Re-open `UNDER_REVIEW`, reset SLA | Owner reviews |
| Buyer requests withdrawal | Stage `WITHDRAWN`, stop communications | Confirm in writing; retain record per policy |
| Two briefs from same company within 7 days | Link as related, notify owner | Merge or keep separate with a note |

---

## 6. Message templates (staff-authored, versioned, system-delivered)

All emails are plain text + simple HTML, signed by the named owner, with the reference ID in the subject.

**T1 — Acknowledgment (automatic, on submit)**
> Subject: `[RX-2026-000123] We received your sourcing brief`
> Thank you, {first_name}. Your brief is recorded under reference **{reference}**.
> **Owner:** {owner_name} · **Next step:** review of your requirement for {category}.
> **You will hear from us by:** {sla_due_local} ({sla_due_dhaka} Dhaka time).
> **What we need from you now:** nothing. If anything is missing, we will ask for it specifically.
> {reference_status_link}

**T2 — Missing information (stage NEEDS_INFO)**
> Subject: `[RX-2026-000123] {n} detail(s) needed to qualify your brief`
> To move your {category} brief forward we only need: {numbered_questions}.
> You can reply to this email or add the details here: {brief_link}. If you don't know an answer, say
> "not sure" and we will proceed with what we have.

**T3 — Qualified (PROCEED)**
> Subject: `[RX-2026-000123] Your brief is qualified — next steps`
> Decision: **Proceed.** {one_paragraph_basis}
> Next step: {next_step}, owned by {owner_name}, by {date}.
> Before we can discuss cost we need: {approvals_or_sample_items}.

**T4 — Decline**
> Subject: `[RX-2026-000123] Update on your sourcing brief`
> After review we are not able to support this requirement because {reason_category}.
> {optional_referral_or_alternative}
> Your record will be kept per our privacy notice and removed on request.

Template rule: every variable is rendered server-side from the brief; staff may edit the body before
sending when the stage is `QUALIFIED` or `DECLINED`; edits are stored and audited.

---

## 7. Buyer-facing summary (this is what the homepage publishes)

> ### The Rexyl communication standard
> **Six steps from first message to production follow-through.**
>
> | Step | You do | We do | Timing |
> |---|---|---|---|
> | 1. Introduce | Share who you are and your market (2 min) | Give you a reference ID and a named contact | Immediate acknowledgment |
> | 2. Define | Complete the guided brief | Check it against our qualification checklist | — |
> | 3. Qualify | Answer only the questions we ask | Review feasibility, partner fit and material options; give you a written decision | Within 2 business days of a complete brief |
> | 4. Sample & cost | Approve what we propose | Share sampling plan and costing basis in writing | Agreed per brief |
> | 5. Commit | Confirm the order and terms | Record the confirmed order and production schedule | Agreed per brief |
> | 6. Follow through | Give timely approvals and feedback | Production updates, QC checkpoints, shipping documents | At agreed checkpoints |
>
> **What we will not do online:** quote prices, confirm minimum order quantities or lead times, or claim
> certifications. Those are confirmed in writing by a named person, after we understand your requirement.
>
> **Questions before you start?** The Rexyl assistant answers approved questions about our categories,
> materials and process. It will tell you when it doesn't know, and it will never quote commercial terms.
>
> [Start your sourcing brief →] · [Read the full standard →] · [Ask about Rexyl]

---

## 8. Internal operating rules

1. Two people never write to the same brief at the same time without a handover note.
2. Stage transitions happen only in the admin desk, never by editing email subjects.
3. Any promise made to a buyer must be recorded in the brief's `messages` thread (bcc/sync), not only in
   a personal mailbox.
4. Missing-information requests are capped: if a third round of questions is needed, the owner calls a
   decision meeting with the MD instead of emailing again.
5. Declines are reviewed by the sourcing lead before sending.
6. Daily digest at 09:00 Dhaka: new briefs, SLA at risk, SLA breached, awaiting buyer reply.
