# 08 — Roadmap, Decisions and Open Questions

---

## 1. Delivery phases

Effort assumes one full-stack engineer plus part-time design/content, with business review in parallel.
Calendar time is indicative, not a commitment.

| Phase | Scope | Exit criteria | Indicative effort |
|---|---|---|---|
| **0. Decisions** | Approve communication standard, response commitments, refusal rules, content owners, privacy text, AI provider/DPA, category list, form fields | MD signs off doc 03 + doc 09 §8 change requests; blocking OQs closed | 3–5 days |
| **1. Marketing site** | Routes, design tokens, approved copy, homepage order, standard page, capability finder, 404, SEO basics | DOM order standard → finder → assistant; Lighthouse ≥ 90 mobile; no unapproved facts | 2–3 weeks |
| **2. Intake** | Brief wizard, draft/autosave, submit, attachments, consent, acknowledgment email, status page | Brief survives refresh and double submit; ack email delivered; no false success | 3–4 weeks |
| **2B. Grounded assistant (BRD FR-05 / prompt P9A)** | Knowledge sources + approval, retrieval, prompt, guardrails, fallback, handoff, evaluation, kill switch | Golden set ≥ 90%; zero prohibited claims; 100% out-of-scope fallback; site works with assistant off | 2–3 weeks |
| **3. Desk** | Auth/MFA, queue, detail, transitions, request-info, qualify/decline, audit, knowledge admin | Coordinator can run a brief end-to-end; knowledge approval is audited | 3 weeks |
| **3B. CRM module (CR-09 / prompt P8B)** | Accounts, contacts, activities, tasks, campaigns, tags, derived pipeline board, saved views, merge, reports, `crm_enabled` flag | CRM-01…14 pass; pipeline cannot be hand-edited; role matrix enforced server-side | 2–3 weeks |
| **4. Reliability** | Outbox worker, SLA timers, digest, dashboards, alerts, backups, assistant cost alarms | Forced email/provider failure degrades gracefully; SLA breach alerts fire | 1–2 weeks |
| **5. Hardening** | Security review, privacy, a11y, mobile, performance, QA, assistant red-team | ASVS L2 checklist, axe clean, QA matrix with evidence | 2 weeks |
| **6. Launch** | Production config, DNS/HTTPS, migrations, monitoring, runbook, rollback rehearsal | Staging smoke test + go/no-go signed | 1 week |
| **7. Optional** | Smart fill, Arabic/German/French, CRM deep sync, partner capability matrix | Feature-flagged, evaluated, reversible | Later |

**Critical path:** Phase 0 → Phase 1 → Phase 2 → Phase 3 → **3B** → Launch. Do not start Phase 2 before
the brief schema, field decisions and refusal rules are approved. The assistant can run in parallel with
the desk only if there is spare capacity; the inquiry pipeline must not wait for AI. Phase 3B is
additive and flag-gated: if it slips, the desk still launches and the CRM tables stay empty.

**AI gate (BRD FR-05):** if the provider, DPA and budget are not approved by the start of Phase 2B, ship
approved knowledge search (retrieval only, labelled as search) and schedule generative answers for the
next release. Never ship the scripted prototype bot as "AI".

---

## 2. Staffing and responsibilities

| Role | Responsibility |
|---|---|
| Product owner (MD or delegate) | Approves standard, SLAs, claims, decline reasons |
| Sourcing lead | Owns qualification rules and template content |
| Coordinator | Day-to-day desk operation, SLA discipline |
| Engineer | Architecture, build, tests, deployment |
| Designer / content | Tokens, layouts, copy with approval metadata |
| Reviewer | Security and privacy sign-off before launch |

---

## 3. Architecture decision records (summary)

| ADR | Decision | Alternatives rejected | Reason |
|---|---|---|---|
| ADR-01 | Modular monolith + outbox worker | Microservices; serverless functions per action | One team, low volume, fewer failure modes; outbox gives reliability without a broker |
| ADR-02 | No buyer accounts; signed draft tokens | Mandatory login; magic-link accounts | Account creation blocks first contact; tokens are sufficient for one brief |
| ADR-03 | Grounded assistant only; never the front door | Chatbot front door; scripted assistant; no AI at all | BRD FR-05 requires AI; client requires process-first. One scoped, cited, guardrailed section satisfies both. |
| ADR-11 | Knowledge base with approval workflow + pgvector retrieval | Fine-tune on company data; prompt-only stuffing; no retrieval | Approval matches BRD "approved information"; retrieval is auditable and cheap to update |
| ADR-12 | "Real AI or no AI" launch gate | Ship scripted bot labelled AI; delay launch for AI | Brand protection; the BRD risk register already flags incorrect AI information |
| ADR-13 | Categories are configuration, not code | Hard-code four/five categories | Resolves the BRD (four) vs prototype (five) conflict without a release |
| ADR-14 | In-house CRM module on the existing schema | Buy HubSpot/Pipedrive/Zoho; separate CRM service; spreadsheet | BRD excludes third-party CRM; a second system would duplicate the brief and drift. One schema, one state machine, one team. |
| ADR-15 | Commercial pipeline is a derived projection | A second editable deal-stage field; drag-to-stage board | Two mutable states always diverge. `briefs.commercial_stage` is trigger-derived from `stage`, so the board cannot lie. |
| ADR-16 | Soft delete, explicit merge, no cascade on business records | Hard delete; auto-dedupe; cascading deletes | Preserves audit and referential integrity; merges are reviewable and reversible by a DBA. |
| ADR-17 | **TypeScript-first stack with explicit extension seams** (Next.js + Node worker + PostgreSQL/pgvector; Rust/.NET/FastAPI documented as optional seams) | .NET core; FastAPI core; Rust core; polyglot from day one | Lowest total cost for a small team and CRUD/workflow/AI workload; OpenAPI + SQL migrations keep the door open without the day-one cost of a second runtime. See `12-technology-stack.md`. |
| ADR-04 | PostgreSQL with JSONB brief payload + immutable versions | Document store; EAV tables | Relational integrity for process, flexible payload for requirements, auditable history |
| ADR-05 | Real routes with SSR/SSG | Hash routing in a single file | SEO, deep links, per-page metadata, testability |
| ADR-06 | Private object storage with presigned uploads + scan | Store files in DB; public bucket | Security and size; DB is not a file store |
| ADR-07 | Deterministic capability rules first | ML recommendation at launch | Explainable, testable, no cold-start problem |
| ADR-08 | Email via provider API + webhooks | SMTP from app | Deliverability, retries, delivery evidence |
| ADR-09 | Content with approval metadata, CI-gated | Free-text placeholders with disclaimers | Prevents unverified claims reaching production |
| ADR-10 | SLAs in Dhaka business time | Buyer-local time | Matches the operating team; buyer sees both |

---

## 4. Open questions (business input required)

These block or shape the build. Each needs a named owner and a date. The full BRD mapping, with
recommended defaults, is in `09-brd-alignment-and-traceability.md` §12.

| # | Question | Why it matters | Default if unanswered |
|---|---|---|---|
| Q1 | Can Rexyl commit to **1 business day** acknowledgment and **2 business days** qualification? | The standard is the product; a missed SLA is worse than no promise | Promise acknowledgment only; qualify "as soon as possible" |
| Q2 | Who is the named owner at launch, and who is the backup? | Every brief needs one accountable person | Coordinator + sourcing lead as backup |
| Q3 | Which decline reason categories are acceptable to publish internally? | Templates and reporting | Capability, quantity, market, timing, compliance |
| Q4 | Third-party CRM, or the in-house CRM module? | BRD excludes vendor CRM; the desk needs accounts, activities and a pipeline | In-house module in Phase 3B (`crm_enabled`); no vendor in the MVP |
| Q5 | Is any buyer data required to stay in a specific region? | Hosting and DPA choices | EU/US managed services with DPA |
| Q6 | Which factual claims are approved (founding year, experience, export status, markets)? | Unverified facts are currently on the prototype | Omit until approved |
| Q7 | Is the MD quote and portrait approved, with a date? | Section is gated on approval | Omit the section |
| Q8 | Is a company video available and approved? | Currently a placeholder | Omit; no placeholder block |
| Q9 | Who reviews and signs the privacy notice and consent text? | Legal prerequisite for collecting files | External counsel or MD |
| Q10 | Retention period for briefs, transcripts and files? | Privacy notice and deletion job | 24 months for briefs; 90 days for assistant transcripts |
| Q11 | Should buyers be able to reply by email as well as the portal? | Inbound email parsing adds scope | Portal + "reply to this email" routed to the thread |
| Q12 | What is the launch domain, and who controls DNS? | Canonical, sitemap, HTTPS | `[NEEDS APPROVAL]` |
| Q13 | Which AI provider, DPA, region and monthly budget? (BRD OQ-08) | Blocks real AI; determines cost and privacy | Approved provider with DPA; knowledge search fallback |
| Q14 | Tech-pack upload in or out? (BRD OQ-06) | Affects storage, scanning, privacy | In, 15 MB, scanned, private |
| Q15 | Launch with four categories or five? (BRD FR-03 vs prototype) | Content and navigation consistency | Four (Knits, Woven, Denim, Sweaters); Workwear pending |
| Q16 | Who owns GA4/Search Console? (BRD OQ-10) | Analytics access and consent | Rexyl-owned property; NineCube delegated admin |
| Q17 | Does the AI need Arabic/localisation at launch? | Middle East secondary market | English only; i18n-ready |

**BRD OQ mapping:** OQ-01→Q6, OQ-02→content approval (Phase 3), OQ-03/OQ-04→Q6, OQ-05→Q2,
OQ-06→Q14, OQ-07→Q12, OQ-08→Q13, OQ-09→Q2, OQ-10→Q16, OQ-11→Q15, OQ-12→Q9.

---

## 5. Hosting options

### Option A — Managed (recommended for launch)
Next.js on Vercel · Postgres (Neon/Supabase) · Redis (Upstash) · R2/S3 · Resend/SES · Sentry.
**Pros:** fastest to production, managed backups, preview deployments.
**Cons:** per-seat/vendor cost, data region must be chosen deliberately.

### Option B — Single VPS with Docker Compose
Caddy (TLS) · Next.js app + worker · Postgres · Redis · MinIO.
**Pros:** low fixed cost, full control, easy data residency.
**Cons:** you own backups, patching, monitoring and uptime.

Decision rule: choose A unless Q5 (data residency) or cost constraints force B. Either way the codebase
is identical; only the deployment adapter changes.

---

## 6. Launch checklist

**Content**
- [ ] Every factual claim has approval metadata and a source.
- [ ] Communication standard and SLAs approved by the MD.
- [ ] Privacy notice, terms and consent text versioned and linked.
- [ ] No placeholder video, photo slot, "prototype" label or editable content.
- [ ] Transactional emails T1–T4 reviewed by the sourcing lead.

**Product**
- [ ] Homepage order matches doc 06; communication standard precedes capability finder and assistant.
- [ ] No AI in the hero, no floating chat, no competing primary CTA.
- [ ] Assistant answers approved questions with citations, refuses commercial terms and hands off.
- [ ] Brief is resumable, keyboard-complete and survives double submit.
- [ ] Admin desk can triage → request info → qualify/decline with audit.
- [ ] Status page works with a signed token and leaks nothing internal.
- [ ] Privacy notice, consent, cookie handling and retention are live.
- [ ] 404 and all internal links verified.

**Engineering**
- [ ] Migrations applied as a release step; rollback rehearsed.
- [ ] Backups and PITR verified by an actual restore.
- [ ] Alerts routed to a monitored channel; on-call named.
- [ ] Rate limits, Turnstile and upload scanning verified in staging.
- [ ] Assistant golden set and prompt-injection suite passed; kill switch tested.
- [ ] Assistant provider DPA, retention setting and budget cap recorded.
- [ ] Security checklist (ASVS L2) signed off.
- [ ] Lighthouse and axe targets met on the four main routes.
- [ ] GA4 consent mode and all BRD events verified in DebugView.
- [ ] FR traceability matrix (doc 09 §6) complete with evidence links.
- [ ] CRM flag enabled only after CRM-01…14 pass; `commercial_stage` is trigger-derived; exports are
      role-scoped and exclude internal-only notes.

**Operations**
- [ ] Owner/backup assigned; daily digest scheduled at 09:00 Dhaka.
- [ ] SLA breach runbook tested with a simulated breach.
- [ ] Data-deletion request procedure documented and tested.
- [ ] Rollback and incident contacts published.

---

## 7. Success metrics (first 90 days)

**North star:** qualified sourcing briefs per month (complete brief + PROCEED decision). The BRD's
"AI assistant engagement" is a diagnostic, not a success metric.

| Layer | Metric | Target | Source |
|---|---|---|---|
| Outcome | Qualified briefs per month | Baseline + growth (set after 60 days) | Stage events |
| Funnel | Homepage → brief started | ≥ 8% | Analytics |
| Funnel | Brief started → submitted | ≥ 45% | Analytics |
| Funnel | Median time to complete | ≤ 6 min | Server timestamps |
| Quality | Acknowledgment within SLA | ≥ 95% | Stage events |
| Quality | Qualification within SLA | ≥ 90% | Stage events |
| Quality | Missing-info rounds per brief | ≤ 1.5 average | Stage events |
| Reliability | Submit failure rate | < 2% | API metrics |
| Commercial | Qualified → sampling | ≥ 30% | Stage events |
| Assistant | Assistant → brief handoff | ≥ 12% of sessions | Analytics |
| Assistant | Fallback rate | ≤ 25% | Assistant metrics |
| Assistant | Prohibited-claim incidents | 0 | Guardrail logs |
| Assistant | Cost per session | Within approved cap | Provider billing |
| Technical | Mobile Lighthouse performance | ≥ 90 | CI |
| Technical | Axe critical/serious | 0 | CI |
| Technical | Uptime (internal target) | ≥ 99.9% | Monitoring |
| CRM | Next-action coverage (active briefs with a next action) | ≥ 90% | `v_today_work` |
| CRM | Active accounts without an owner | 0 after 30 days | `companies` |
| CRM | Open-brief load per coordinator | ≤ 25 | `briefs` |
| CRM | Duplicate candidates reviewed | weekly, zero unactioned > 14 days | `v_contact_duplicates` |

GA4 mapping and the full event taxonomy are in doc 09 §10 and doc 06 §3.6.
