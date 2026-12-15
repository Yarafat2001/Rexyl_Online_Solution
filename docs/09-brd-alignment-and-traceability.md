# 09 — BRD Alignment, Gap Analysis & Change Requests

**BRD:** `BUSINESS REQUIREMENTS DOCUMENT_REXYL.docx` — v1.0 MVP Baseline, 13 Dec 2026,
NineCube Digital / Rexyl Textile Limited.
**Purpose:** reconcile the BRD with the client's design direction ("process first, not AI first") and
with the system design in docs 01–08, then close the gaps that would otherwise surface during build.

---

## 1. What the BRD actually commits to

| Area | BRD position | Design implication |
|---|---|---|
| Goal | Professional international presence; buyer discovery, engagement, inquiry collection, future acquisition | Marketing site + real inquiry pipeline, not a brochure only |
| Solution | Corporate website **plus AI-assisted buyer interaction plus inquiry/RFQ** | AI is in scope and Must-Have |
| Categories | Knitting, Woven, Denim, Sweater (four) | Workwear in the prototype is an unresolved fifth |
| AI | Must-Have; approved info only; no invented certifications, ownership, capacity, pricing, delivery; unknown → contact/inquiry | Needs a real, grounded assistant, not the prototype's regex script |
| Inquiry | Required fields validated; email format rejected; confirmation generated; reaches designated Rexyl contact | Needs persistence, notification, acknowledgment, failure handling |
| SEO/Analytics | Basic SEO + GA4 + Search Console (Should-Have) | Metadata, sitemap, GA4 events, consent |
| Roles | Buyer (no login), Rexyl business contact, Website administrator | Admin review surface; no buyer accounts |
| Excluded | CRM, quotations, order processing, buyer portal, factory portal, payments | Keep these out of MVP; do not imply them |
| NFRs | "Reasonable" performance; responsive; HTTPS; spam protection; minimal data; no uptime SLA | Under-specified: needs measurable budgets without promising commercial SLAs |
| Markets | USA primary; Nordic Europe existing; Middle East secondary | English first; privacy must satisfy Nordic/EU expectations |
| Open items | 12 OQ + several "To Confirm" form fields and integrations | Decision log required before build |

**Verdict:** the BRD is a solid commercial baseline. It is weak exactly where the prototype is weak:
it does not define the communication process, ownership, persistence, privacy, content governance or
AI grounding. Those are the gaps this document closes.

---

## 2. Assessment: what is strong and what is missing

### Strong
- Clear business objective and target markets.
- Explicit exclusions (CRM, quotation, portals) — scope discipline.
- Correct honesty constraints for AI and factory ownership.
- Recognition that content and credentials must be approved.
- Realistic statement that no lead volume is guaranteed.

### Under-specified (will cause rework if not fixed)
1. **"Follow the approved prototype"** conflicts with the client's request to reorder the homepage and
   remove the fake AI presentation. Needs a change request, not an argument at build time.
2. **AI is Must-Have but the prototype is scripted.** The BRD describes real grounded AI (FR-05) while
   the reference file contains regex replies labelled "not a live AI". These are not the same feature.
3. **Inquiry success is undefined.** "Generate a confirmation" and "reach Rexyl" have no persistence,
   reference ID, retry, or failure evidence.
4. **No owner/SLA model.** Inquiries arrive but nobody is accountable for a response time.
5. **No privacy/consent/retention model** for PII and possible tech-pack uploads — despite targeting
   Nordic Europe (GDPR).
6. **No content approval workflow**, although "approved information only" is a recurring rule.
7. **No accessibility requirement** at all.
8. **No measurable performance, backup or security targets** (explicitly deferred).
9. **Analytics is activity-based** (`ai_assistant_open`) rather than outcome-based (qualified inquiries).
10. **No admin review surface** despite the permission matrix granting "review received inquiries".

---

## 3. Conflict register

| ID | Conflict | Source A | Source B | Resolution |
|---|---|---|---|---|
| C1 | AI prominence | BRD: AI Must-Have, journey step 3 | Client: AI-first homepage unnecessary; process first | **Keep AI, reposition it.** Process first; one scoped assistant entry point after the standard and capability finder. See §4. |
| C2 | Design authority | BRD: prototype is primary reference | Client: reorder homepage, remove fake behaviour | **Change request CR-01.** Prototype governs visual language and content structure, not mock behaviour. |
| C3 | Category count | BRD FR-03: four categories | Prototype: five (adds Workwear) | **CR-06.** Make categories configurable. Launch with four unless Rexyl confirms Workwear capability. |
| C4 | Inquiry fields | BRD: Buyer Type, Quantity, Timeline, Tech Pack "To Confirm" | Prototype already includes some | **CR-03.** Approve defaults; keep "Not sure yet" options. |
| C5 | Submission meaning | BRD: confirmation + delivery | Prototype: sends nothing | **Build real persistence + email.** No success UI without 2xx and a stored record. |
| C6 | Where inquiries are reviewed | BRD permission matrix: business contact reviews inquiries | BRD journey: email follow-up only | **Minimal admin queue + email.** Email alone loses leads. |
| C7 | Response commitments | Client direction: professional process | BRD: no SLA committed | **CR-04.** Publish response times only after MD approval; otherwise use "we aim to respond". |
| C8 | AI implementation | BRD FR-05: approved knowledge, refusals | Prototype: scripted regex | **Real RAG with guardrails** or no AI claim. Never ship a scripted bot labelled AI. |
| C9 | Privacy | BRD NFR: collect only what is needed | No consent, retention, cookie or DPA statement | **CR-05.** Add privacy notice, consent, retention, GA4 consent mode, sub-processor list. |
| C10 | Analytics purpose | BRD: AI engagement metric | Business goal: qualified inquiries | **Keep the event, change the KPI.** North star = qualified briefs. See §10. |

---

## 4. The AI decision (the important one)

### 4.1 Position
The AI Assistant stays as a **Must-Have**, but it is **not the front door**. It is a **grounded
pre-sales assistant** that supports the communication standard:

> The homepage teaches the process. The assistant answers approved questions about Rexyl, its
> categories, materials and process. When the question becomes a requirement, it hands the buyer to
> the brief — it does not become the requirement.

This satisfies FR-05 and the client's design direction without deleting a Must-Have.

### 4.2 Scope box (publish this next to the assistant)

**It answers:** company background, categories and example products, how the process works, materials
handling, markets served, office hours and contact routes, what the brief asks for.

**It refuses:** prices, quotations, MOQ commitments, lead times, capacity, certifications, factory
ownership, partner names, legal or commercial advice.

**It always offers:** "Start a sourcing brief" and "Contact the team".

**It is labelled:** "Answers use information approved by Rexyl. For commercial terms, a person will
reply after you submit a brief."

### 4.3 Placement rules (final)

| Surface | Rule |
|---|---|
| Hero | No AI. Primary CTA = Start a sourcing brief. |
| Header | Text link "Ask about Rexyl" (secondary), never a competing filled button |
| Homepage body | One section, **after** the Communication Standard and Capability finder |
| Floating widget | **Removed.** No persistent chat bubble competing with the primary CTA |
| Brief wizard | Contextual link "Need help describing your product?" opens the assistant with the draft context |
| Footer | A link under "Support" |

### 4.4 "Real AI or no AI" gate

If OQ-08 (provider, credentials, budget, DPA) is not resolved before the AI phase:

1. **Do not** ship the scripted prototype bot as "AI".
2. Launch with an **approved knowledge search** (same content, retrieval only, no generated prose),
   labelled "Search approved answers".
3. Add the generative assistant in the next release once the provider and DPA are approved.
4. Record this as a BRD change; it is a scope decision, not an engineering shortcut.

This protects the brand from the exact failure the BRD's own risk register warns about (RSK-04).

### 4.5 Grounding and guardrails (summary; detail in doc 04 §8)

- Retrieval over approved, versioned knowledge chunks only.
- Answer with citations to source titles; no citation → no answer.
- Output filter blocks price/MOQ/lead-time/certification/factory-ownership claims.
- Confidence threshold → fallback to brief/contact.
- 8 turns per session, token and daily cost caps, rate limits, kill switch.
- Transcripts retained 90 days with PII redaction; no training on buyer data.
- Golden-set evaluation before launch: ≥ 90% correct on approved questions, **zero** prohibited claims,
  100% fallback on out-of-scope questions.

### 4.6 AI success metrics (not vanity)

| Metric | Target | Why |
|---|---|---|
| Assistant → brief handoff rate | ≥ 12% of sessions | The assistant should create qualified conversations |
| Answer fallback rate | ≤ 25% | Measures knowledge coverage |
| Prohibited-claim incidents | 0 | Trust boundary |
| Human escalation accuracy | 100% for commercial questions | Compliance with FR-05 |
| Cost per session | within budget cap | Prevents runaway spend |

`ai_assistant_open` remains a diagnostic event, not a success KPI.

---

## 5. Reconciled homepage order

```text
Utility bar → Header (Ask about Rexyl · Start a brief)
→ Hero (process promise, no AI)
→ Communication Standard (first content block)
→ Capability finder (recommendation search)
→ Ask about Rexyl (single scoped assistant section)
→ Materials
→ How we work
→ Why Rexyl
→ Optional MD block (approved only)
→ Final CTA
→ Footer
```

This is the final order for P4/P5. It satisfies BRD FR-05 (assistant present and usable) and the client
instruction (process introduced first).

---

## 6. FR traceability matrix

| BRD ref | Requirement | Design response | Where | Phase | Acceptance evidence |
|---|---|---|---|---|---|
| FR-01 | Corporate website, clear nav, responsive | Real routes, IA, responsive layouts | 06, 04 | P4–P5 | Route tests, 320–1440 px screenshots, Lighthouse |
| FR-02 | Company info, approved only | Content model with approval metadata, CI gate | 01, 06 §4 | P3 | Build fails on unapproved fact; approval log |
| FR-03 | Four categories, approved descriptions/images | Configurable category registry | 09 CR-06 | P3–P5 | Config test; category pages render from approved content |
| FR-04 | Inquiry/RFQ with validation, confirmation, delivery | Brief wizard + API + persistence + acknowledgment email | 05, 06, spec | P6–P7 | E2E submit, DB row, email received, double-submit safe |
| FR-05 | AI assistant, approved info, refusals, inquiry route | Grounded RAG assistant + guardrails + handoff | 04 §8, spec/assistant | P9A | Golden-set report, prohibited-claim tests, fallback tests |
| FR-06 | Inquiry notification + backup | Outbox, provider webhooks, admin queue, fallback recipient | 05 §7 | P7, P9 | Forced failure test; retry; delivery log |
| FR-07 | Domain, HTTPS, production test, handover | Deployment runbook, env config, smoke tests | 08 §5–6 | P14 | HTTPS check, staging smoke test, handover doc |
| FR-08 | SEO + GA4 + Search Console | Metadata, sitemap, GA4 events, consent mode | 06, 09 §10 | P12 | Lighthouse SEO 100, GA4 DebugView, GSC verification |
| NFR-P | Reasonable performance | Measured budgets: LCP < 2.0s, INP < 200ms, CLS < 0.05 (p75 mobile) | 04 §10 | P12 | Lighthouse + field data note |
| NFR-A | Availability | Hosting-dependent; internal 99.9% target, no public SLA | 04 §10 | P14 | Uptime monitor configured |
| NFR-S | Security | ASVS L2, server validation, rate limits, MFA, CSP | 04 §11 | P10 | Security checklist + tests |
| NFR-Priv | Privacy / minimal data | Consent, privacy notice, retention, DPA, deletion | 09 G1 | P10 | Legal sign-off, consent records |
| NFR-B | Backup | PITR + restore rehearsal | 08 §6 | P14 | Restore test record |
| EV | Analytics events | GA4 mapping + server events | 09 §10 | P12 | Event debug evidence |
| CRM | In-house CRM module (**CR-09** — post-MVP scope extension) | Accounts, contacts, activities, tasks, campaigns, tags, derived pipeline, saved views, reports | 10, 11 | P3B | CRM-01…CRM-14 pass; role matrix enforced server-side |

---

## 7. Gap register

| ID | Gap | Severity | Impact if ignored | Action |
|---|---|---|---|---|
| G1 | No privacy notice, consent, cookie handling, retention or DPA | **Critical** | GDPR exposure (Nordic market), trust loss, legal risk | CR-05; privacy page; consent versioning; retention job |
| G2 | No content approval workflow | **High** | Unverified claims published; FR-02 violated | Approval metadata + CI gate + named approver |
| G3 | No inquiry persistence or admin review | **High** | Leads lost; no evidence of delivery; no follow-up | Brief record + admin queue (CR-07) + embedded CRM (CR-09) |
| G4 | No owner or response accountability | **High** | Buyer silence; SLA claims unmeasurable | Owner field + SLA timers (CR-04) |
| G5 | AI grounding, cost and evaluation undefined | **High** | Hallucinated commercial claims (RSK-04) | RAG + guardrails + golden set + budget cap |
| G6 | Analytics definitions are activity-only | Medium | Cannot judge acquisition effectiveness | North-star + funnel + UTM attribution |
| G7 | No accessibility requirement | **High** | Excludes users; quality/legal risk | WCAG 2.2 AA in NFRs and Definition of Done |
| G8 | Backup/RTO/RPO undefined | Medium | Data loss with no recovery path | PITR + quarterly restore test |
| G9 | Upload security undefined (if tech pack approved) | **High** | Malware, data leak | Presigned uploads, MIME/magic check, AV scan, private bucket |
| G10 | UAT process mentioned but undefined | Medium | Ambiguous acceptance and sign-off | §14 UAT matrix |
| G11 | No CMS/content update path or training | Medium | Rexyl cannot update content after handover | Decide CMS vs Git content; training + runbook |
| G12 | Category count mismatch (4 vs 5) | Medium | Inconsistent site and sales conversations | CR-06 decision |
| G13 | No multilingual plan for Middle East | Low | Future rework | English first, i18n-ready structure |
| G14 | Email deliverability/fallback unspecified | Medium | Inquiry reaches spam; buyer gets nothing | SPF/DKIM/DMARC, backup recipient, delivery log |
| G15 | No lead-source/UTM capture despite LinkedIn acquisition plan | Medium | Cannot measure campaign ROI | UTM persistence on draft + GA4 attribution |

---

## 8. Change requests (ready for BRD v1.1)

### CR-01 — Homepage information architecture and AI placement
**Affects:** 2.2, 5.2, FR-05.
**Change:** The homepage introduces the communication standard before any category recommendation or
assistant. The assistant is a single scoped section after the standard and capability finder, plus a
secondary header link. No floating chat widget.
**Rationale:** Buyer trust is decided before product browsing; AI-first presentation contradicts the
BRD's own honesty constraints.
**Impact:** Design + frontend only. No backend change.

### CR-02 — AI implementation standard
**Affects:** FR-05, OQ-08.
**Change:** Replace "AI assistant" with "grounded assistant using Rexyl-approved knowledge sources,
citations, refusal rules, fallback to human contact, and evaluation before launch." A scripted
response bot must not be presented as AI.
**Impact:** Adds RAG, knowledge management, evaluation and provider cost. This is the real cost of
FR-05 and should be estimated explicitly.

### CR-03 — Inquiry form fields and persistence
**Affects:** FR-04, OQ-06.
**Change:** Approve all fields; keep "Not sure yet" for quantity and timeline; make tech-pack upload
**in scope** with size/type limits and scanning, or explicitly defer it. Every submission is persisted
with a reference ID and acknowledged by email.
**Impact:** Backend + storage + email. Without this, FR-04 cannot pass acceptance.

### CR-04 — Response commitments
**Affects:** 7 (NFR), 2.3 (KPIs).
**Change:** If Rexyl approves, publish: acknowledgment immediately, human review within 1 business day,
qualification within 2 business days of a complete brief, all in Dhaka business hours. If not
approved, publish "we aim to respond within two business days" and do not measure SLA compliance.
**Impact:** Operational discipline; requires an owner and backup.

### CR-05 — Privacy, consent and retention
**Affects:** 7 (Privacy), 4.1.
**Change:** Add privacy notice, consent checkbox with version, GA4 consent mode, retention period,
deletion request path, sub-processor list and DPA for email/AI/hosting.
**Impact:** Legal review required before launch. Non-negotiable for Nordic/EU traffic.

### CR-06 — Product categories
**Affects:** FR-03.
**Change:** Launch with the four BRD categories (Knitting, Woven, Denim, Sweater). Add Workwear only
if Rexyl confirms capability and approved descriptions. Make the category list configuration-driven.
**Impact:** Content only.

### CR-07 — Inquiry review surface
**Affects:** 4.2 (permission matrix), FR-06.
**Change:** Add a minimal authenticated review queue (list, detail, status, owner, reply) alongside
email notification. The BRD already grants "review received inquiries" to the business contact.
**Impact:** One admin module; can be a simple protected page in MVP.

### CR-08 — Accessibility and measurable NFRs
**Affects:** 7 (NFRs).
**Change:** Adopt WCAG 2.2 AA, Core Web Vitals budgets, browser support list, backup restore target and
security baseline (ASVS L2). Replace "reasonable" with numbers.
**Impact:** Adds QA time, prevents late rework.

### CR-09 — In-house CRM module in the admin desk (post-MVP scope extension)
**Affects:** 3.4 (out of scope: "CRM system integration"), 4.2 (permission matrix: review inquiries).
**Change:** Add an **embedded CRM module** to the admin desk — accounts, contacts, activities, tasks,
campaigns, tags, a derived commercial pipeline, saved views and reports. Released in Phase 3B behind the
`crm_enabled` feature flag, after the base brief queue is accepted.
**Rationale:** the BRD grants the business contact permission to review inquiries but provides no
surface to do so. Email alone loses leads and cannot answer "what happened next?". A third-party CRM is
excluded for good reasons (cost, DPA, sync drift); an in-house module on the same schema avoids all of
them. The pipeline is a **projection** of the brief state machine, so there is no second source of truth.
**Impact:** +2–3 weeks for one full-stack engineer; no new vendor, no new database, no change to the
buyer-facing MVP. Data model and screens are specified in docs 10 and 11.
**Decision owner:** MD + NineCube. If deferred, the desk still ships with the brief queue and the CRM
tables remain empty (the schema is additive and harmless).

---

## 9. Revised MoSCoW (recommended)

| Priority | Item | Change from BRD |
|---|---|---|
| Must | Responsive corporate website, real routes | Same |
| Must | Approved company content with governance | Elevates an assumption to a requirement |
| Must | Product categories (configurable) | Same |
| Must | Inquiry/RFQ **with persistence, reference ID and acknowledgment email** | Makes FR-04 testable |
| Must | Inquiry notification **plus minimal review queue** | Adds CR-07 |
| Must | **Grounded AI assistant** with guardrails and evaluation | Clarifies FR-05 |
| Must | **Privacy, consent and retention** | New (G1) |
| Must | **Accessibility WCAG 2.2 AA** | New (G7) |
| Must (post-MVP) | **Embedded CRM module** — accounts, contacts, activities, tasks, derived pipeline, reports | CR-09; Phase 3B behind `crm_enabled` |
| Must | Domain, HTTPS, production smoke test | Same |
| Should | Basic SEO, GA4, Search Console | Same |
| Should | Response-time commitments (pending MD approval) | CR-04 |
| Should | UTM/lead-source attribution | Supports LinkedIn plan |
| Could | Case studies (verified only) | Same |
| Could | Multilingual (Arabic/German/French) | Future |
| Won't | CRM, buyer login, automated quotation, order management, payments | Same |

---

## 10. Measurement plan (effective, not vanity)

**North star:** qualified sourcing briefs per month (briefs that pass completeness and receive a
PROCEED decision).

**Funnel:** visit → communication standard viewed → brief started → brief submitted → acknowledged in
SLA → qualified → sampling.

**BRD event mapping (GA4):**

| BRD event | Implementation | Notes |
|---|---|---|
| `page_view` | GA4 automatic + route name | Consent mode applied |
| `product_category_view` | `category_view` with category slug | Fires on category page and finder selection |
| `inquiry_form_start` | `brief_started` | Includes source and prefilled category |
| `inquiry_form_submit` | `brief_submitted` | **Server-side** event, not client-only |
| `ai_assistant_open` | `assistant_open` | Diagnostic only |
| — (new) | `assistant_answer`, `assistant_fallback`, `assistant_handoff` | Measures assistant usefulness |
| — (new) | `brief_step_completed`, `brief_submit_failed`, `brief_resumed` | Diagnoses drop-off |
| — (new) | `sla_ack_met`, `sla_qualify_met` | Operational quality |

**CRM operating metrics (desk-only, not GA4):** open briefs per owner, SLA compliance by owner,
median time in stage, next-action coverage (active briefs with `next_action_at` set), duplicate
candidates, provisional accounts, lost-reason distribution. Definitions are fixed in doc 10 §10 so two
reports cannot disagree.

**Attribution:** persist `utm_*`, `gclid`, `li_fat_id` and referrer on the draft; include source in the
inquiry notification and admin queue. This is what makes the LinkedIn-led acquisition measurable.

**Reporting cadence:** weekly funnel, weekly SLA board, monthly qualified-brief review.

---

## 11. Risk register additions

| ID | Risk | Severity | Mitigation |
|---|---|---|---|
| RSK-08 | Assistant produces a prohibited commercial claim | High | Output filter, zero-tolerance test, human-reviewed knowledge, kill switch |
| RSK-09 | Privacy breach / GDPR complaint | High | Consent, minimisation, retention, DPA, access control, deletion path |
| RSK-10 | Inquiry email lands in spam or bounces | High | SPF/DKIM/DMARC, provider webhooks, backup recipient, admin queue |
| RSK-11 | Form spam / abuse | Medium | Turnstile, honeypot, rate limits, triage flags |
| RSK-12 | AI cost exceeds budget | Medium | Token caps, session limits, caching, daily budget alert |
| RSK-13 | Fake-AI perception damages brand | High | "Real AI or no AI" gate; honest labelling |
| RSK-14 | Category/content mismatch with sales reality | Medium | Config-driven categories; approval workflow |
| RSK-15 | Content approval delays launch | High | Content sprint in Phase 0; launch with omissions, not placeholders |
| RSK-16 | Accessibility defects found late | Medium | axe in CI from Phase 1; keyboard tests each phase |

---

## 12. Open questions: BRD mapping and recommended defaults

| BRD | Question | Recommended default | Owner | Blocks |
|---|---|---|---|---|
| OQ-01 | Final company profile approved? | Approve a short factual profile; omit unverified numbers | Rexyl | P3, launch |
| OQ-02 | Detailed products per category? | 3–5 examples per category, approved | Rexyl | P3 |
| OQ-03 | Public manufacturing capabilities? | Publish coordination role, not factory claims | Rexyl | P3 |
| OQ-04 | Verified certifications? | Publish none until evidence is provided | Rexyl | P3 |
| OQ-05 | Inquiry receiving email? | `info@rexyl.net` + a named backup | Rexyl | P7 |
| OQ-06 | Tech-pack upload? | **Yes**, 15 MB, PDF/PNG/JPG/DOCX/ZIP, scanned | Rexyl + Eng | P7 |
| OQ-07 | Domain/hosting access? | Rexyl owns domain; NineCube gets delegated access | Rexyl | P14 |
| OQ-08 | AI provider/account? | Approved provider with DPA; budget cap; fallback to knowledge search | NineCube + Rexyl | P9A |
| OQ-09 | Admin access after launch? | 2 staff accounts with MFA; content editor role | Rexyl | P14 |
| OQ-10 | GA4/GSC ownership? | Rexyl-owned property; NineCube delegated admin | Rexyl | P12 |
| OQ-11 | Prototype page structure final? | Visual language yes; behaviour per CR-01 | Both | P4 |
| OQ-12 | Final content and launch approval? | MD signs a launch checklist | Rexyl | P14 |
| **New** | Response-time commitments? | 1 business day ack / 2 business days qualification, if operationally possible | MD | P3 |
| **New** | Retention period? | 24 months after last activity | Rexyl + legal | P10 |
| **New** | Workwear category? | Launch with four; add Workwear only if confirmed | Rexyl | P3 |
| **New** | Cookie/consent approach? | GA4 consent mode + banner for EU/Nordic | Rexyl + legal | P12 |
| **New** | AI data processing region/DPA? | Provider with DPA, no training on data | Provider | P9A |

---

## 13. Effective delivery approach

The BRD's Must-Haves are not equally risky. Build in this order to reduce risk fastest:

1. **Week 1 — Decisions and content sprint.** Close OQ-01..12, approve the communication standard,
   categories, field list, response commitments, privacy text and AI provider. Content is the
   longest-lead item (RSK-01); start it before code.
2. **Weeks 2–4 — Marketing site + standard + finder.** Real routes, tokens, approved copy, SEO
   foundations, accessibility from day one. This is independently launchable.
3. **Weeks 4–7 — Inquiry pipeline.** Brief wizard, persistence, acknowledgment email, admin queue,
   notification fallback. This is the commercial core; do not let it follow AI.
4. **Weeks 6–9 — Grounded assistant.** Knowledge base, RAG, guardrails, handoff, evaluation. Run in
   parallel with the desk only if the team has capacity; otherwise after the pipeline is stable.
5. **Weeks 8–10 — Hardening and launch.** Security, privacy, performance, UAT, deployment, handover.

**Why not AI first?** Because AI without a working inquiry pipeline produces conversations that go
nowhere. The pipeline is what converts; the assistant is what unblocks questions. Build the converter
first.

**Launch without omissions, not placeholders.** If a photo, certification or case study is not approved,
remove the section. A shorter honest site outperforms a complete-looking mock.

---

## 14. UAT / acceptance matrix

Each item must be evidenced, not asserted.

| ID | Test | Evidence |
|---|---|---|
| UAT-01 | Homepage order: standard before finder before assistant | DOM order screenshot |
| UAT-02 | Every nav item and CTA resolves to a real route | Link crawl report |
| UAT-03 | Mobile 320–430 px, tablet, desktop usable | Screenshot set |
| UAT-04 | Brief validation rejects missing/invalid fields | Test recording |
| UAT-05 | Valid brief persists, returns reference, sends acknowledgment | DB row + email |
| UAT-06 | Duplicate submit creates one brief | Idempotency test |
| UAT-07 | Inquiry notification reaches recipient; failure is visible | Provider log + forced failure |
| UAT-08 | Admin can review and change brief status | Desk recording |
| UAT-09 | Assistant answers approved questions with citations | Golden-set report |
| UAT-10 | Assistant refuses price/MOQ/lead time/certification | Prohibited-claim test |
| UAT-11 | Assistant falls back and offers brief/contact | Fallback test |
| UAT-12 | Privacy consent recorded; policies reachable | Consent record + page links |
| UAT-13 | Keyboard-only completion of brief | Keyboard test |
| UAT-14 | axe: zero critical/serious | axe report |
| UAT-15 | Lighthouse targets on four main routes | Lighthouse JSON |
| UAT-16 | HTTPS, sitemap, robots, GA4 events | Live checks + DebugView |
| UAT-17 | Backup restore rehearsed | Restore log |
| UAT-18 | CRM: account, contact, activity, task flows; derived pipeline cannot be hand-edited | CRM-01…09 evidence |
| UAT-19 | CRM role matrix enforced server-side; erasure anonymises without deleting the brief | API test matrix + before/after dump |

Sign-off: MD (business), NineCube (delivery), engineering lead (technical), with a dated checklist.

---

## 15. Seven recommendations that matter most

1. **Keep the AI Must-Have, but never as the front door.** Process first; one scoped assistant section.
2. **Make AI real or don't call it AI.** A regex bot labelled "AI" is a reputational risk the BRD
   itself warns about.
3. **Treat the inquiry as a record, not an email.** Persistence, reference ID, acknowledgment and an
   admin queue are the difference between a lead and a lost message.
4. **Publish response times only if Rexyl can keep them.** Then measure them.
5. **Close privacy before launch, not after.** Nordic traffic makes consent and retention mandatory.
6. **Make content approval a build gate.** "Approved information only" needs a mechanism, not a promise.
7. **Measure qualified briefs, not AI opens.** Engagement is a diagnostic; qualification is the outcome.

---

## 16. What was applied in this revision

| Document | Change made because of the BRD |
|---|---|
| `README.md` | Adds D5 (AI as scoped assistant), updates the system definition, adds this document |
| `01-system-introduction.md` | Assistant retained within the system; "not AI-first" positioning; assistant copy and naming |
| `02-brd-audit.md` | A1 resolved by repositioning + rebuilding the assistant (FR-05), not deleting it; A3/A4 cross-referenced to BRD |
| `03-communication-standard.md` | Assistant defined as pre-stage support; response commitments marked pending MD approval (CR-04) |
| `04-system-architecture.md` | Assistant module, knowledge module, pgvector, AI policy, guardrails, evaluation gate, failure modes, metrics, cost limits; CRM module in §4.7 and `crm_enabled` flag |
| `05-backend-data-and-api.md` | Knowledge, session, message and feedback tables; assistant endpoints, examples, rate limits and tests; physical-schema authority pointer, CRM endpoints, identity resolution, contacts uniqueness change |
| `06-homepage-and-intake-spec.md` | Final order: standard → finder → **one assistant section**; assistant copy, behavior, analytics, a11y |
| `07-prompt-library.md` | Contract updated; P0 now BRD traceability; new P9A grounded-assistant phase; P4/P10/P13 updated |
| `08-roadmap-and-decisions.md` | Assistant phase 2B, AI gate, ADRs 11–13, BRD OQ mapping, revised KPIs and launch checks |
| `09-...` (this file) | Conflict register, AI decision, gap register, CR-01…09, revised MoSCoW, measurement plan, risk additions, UAT |
| `10-crm-and-admin-desk.md` | **New** — in-house CRM scope (CR-09), object model, pipeline projection, desk IA, workflows, permissions, reports, CRM UAT |
| `11-database-schema-and-erd.md` | **New** — conventions, ER diagrams A–D, relationship contract, table dictionary, retention, migrations, capacity |
| `12-technology-stack.md` | **New** — locked stack (ADR-17), frontend/backend/data/AI choices, extension seams, engineering practices, upgrade policy |
| `db/migrations/*.sql` | **New** — runnable PostgreSQL schema (9 forward-only migrations) + `db/tests/smoke.sql` |
| `spec/crm.openapi.yaml` | **New** — 21 CRM paths, 29 operations, 29 schemas |
| `spec/domain/crm.ts` | **New** — roles/permissions, pipeline map, assignment and dedupe helpers |
| `spec/assistant.openapi.yaml` | 9 assistant/knowledge endpoints |
| `spec/domain/assistant.ts` | Assistant scope, prohibited-output patterns, fallbacks, limits, prompt, evaluation criteria |
