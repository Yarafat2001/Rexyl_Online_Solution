# 07 — Aligned Prompt Library

The original 10-prompt library was generic: it could build any website. This version is aligned to
**Rexyl Sourcing Desk**, the documents in this package, and **BRD-REXYL-001 v1.0**. It also fixes the
original library's structural gaps: it had no architecture/backend phase, no security/privacy phase,
no grounded-AI phase and no CRM phase — so "Add Working Features" was doing several jobs at once and
the BRD's Must-Have AI assistant (FR-05) and the desk's CRM module had no delivery path.

> **BRD note:** the BRD makes the AI assistant a Must-Have. These prompts therefore keep a dedicated
> assistant phase (P9A) with real grounding, guardrails and evaluation — not the prototype's scripted
> bot and not a hero-section chatbot.

---

## 1. How to use

1. Paste **§2 Prompt contract** at the top of every session. It carries the non-negotiables.
2. Run prompts in order. Do not start a phase until the previous phase's *Done when* is true.
3. Attach or reference the relevant doc in each prompt (`docs/03-…`, `spec/…`).
4. Never let a prompt invent business facts. Placeholders must be labelled `[NEEDS APPROVAL]`.
5. A prompt may not claim a test passed unless it was actually run.

### 2. Prompt contract (paste first)

> **Project:** Rexyl Sourcing Desk — a communication-first buyer intake and sourcing coordination system
> for Rexyl Textile Limited (Bangladesh apparel sourcing: knits, woven, denim, sweaters, workwear;
> imported fabrics and raw materials).
>
> **Context files:** `docs/01-system-introduction.md` … `docs/09-brd-alignment-and-traceability.md`,
> `spec/`, and `BRD-REXYL-001` (`BUSINESS REQUIREMENTS DOCUMENT_REXYL.docx`).
>
> **Non-negotiables:**
> 1. AI is a **grounded, scoped assistant** (BRD FR-05): it answers only from approved knowledge, cites
>    sources, refuses commercial terms and hands off to the brief. Never the hero, never the primary
>    CTA, never a scripted bot labelled AI, never an ungrounded answer.
> 2. The communication standard appears before any capability recommendation and before the assistant.
> 3. One intake = one versioned brief. Assistant handoff, category cards and material links only
>    prefill it. No parallel intake paths.
> 4. Never generate or display price, MOQ, lead time, capacity or certification claims without a
>    human-authored, approved record.
> 5. Success UI only after the server confirms persistence. Never fake a success state.
> 6. Server-side validation is authoritative; the client schema mirrors it.
> 7. No secrets in client code. No unapproved factual content. Placeholders marked `[NEEDS APPROVAL]`.
> 8. WCAG 2.2 AA, keyboard-complete flows, reduced-motion respected.
> 9. Respect the BRD scope: no third-party CRM, buyer login, quotation, order management or payments
>    in the MVP. The in-house CRM module is Phase 3B behind `crm_enabled` (CR-09) and reuses the brief;
>    it never creates a second deal record or a second state machine.
> 10. Every phase updates the FR traceability matrix in doc 09 §6 with evidence.
>
> **Output rules:** state assumptions explicitly; distinguish implemented vs. recommended; report what
> you actually ran; keep scope inside the current phase.

---

## 3. The prompt sequence

| New | Prompt | Replaces original | Gate to next phase |
|---|---|---|---|
| P0 | Lock BRD & communication standard | 1 (partly) | Standard approved by MD |
| P1 | Architecture, data model, API contract | 1 (partly) | ERD + OpenAPI reviewed |
| P2 | Visual design system | 2 | Tokens + component inventory approved |
| P3 | Content & copy system | 3 | Every string has approval metadata |
| P4 | Site shell + homepage | 4 | Homepage order matches doc 06 |
| P5 | Communication standard page + capability finder | 5 | Deep links work; no assistant on these routes |
| P6 | Brief wizard frontend | 6 (partly) | Keyboard-complete, resumable |
| P7 | Intake backend & persistence | 6 (partly) | Submit survives refresh + duplicate |
| P8 | Admin desk | 6 (partly) | Staff can triage → qualify with audit |
| P8B | CRM module (accounts, contacts, activities, tasks, pipeline) | — | CRM flows pass; pipeline derived; roles enforced |
| P9 | Notifications, SLA, observability | — | Ack email + SLA timers verified |
| P9A | Grounded AI assistant (BRD FR-05) | — | Golden set passes; zero prohibited claims |
| P10 | Security, privacy, abuse hardening | — | ASVS L2 checklist passed |
| P11 | Mobile & accessibility pass | 7 | Axe clean, 320 px clean |
| P12 | SEO & performance | 8 | Lighthouse targets met |
| P13 | QA & launch readiness | 9 | P0/P1 defects closed |
| P14 | Deployment & operations handover | 10 | Live, monitored, rollback tested |

---

## P0 — Lock the BRD and communication standard

> Act as a business analyst for an apparel sourcing company. Read `BRD-REXYL-001` and `docs/09`, then
> produce a one-page alignment lock: the BRD objectives, the six-stage communication standard, the
> refusal rules, the AI assistant scope (FR-05), the SLAs in Dhaka business hours, the buyer personas,
> and the measurable success criteria for the first 90 days. Produce the buyer-facing standard (max
> 250 words) and a traceability matrix mapping every FR/NFR to a design section, phase and acceptance
> evidence. List every statement requiring business approval and every conflict needing a change
> request. Do not invent response times, certifications, volumes or market claims. Mark unknowns
> `[NEEDS APPROVAL]`.
>
> **Deliverables:** alignment lock, buyer-facing standard, FR traceability matrix, change-request list,
> approval checklist.
> **Done when:** every BRD Must-Have has an owner, a phase and evidence, and the MD can approve or
> reject each business item without a follow-up question.

## P1 — Architecture, data model and API contract

> Act as a senior backend architect. From `docs/04`, `docs/05`, `docs/09`, `docs/10`, `docs/11` and
> `docs/12`, produce: (a) a container diagram and module boundaries for a modular monolith with an outbox
> worker, a grounded assistant module and an embedded CRM module; (b) the brief state machine with guards
> and actors; (c) an ERD and table definitions with invariants, including knowledge sources/chunks,
> assistant sessions/messages, accounts, contacts, activities and tasks; (d) an OpenAPI 3.1 contract
> for the buyer, assistant and CRM endpoints; (e) the idempotency and optimistic-concurrency strategy;
> (f) the failure/degradation matrix, including assistant provider failure. Keep the buyer flow
> account-free via signed draft tokens. Justify every table and endpoint by the stage or BRD
> requirement it supports; no second deal record and no second mutable stage field.
>
> **Deliverables:** architecture diagram, ERD, `spec/openapi.yaml` + `spec/crm.openapi.yaml`, state
> machine code, migration set, ADR list, and the locked stack decision (doc 12).
> **Done when:** a developer can implement the submit path and the desk from the contract without
> asking where data goes, and every transition has a guard and an audit event.

## P2 — Visual design system

> Act as a product designer. Build on the prototype's existing identity (red `#d31826`, ink `#0c0c0c`,
> off-white `#f6f5f1`, heavy sans headings, editorial italic accents) but remove the gimmicks. Define
> tokens for colour, type scale, spacing, radii, borders, shadows, motion and focus. Specify components:
> header, nav, buttons, cards, step timeline, form fields, chips, file upload, alerts, tables, footer.
> Show desktop and mobile layouts for the homepage and the brief wizard. Prioritise readable body text
> (≥ 16 px), strong contrast (AA), visible focus, 44 px touch targets, and a calm, credible tone.
> Deliver tokens as CSS custom properties and a component inventory with states (default, hover, focus,
> active, disabled, error, loading, empty).
>
> **Deliverables:** token file, component inventory, annotated desktop/mobile frames.
> **Done when:** no component in the inventory lacks a focus, error and loading state.

## P3 — Content and copy system

> Act as a B2B copywriter for apparel sourcing. Write the complete copy for the routes in `docs/06`:
> home, communication standard, capabilities, materials, about, brief steps, status, privacy, 404,
> transactional emails T1–T4. Use plain, specific, accountable language: what happens, who does it, by
> when. Ban hype adjectives and vague claims. Do not invent testimonials, client names, volumes,
> certifications, prices or lead times. Every factual statement must carry approval metadata
> (`approved`, `approvedBy`, `approvedOn`, `source`). Mark unknowns `[NEEDS APPROVAL]`.
> Keep headings scannable and CTA labels literal ("Start your sourcing brief", not "Get started").
>
> **Deliverables:** copy deck organised by route and section, email templates, approval metadata,
> glossary of banned words.
> **Done when:** a reviewer can tell which sentences are safe to publish today and which are blocked.

## P4 — Site shell and homepage

> Act as a senior frontend engineer. Implement the site shell and homepage in Next.js + TypeScript using
> the tokens from P2 and copy from P3. Enforce this order: utility bar → header → hero → communication
> standard → capability finder → **Ask about Rexyl (single assistant section)** → materials → how we
> work → why Rexyl → optional MD block → final CTA → footer. No floating chat widget, no AI in the hero,
> no AI as the primary CTA, no carousel, marquee, photo-slot control or editable content. Use semantic
> landmarks, real links, and one `<h1>`. Make the standard a semantic ordered list that reads correctly
> on mobile. Gate the MD block behind approved content. Render the assistant section as a static
> scoped panel when the feature flag is off. Provide the 404 page and layout shell.
>
> **Deliverables:** homepage, layout, header/footer, assistant section shell, 404, component tests for
> the standard and assistant ordering.
> **Done when:** DOM order is standard → finder → assistant, no "prototype" wording exists, and the
> primary CTA is "Start your sourcing brief".

## P5 — Communication standard page and capability finder

> Continue in the existing project. Build `/how-we-communicate` with the full six-stage standard, buyer
> responsibilities, Rexyl deliverables, SLAs, refusal rules and escalation. Build the capability finder
> as a deterministic selector: five categories, each opening `/brief?category=<slug>` with the value
> preselected and editable. The finder must not ask for contact details and must not claim price, MOQ,
> lead time or certification. Add active navigation states, deep-link handling and a "not sure" path
> that starts the brief at the description step. Link the standard from the hero, the finder and the
> footer.
>
> **Deliverables:** standard page, finder component, routing, link checks.
> **Done when:** every finder card produces a working brief URL with the correct preselection, and the
> standard is reachable in one click from the homepage hero.

## P6 — Brief wizard frontend

> Implement the five-step brief from `docs/06` §3 using the shared Zod schema. Requirements: draft
> creation on step 1, autosave with version conflicts handled, resume link, conditional fields
> (Workwear compliance), "not sure yet" options, file upload with progress and scan state, review step
> with edit links, versioned consent, and submit. Implement every state in §3.4, including save failure
> and submit failure, with no false success. Full keyboard support, live-region announcements, inline
> errors tied with `aria-describedby`, and focus management on step change and error. Analytics events
> per §3.6 with no PII.
>
> **Deliverables:** wizard routes/components, schema integration, state handling, unit + E2E tests for
> the happy path, validation, resume and double-submit.
> **Done when:** a keyboard-only user can complete and submit on a 320 px viewport, and refreshing at
> any step restores the draft.

## P7 — Intake backend and persistence

> Implement the intake module and buyer API from `spec/openapi.yaml`: create draft, autosave with
> `If-Match`, submit with `Idempotency-Key`, signed token scopes, attachments via presigned URLs,
> buyer replies, withdrawal, and read-only status. Use a single transaction for submit that locks the
> brief, re-validates, writes the immutable version, the stage event and the outbox rows. Enforce
> server-side validation and rate limits. Return the same response for a repeated idempotency key.
> Add integration tests for double submit, version conflict, expired token, oversized upload and
> invalid transition. No external calls inside the transaction.
>
> **Deliverables:** migrations, module code, route handlers, integration tests, seed script.
> **Done when:** submitting twice with one key creates exactly one brief version and one acknowledgment
> event, and a failed email send does not roll back the submission.

## P8 — Admin desk

> Build `/desk` for Rexyl staff: MFA-gated login, role-based access (MD, LEAD, COORDINATOR, FINANCE,
> VIEWER), queue with stage/owner/SLA filters, brief detail with requirement summary, version diff,
> attachments, message thread, stage timeline and transition panel. Transitions must use the shared
> state machine and show guard failures in plain language. External replies use versioned templates
> and require approval for non-owners. Every action writes the audit log. Include SLA countdowns,
> assignment, request-info with numbered questions, qualify, decline (with reason category), withdraw
> and archive. Provide CSV export of a filtered queue.
>
> **Deliverables:** admin app, auth/RBAC, queue, detail, transition flow, audit wiring, tests for the
> authz matrix.
> **Done when:** a coordinator can take a submitted brief to QUALIFIED without leaving the desk, and
> every transition is attributable in the audit log.

## P8B — CRM module (in-house, CR-09)

> Implement the embedded CRM described in `docs/10` against the schema in `docs/11` and `db/`. Build:
> accounts (`companies`), people (`contacts`), activities, tasks, campaigns, tags, saved views, the
> account/contact 360 screens and the "Today" work list. The commercial pipeline is a **read-only
> projection** of the brief state machine — render the board from `commercial_stage`, disable drag, and
> offer only legal stage transitions from the brief. Enforce the role/permission matrix server-side on
> every endpoint (including `value.read` and `brief.assign` scope rules). Implement duplicate detection
> and an explicit, field-by-field merge with audit. Implement SOFT delete only; no cascade delete of
> business records. Add the reports in doc 10 §10 with fixed definitions. Do not add a second deal
> object, a second stage field, an auto-sender, or a third-party CRM dependency.
>
> **Deliverables:** CRM screens, CRM API, permission middleware, merge workflow, reports, tests for the
> matrix and pipeline derivation.
> **Done when:** CRM-01…CRM-14 in doc 10 §14 pass, the pipeline cannot be hand-edited, and a coordinator
> can work a brief from first contact to won/lost without leaving the desk.

## P9 — Notifications, SLA and observability

> Implement the outbox worker and notification module: acknowledgment (T1), missing information (T2),
> qualified (T3), declined (T4), internal alerts, SLA-at-risk and breach timers, and the 09:00 Dhaka
> digest. Use provider webhooks to record delivery, bounce and complaint. Add retries with backoff,
> dead-letter handling and an alert on dead-letter growth. Instrument traces from submit through
> database, outbox and email using a shared request ID. Add the metrics and alerts listed in
> `docs/04` §12, plus a funnel and SLA dashboard. Make email failure degrade gracefully: the brief
> persists, the desk sees "email pending", and the buyer sees a truthful message.
>
> **Deliverables:** worker, templates, webhook handler, metrics, dashboards, alert rules, runbook.
> **Done when:** a forced provider failure still leaves a persisted brief, a visible pending state and
> a successful retry, with no duplicate acknowledgment.

## P9A — Grounded AI assistant (BRD FR-05)

> Act as an AI engineer building a grounded pre-sales assistant for a B2B apparel sourcing site.
> Implement FR-05 as retrieval-grounded generation, not a chatbot persona: approved knowledge sources
> with version and approval metadata; chunking and embeddings; top-k retrieval with a similarity
> threshold; a versioned system prompt; answers only from retrieved context; citations; input and
> output guardrails; a fixed fallback; an editable handoff into the brief; session/turn limits; token
> and daily budget caps; a kill switch; and transcript logging with PII redaction and 90-day retention.
> Build the knowledge admin (draft → approve → embed → retire) and the unanswered-question queue.
> Write a 50-question golden set and a prompt-injection suite. Enforce zero prohibited claims about
> price, MOQ, lead time, capacity, certifications, factory ownership or partner names. Do not build a
> floating widget or a hero chatbot. If the provider/DPA/budget gate is not approved, implement
> approved knowledge search only and label it as search, not AI.
>
> **Deliverables:** knowledge schema + ingestion, assistant API, guardrails, handoff, evaluation
> harness, admin screens, metrics, cost controls.
> **Done when:** golden-set accuracy ≥ 90%, zero prohibited-claim incidents, 100% out-of-scope
> fallback, citations valid, kill switch verified, and the site/brief still work with the assistant off.

---

## P10 — Security, privacy and abuse hardening

> Act as an application security engineer. Audit the implementation against OWASP ASVS Level 2 and
> `docs/04` §11. Verify: server-authoritative validation, token scope and expiry, admin MFA and RBAC,
> CSRF, rate limits, Turnstile, upload MIME/magic-byte checks and scan gating, CSP/HSTS/referrer
> headers, secret handling, log redaction, consent versioning, retention job and deletion path.
> Include the assistant: prompt injection, knowledge poisoning, output-filter bypass, PII leakage in
> transcripts, provider data-retention settings, budget-abuse rate limits, admin-only knowledge
> approval, and kill-switch authorisation. Test for IDOR on brief IDs, token replay, upload spoofing,
> XSS in notes and template injection. Fix what you find and add regression tests. Produce a findings
> table with severity, evidence and status.
>
> **Deliverables:** security report, fixes, regression tests, privacy notice and sub-processor list.
> **Done when:** no critical/high finding remains open and every fix has a test.

## P11 — Mobile and accessibility pass

> Review the whole product as a mobile UX and accessibility specialist at 320, 360, 390, 768, 1024 and
> 1440 px, plus 200% zoom. Fix horizontal overflow, cramped sections, small tap targets, broken menus,
> overflowing inputs, awkward crops and sticky-element collisions. Verify keyboard-only completion of
> the brief and the admin transition flow, visible focus, logical heading order, labelled controls,
> error announcements, reduced-motion behaviour and contrast. Run axe on every template and fix
> critical/serious issues. Report measured results and anything that still needs manual device testing.
>
> **Deliverables:** fixes, axe report, viewport screenshots, manual test checklist.
> **Done when:** axe has zero critical/serious issues, 320 px has no horizontal scroll, and the brief is
> completable with the keyboard alone.

## P12 — SEO and performance

> Act as a technical SEO and performance engineer. Add unique titles and meta descriptions per route,
> correct heading structure, descriptive alt text, Open Graph/Twitter metadata, canonical URLs, sitemap
> and robots. Add Organization and LocalBusiness structured data only for verified facts. Ensure
> `/brief` and `/status` are `noindex`. Set performance budgets (LCP < 2.0 s, INP < 200 ms, CLS < 0.05
> at p75 mobile), reserve media space, avoid lazy-loading the hero, and keep third-party scripts to
> the minimum. Measure with Lighthouse and report before/after numbers; separate measured results from
> recommendations you could not test. Domain: `[NEEDS APPROVAL]` until confirmed.
>
> **Deliverables:** metadata, sitemap, robots, JSON-LD, budget config, measurement report.
> **Done when:** Lighthouse mobile meets the targets on the four main routes and no page is indexed
> with a placeholder title.

## P13 — QA and launch readiness

> Act as a QA lead. Audit the complete product: all routes, the brief happy path and failure paths,
> resume, attachments, missing-info reply, withdrawal, admin triage-to-qualify, email delivery, 404,
> keyboard access and mobile layouts. Include the assistant: approved answer, citation, refusal,
> fallback, handoff prefill, kill switch, provider failure and answer latency. Run the 50-question
> golden set and prompt-injection suite. Check broken links, missing assets, console errors, unapproved
> placeholders and exposed secrets. Run unit, integration, E2E, axe and security tests. Fix P0/P1
> defects and retest. Produce a pass/fail matrix with evidence (command, screenshot, log) and an
> explicit "not verified" list. Do not claim a test passed unless you ran it.
>
> **Deliverables:** QA matrix, defect log, retest evidence, go/no-go recommendation.
> **Done when:** no P0/P1 defect is open and every "passed" item has evidence attached.

## P14 — Deployment and operations handover

> Act as a deployment engineer. Prepare production: environment variables, migrations as a release
> step, preview environments, backups and PITR, HTTPS and DNS for the approved domain, monitoring and
> alert routing, log retention, and a rollback procedure using immutable builds. Write a
> beginner-friendly operator guide: how to deploy, how to restore, how to rotate secrets, how to
> respond to an SLA breach, how to handle a data-deletion request, and how to update approved content.
> Run the production build and a staging smoke test. Keep real credentials out of the repository and
> examples. Clearly separate "deployment-ready" from "live".
>
> **Deliverables:** deployment guide, env template, migration plan, monitoring checklist, rollback
> rehearsal record, launch checklist.
> **Done when:** a second engineer can deploy and roll back by following the guide alone, and the smoke
> test passes on the staging URL.

---

## 4. Prompt hygiene rules

- **One phase per session.** Long sessions drift; re-paste the contract.
- **Attach the spec, not the memory.** Reference file paths; do not rely on earlier chat.
- **Ask for evidence.** "Show the command and output" beats "confirm it works".
- **Force a diff review.** Every generated file must be reviewed before the next phase.
- **Keep the refusal rules in every prompt that touches buyer-facing text or AI.** They are the product's
  trust boundary.
- **No invented business facts, ever.** `[NEEDS APPROVAL]` is a feature, not a failure.
