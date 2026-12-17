# 10 — CRM and the Rexyl Desk (Admin)

**Status:** Design baseline v1.0 (post-MVP scope extension CR-09)
**Scope:** the internal CRM that turns a submitted brief into a managed, measurable buyer relationship.
**Depends on:** docs 03 (communication standard), 04 (architecture), 05 (API), 11 (schema/ERD).

---

## 0. Position against the BRD

The BRD excludes CRM from the MVP: *"CRM system integration, automated quotation, order management,
buyer login portal, factory portal, payment"* are out of scope. That exclusion is about **buying and
integrating a third-party CRM**, and it is correct.

What the admin actually needs is narrower and more specific than HubSpot: a place where a coordinator
can see every live brief, who owns it, what happened last, what happens next, and whether the promise
was kept. That is the **admin desk with an embedded CRM module** — not a CRM product bolted on the side.

| Option | Verdict |
|---|---|
| Buy HubSpot/Pipedrive/Zoho in the MVP | Rejected: new DPA, duplicate records, sync drift, per-seat cost, and the BRD excludes it |
| Build a separate CRM service | Rejected: one team, one database, one state machine; a second service adds failure modes |
| **Embed a CRM module in the existing admin desk** | **Chosen**: the brief is already the deal; accounts, contacts, activities, tasks and pipeline are additions to one modular monolith |
| Spreadsheet export | Kept as an export option, never as the system of record |

**Change control:** recorded as **CR-09** in `docs/09` §8. It extends the internal admin surface; it does
not change the public MVP, the buyer experience, or the BRD's customer-facing scope. It ships behind the
`crm_enabled` feature flag in Phase 3B so the desk can launch on the brief queue alone.

**Third-party sync remains optional.** `integrations` + `external_refs` exist so a future HubSpot/Pipedrive
connection is an adapter, not a rewrite. No two-way sync in v1 (see §13).

---

## 1. What "manageable" means here

A CRM fails for predictable reasons. This design refuses each one:

| Failure mode | Design response |
|---|---|
| Data entry becomes the job | The brief already fills 80% of the record. Activities are one line + a type. Tasks are created from templates. Nothing is required that the desk does not need. |
| Duplicate accounts and contacts | Unique domain per company, unique email per company, `v_contact_duplicates` review, explicit merge workflow. |
| A pipeline that lies | `commercial_stage` is derived from the brief state machine. Nobody drags a deal to "Won" without completing the work. |
| Nobody owns anything | Every brief has one owner once it leaves triage; reassignment is recorded; unowned/next-action-less briefs surface in *Today*. |
| Activity theatre | Metrics measure outcomes (qualified briefs, SLA met, stage conversion), not call counts. |
| The CRM is a second inbox | The email thread lives on the brief. The CRM does not send from a separate mailbox. |
| Reports nobody trusts | Every metric has one definition, computed from `stage_events`, and is documented in §11. |

---

## 2. Object model (and how it maps to the existing domain)

| CRM concept | Table | Relationship |
|---|---|---|
| Account | `companies` | 1:N contacts, 1:N briefs |
| Person | `contacts` | belongs to a company; initiates briefs |
| Deal / opportunity | **`briefs`** | the existing aggregate — not a copy |
| Pipeline stage | `briefs.commercial_stage` (derived) | projection of the 16-stage state machine |
| Activity | `activities` | call, email, meeting, note, sample, WhatsApp, LinkedIn |
| Task | `tasks` | due date, assignee, status |
| Campaign | `campaigns` | source and attribution |
| Tag | `tags` + junctions | segmentation |
| Owner | `staff_users` | one accountable person per brief |
| View | `saved_views` | persisted filters per user |

**Vocabulary guard:** the desk says *brief*, not "deal", in the UI. The commercial pipeline is a lens on
briefs, not a second object. This keeps a single mental model for staff and a single aggregate in code.

---

## 3. Pipeline: one state machine, one projection

```text
DRAFT/SUBMITTED/TRIAGE ──▶ NEW
NEEDS_INFO/UNDER_REVIEW ─▶ QUALIFYING
QUALIFIED ───────────────▶ QUALIFIED
SAMPLING ────────────────▶ SAMPLING
COSTING ─────────────────▶ COSTING
COMMITTED ───────────────▶ COMMITTED
IN_PRODUCTION ───────────▶ PRODUCTION
COMPLETED ───────────────▶ WON
DECLINED/WITHDRAWN/SPAM ─▶ LOST
ABANDONED ───────────────▶ DORMANT
ARCHIVED ────────────────▶ ARCHIVED
```

Rules:

1. The mapping lives in `brief_stage_map` and is seeded; a postgres trigger sets `commercial_stage` and
   `stage_entered_at`. The application cannot write either field.
2. The kanban board is a **view** of `briefs`, grouped by `commercial_stage`. It is not a separate
   editable object. Dragging a card is disabled; the card opens the brief and offers the legal
   transitions only.
3. `probability` is per stage, used only for weighted forecast. It is not a promise.
4. `estimated_value` is internal forecast. It is excluded from every buyer-facing surface and from every
   outbound message. The field carries a `COMMENT` in the database and is omitted from API responses to
   buyer principals.
5. Won/lost require the underlying stage to be terminal. A deal cannot be "Won" while the brief is
   `UNDER_REVIEW`.

---

## 4. Desk information architecture

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ Rexyl Desk          [Search brief, company, contact]      [＋ New]  [Bell]│
├──────────────┬───────────────────────────────────────────────────────────┤
│ TODAY        │  Today · Thursday 18 Dec                                 │
│ Queue        │  ┌───────────────────────┬─────────────────────────────┐  │
│ Briefs       │  │ Overdue / due today   │ 3 tasks · 2 briefs at risk  │  │
│ Accounts     │  ├───────────────────────┼─────────────────────────────┤  │
│ Contacts     │  │ SLA at risk           │ RX-2026-000184 · 2h left    │  │
│ Activities   │  │ No next action        │ RX-2026-000179 · qualified  │  │
│ Campaigns    │  │ New today             │ 4 briefs                    │  │
│ Reports      │  └───────────────────────┴─────────────────────────────┘  │
│ Knowledge    │                                                           │
│ Settings     │  Pipeline (weighted)                                      │
└──────────────┴───────────────────────────────────────────────────────────┘
```

| Screen | Purpose | Primary action |
|---|---|---|
| **Today** | Personal work list: overdue tasks, SLA risk, unowned briefs, no next action | Open the top item |
| **Queue** | All open briefs, filterable, SLA-sorted | Triage / assign |
| **Briefs** | Pipeline board + list | Open brief |
| **Accounts** | Company list with health and pipeline | Open account |
| **Contacts** | People list, duplicate review | Open contact |
| **Activities** | Team interaction feed | Log activity |
| **Campaigns** | Source performance | Create campaign |
| **Reports** | Funnel, SLA, conversion, source ROI | Export |
| **Knowledge** | Assistant sources, approval queue, unanswered questions | Approve source |
| **Settings** | Users, roles, pipeline config, templates, SLAs | Edit |

### 4.1 Today (landing page)

Four blocks, all actionable, none decorative:

1. **My tasks due** — overdue first, then today; one-click complete or reschedule.
2. **SLA at risk / breached** — from `v_brief_sla`, owner-first.
3. **No next action** — active briefs without `next_action_at` (`v_today_work`).
4. **New since last visit** — submitted briefs and buyer replies.

### 4.2 Queue

Columns: reference · company · country · category · quantity band · completeness · owner · stage ·
SLA remaining · last activity. Default filter: open stages, sorted by `sla_due_at` ascending, then
priority. Saved views ship for "Unassigned", "My briefs", "Needs info", "At risk", "Qualified this week".

### 4.3 Brief record (the most important screen)

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ RX-2026-000184   Nordic Buyer AB · SE        [QUALIFIED]   SLA — met     │
│ Owner: Rakib H.   Value: 42,000 USD (internal)   Next: sample plan 22 Dec │
├──────────────────────────────────────────────────────────────────────────┤
│ Requirement │ Files │ Thread │ Timeline │ Activity │ Tasks │ Notes        │
├──────────────────────────────────────────────────────────────────────────┤
│ Knits · 5,000–10,000 pcs · USA · tech pack ready · imported fabric       │
│ Completeness 92 · Version 4 (view diff)                                  │
│ [Request info] [Qualify] [Decline] [Reassign] [Log activity] [Add task]   │
└──────────────────────────────────────────────────────────────────────────┘
```

Behavioral rules:

- The stage stepper shows **only legal next transitions**, with the guard that would block each one
  explained inline (e.g. "Completeness 55/80").
- Editing a requirement creates a **new version** with a required reason; the diff is viewable.
- Internal notes are activities with `visibility = PRIVATE`; they can never be sent.
- The thread shows every outbound message with delivery status and template version.
- "Decline" requires a reason code from `decline_reasons`, not free text.
- Reassignment requires a reason and writes `ownership_events`.

### 4.4 Account 360

Header: name, country, domain, owner, open pipeline value, last activity.
Tabs: Contacts · Briefs · Activity · Files · Notes · Tags.
Health signals: no contact in 60 days; open brief with no next action; two or more declined briefs;
duplicate candidate.

### 4.5 Contact record

Name, role, email (verified badge), phone, company, language/timezone, consent state, briefs, activity
timeline. Merge action visible only to `LEAD`/`MD`, with a field-by-field survivor preview.

---

## 5. Core workflows

### 5.1 Lead capture → account → brief

```text
buyer submits brief
  → intake resolves company by domain, else creates a provisional company
  → intake resolves contact by (company, email), else creates contact
  → brief linked to company, contact, campaign
  → triage: spam score, completeness, duplicates
  → assignment rule (§6)
  → owner acknowledges within SLA  → first_response_at set
```

Provisional companies are marked `attributes.provisional = true` and appear in a "Needs enrichment"
saved view until a human confirms the legal name and country.

### 5.2 Qualification

```text
owner opens brief → checks capability, market, quantity band, timeline
  → request info (numbered questions, SLA pauses, buyer notified)
  → or qualify (PROCEED) → commercial_stage QUALIFIED → buyer T3 → task: sampling plan
  → or decline (reason code) → LOST → buyer T4 → task: archive date
```

### 5.3 Follow-up cadence (no deal rots)

| Trigger | Action created |
|---|---|
| Brief qualified | Task: sampling plan, due +3 business days |
| Sample sent | Task: buyer feedback, due +7 days |
| No activity 7 days on an active brief | Task: follow up, assignee = owner |
| No next action on an active brief | Appears in Today as an item |
| Buyer reply received | Notification + task to respond, due same business day |

Cadence is configuration (`message_templates` + task templates), not hard-coded. It is a reminder
system, never an auto-sender.

### 5.4 Won / lost

- `WON` only from `COMPLETED`. Sets `closed_at`, stops SLA timers, creates a "request a testimonial"
  task (only if the buyer consented to marketing).
- `LOST` requires a `decline_reason`; the reason is reported, never hidden.
- Reactivation: a `DORMANT` brief can be reopened by a staff transition to `UNDER_REVIEW` with a reason,
  creating a new stage event. History is preserved.

### 5.5 Merge

Available for companies and contacts. Steps: pick survivor → field-by-field choice → preview affected
briefs/activities/tasks → confirm → transaction repoints FKs, sets `merged_into_id`, writes
`entity_merges` and `audit_log`. Merged rows are excluded from all views but remain for referential
integrity. No merge is automatic.

### 5.6 Erasure

`erasure_requests` workflow (doc 11 §13). The CRM shows the request, the affected records, and the
anonymisation preview. Completion writes an audit entry. Brief aggregates survive without identifiers.

---

## 6. Assignment and load

```text
if campaign.owner_id is set            → assign to campaign owner
else if company.owner_id is set        → assign to account owner
else if category has a designated lead → assign to category lead
else                                   → round-robin among active COORDINATOR/LEAD
                                          weighted by open briefs, cap 25 open per owner
```

- Assignment writes `ownership_events` with reason `AUTO_ASSIGN` or `MANUAL`.
- Reassignment is always allowed with a reason; the SLA clock does not reset.
- Out-of-office: a staff user can set a delegate; new assignments and SLA escalations go to the delegate.
- Capacity is visible on the lead's dashboard: open briefs per owner, SLA risk per owner.

---

## 7. Permissions

Roles are a closed enum; permissions are resolved in code and tested against this matrix.

| Capability | MD | LEAD | COORDINATOR | FINANCE | VIEWER |
|---|---|---|---|---|---|
| View briefs, companies, contacts | ✅ | ✅ | ✅ | ✅ | ✅ |
| View estimated value | ✅ | ✅ | ✅ | ✅ | ❌ |
| Create/edit companies, contacts | ✅ | ✅ | ✅ | ❌ | ❌ |
| Edit brief requirements (new version) | ✅ | ✅ | ✅ | ❌ | ❌ |
| Transition stage | ✅ | ✅ | ✅ (own or unassigned) | ❌ | ❌ |
| Assign / reassign owner | ✅ | ✅ | self only | ❌ | ❌ |
| Decline a brief | ✅ | ✅ | ✅ (reason required) | ❌ | ❌ |
| Merge records | ✅ | ✅ | ❌ | ❌ | ❌ |
| Log activities / tasks | ✅ | ✅ | ✅ | ❌ | ❌ |
| Approve outbound reply | ✅ | ✅ | own brief only | ❌ | ❌ |
| Approve knowledge source | ✅ | ✅ | ❌ | ❌ | ❌ |
| Manage templates / SLAs | ✅ | ✅ | ❌ | ❌ | ❌ |
| Run export | ✅ | ✅ | ❌ | ✅ | ❌ |
| Read audit log | ✅ | ✅ | ❌ | ❌ | ❌ |
| Read DPP product/batch public projection | ✅ | ✅ | ✅ | ✅ | ✅ |
| Create/edit DPP records | ✅ | ✅ | ✅ | ❌ | ❌ |
| Verify, publish, revoke, or read restricted DPP data | ✅ | ✅ | ❌ | ❌ | ❌ |
| Manage users / roles | ✅ | ❌ | ❌ | ❌ | ❌ |

Enforcement is server-side on every endpoint (`requireRole`, `requirePermission`). The UI hides actions
it cannot perform, but hiding is not the control.

DPP permissions are enforced independently as `dpp.read`, `dpp.write`, `dpp.verify`, `dpp.publish`,
and `dpp.restricted.read`. Restricted supplier-tier and evidence access is limited to MD/LEAD; no
separate auditor identity is provisioned in this phase.

---

## 8. Channels and logging

| Channel | Captured as | Direction | Notes |
|---|---|---|---|
| Portal message | `messages.channel = PORTAL` | INBOUND/OUTBOUND | Thread on the brief |
| Email (template) | `messages.channel = EMAIL` | OUTBOUND | Provider id + delivery events |
| Email (reply to thread) | `messages.channel = EMAIL` | INBOUND | Parsed only if inbound parsing is enabled; otherwise logged manually |
| Phone call | `activities.type = CALL` | INBOUND/OUTBOUND | Duration optional; summary required |
| WhatsApp | `activities.type = WHATSAPP` | INBOUND/OUTBOUND | Logged manually; no API integration in v1 |
| LinkedIn | `activities.type = LINKEDIN` + `campaigns.channel` | OUTBOUND | Campaign attribution |
| Meeting | `activities.type = MEETING` | INTERNAL | Attendees in `metadata` |
| Sample dispatch | `activities.type = SAMPLE` | OUTBOUND | Tracking in `metadata` |
| Assistant | `assistant_sessions` + optional handoff | INBOUND | Never writes to a brief without buyer action |

**One rule:** no channel writes `briefs.stage` directly. A channel creates a message or an activity; a
staff action (or the buyer's own submit/withdraw) performs the transition through the intake module.

---

## 9. Notifications

- In-app `notifications` with `dedupe_key`; email for the same event where the preference allows.
- Types: new brief, assignment, buyer reply, SLA at risk/breached, task due, mention.
- Quiet hours: 20:00–08:00 Dhaka for non-urgent email; SLA breach always sends.
- Daily digest at 09:00 Dhaka: new briefs, SLA risk, tasks due, unowned briefs.
- Every notification deep-links to the exact record, not to a generic inbox.

---

## 10. Reports (definitions, not adjectives)

| Report | Definition | Source |
|---|---|---|
| Qualified briefs / month | Briefs entering `QUALIFIED`, by month entered | `stage_events` |
| Pipeline value | Sum of `estimated_value` for open commercial stages | `briefs` |
| Weighted forecast | `estimated_value × probability` | `v_pipeline_summary` |
| Stage conversion | Briefs entering stage N+1 ÷ entering stage N (same cohort) | `stage_events` |
| Time in stage | Median hours between `stage_events` | `stage_events` |
| SLA met | Responses within `sla_due_at` ÷ responses required | `v_brief_sla`, `stage_events` |
| Source ROI | Qualified briefs ÷ campaign spend, by channel | `briefs`, `campaigns` |
| Lost reasons | Count by `decline_reasons.category` | `briefs` |
| Owner load | Open briefs per owner, SLA risk per owner | `briefs`, `v_brief_sla` |
| Data quality | Duplicate candidates, provisional companies, missing owners | `v_contact_duplicates` |

No report is "engagement". Activity volume is available as a diagnostic, clearly labelled as such.

---

## 11. Data quality rules

1. **Company:** name ≥ 2 chars, ISO country, domain normalised to host, no duplicate live domain.
2. **Contact:** email shape validated, one primary per company, one record per (company, email).
3. **Brief:** parties required after DRAFT, decline reason required on DECLINED, value non-negative.
4. **Activity:** at least one subject; body ≤ 20k; PRIVATE never leaves the desk.
5. **Task:** DONE ⇒ `completed_at`; open ⇒ null; overdue tasks surface daily.
6. **Merge:** explicit, field-by-field, audited, irreversible in the UI (reversible only by a DBA).
7. **Provisional records:** flagged and reviewed weekly; no outreach from a provisional account.
8. **Enrichment is manual.** No scraping, no purchased lists, no inferred personal data.

---

## 12. Performance and scale targets

| Operation | Target |
|---|---|
| Desk queue first page | p95 < 250 ms (100k briefs) |
| Brief detail (all tabs, lazy) | p95 < 400 ms |
| Global search (reference/company/contact) | p95 < 300 ms |
| Board render (50 cards) | < 1.5 s on a mid-range laptop |
| Report query (90 days) | p95 < 1.5 s from snapshots |
| Mobile desk at 390 px | Full triage, assign, reply, task complete |

The desk is desktop-first but must remain usable on a phone for SLA triage. No drag-only interaction,
no hover-only action, keyboard reachable throughout.

---

## 13. Integrations and the sync boundary

**v1: none required.** Email provider, storage, assistant provider and analytics are infrastructure,
not CRM sync.

**When a third-party CRM is approved later:**

- Outbound only at first: `brief.qualified` → adapter → `external_refs` records the external id.
- Inbound later: webhook → map external stage → translate to a **brief transition**, never a direct
  `commercial_stage` write.
- Conflict rule: the desk wins on stage and ownership; the external tool wins on nothing that affects
  the buyer.
- Loop protection: `external_refs` unique per `(integration, entity)` and `(integration, external_id)`.
- Kill switch: disable the integration; the desk continues.

**Explicitly not built:** marketing automation, lead scoring by ML, sequence sending, dialer, quote
generation, e-signature, commission tracking. Each is a product decision, not an omission.

---

## 14. Acceptance criteria (CRM)

| ID | Test | Evidence |
|---|---|---|
| CRM-01 | Submit a brief; company and contact are resolved or created once | DB row + duplicate check |
| CRM-02 | Assign, reassign, and view ownership history | `ownership_events` rows |
| CRM-03 | Kanban card cannot be dragged to change stage; only legal transitions offered | Screen recording |
| CRM-04 | Direct API write to `commercial_stage` is ignored/overwritten | API test + DB value |
| CRM-05 | Advance to QUALIFIED requires completeness ≥ 80, owner, decision | Guard errors shown |
| CRM-06 | Decline requires a reason code; report groups by category | Report output |
| CRM-07 | Log a call, create a task, complete it; Today updates | Screen recording |
| CRM-08 | Merge two contacts; briefs and activities repoint; merged row hidden | DB diff + audit |
| CRM-09 | Duplicate email across accounts appears in the review view | Query output |
| CRM-10 | Role matrix enforced server-side (403 for each forbidden action) | API test matrix |
| CRM-11 | Erasure anonymises a contact; the brief aggregate remains | Before/after dump |
| CRM-12 | Queue and detail meet the latency targets at 100k briefs | Load test report |
| CRM-13 | Keyboard-only triage of a brief | Keyboard test |
| CRM-14 | Export respects role and excludes internal-only notes | Export file inspection |

---

## 15. Delivery

| Phase | Scope | Exit |
|---|---|---|
| **3 (base desk)** | Auth/MFA, queue, brief detail, transitions, request-info, audit | Coordinator runs a brief end to end |
| **3B (CRM, `crm_enabled`)** | Accounts, contacts, activities, tasks, campaigns, board, saved views, merge, reports | CRM-01…09 pass |
| **4 (reliability)** | Today view, digests, SLA alerts, snapshots, load test | CRM-12 passes; alerts fire |
| **7 (optional)** | Third-party sync adapter, sequences, advanced segmentation | Feature-flagged, reversible |

Estimated effort: 3B is 2–3 weeks on top of the base desk for one full-stack engineer, given the schema
and copy are already specified. The expensive part is data quality discipline, not code.

---

## 16. What this CRM deliberately does not do

- It does not quote, price, or promise lead times. Those remain human decisions (doc 03).
- It does not become the buyer's interface. Buyers see the status page, not the desk.
- It does not auto-send follow-ups. It creates tasks; a person sends.
- It does not score leads with a model. Qualification is a documented, reviewable rule set.
- It does not store files in the database. Attachments are private object storage + metadata.
- It does not duplicate the brief. The brief is the deal.

---

## 17. Open decisions (CRM-specific)

| # | Decision | Default |
|---|---|---|
| C1 | Is CRM in the launch scope or Phase 3B behind a flag? | Phase 3B, flag on after base desk passes |
| C2 | Should `estimated_value` be visible to COORDINATORs? | Yes, labelled internal forecast |
| C3 | Inbound email parsing in v1? | No; log manually, revisit after 60 days |
| C4 | Auto-assignment or manual triage at launch? | Manual for the first 30 days, then round-robin |
| C5 | Pipeline probability values | Seeded defaults; tune after 90 days of data |
| C6 | Retention of merged records | Permanent (referential integrity) |
| C7 | WhatsApp integration | Out of scope; manual logging only |
| C8 | Export format | CSV + XLSX; no raw SQL access |
