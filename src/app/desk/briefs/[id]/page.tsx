import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { getRepo } from "@/lib/repo-index";
import { can } from "@/domain/permissions";
import { nextStages, STAGE_LABELS } from "@/domain/stages";
import {
  BUYER_TYPES,
  BUYER_TYPE_LABELS,
  CATEGORIES,
  CATEGORY_LABELS,
  DECLINE_REASON_CODES,
  FABRIC_LABELS,
  FABRIC_SOURCING,
  QUANTITY_BANDS,
  QUANTITY_LABELS,
  TIMELINES,
  TIMELINE_LABELS,
  missingItems,
} from "@/domain/brief";
import { Badge, Callout, Progress, PriorityBadge, SlaBadge, StageBadge } from "@/components/ui";
import { buyerTypeLabel, formatDate, formatDateTime, formatMoney, relativeTime, categoryLabel, quantityLabel, timelineLabel, fabricLabel } from "@/lib/format";
import { hoursRemaining, slaState } from "@/lib/sla";
import { noticeFrom } from "@/lib/notices";
import {
  assignBriefAction,
  createTaskAction,
  logActivityAction,
  sendReplyAction,
  transitionBriefAction,
  updateBriefRequirementsAction,
  updateTaskAction,
} from "@/app/desk/actions";

export const metadata: Metadata = { title: "Brief — Rexyl Desk", robots: { index: false } };

function dateTimeLocal(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toISOString().slice(0, 16);
}

const DECLINE_LABELS: Record<string, string> = {
  CAPABILITY_MISMATCH: "Capability mismatch",
  QUANTITY_TOO_LOW: "Quantity too low",
  QUANTITY_TOO_HIGH: "Quantity too high",
  MARKET_NOT_SERVED: "Market not served",
  TIMELINE_INFEASIBLE: "Timeline infeasible",
  COMPLIANCE_GAP: "Compliance gap",
  COMMERCIAL_DISAGREEMENT: "Commercial disagreement",
  BUYER_UNRESPONSIVE: "Buyer unresponsive",
  BUYER_WITHDREW: "Buyer withdrew",
  SPAM: "Spam",
  OTHER: "Other",
};

export default async function BriefDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const staff = await requireStaff();
  const { id } = await params;
  const query = await searchParams;
  const notice = noticeFrom(query);
  const repo = await getRepo();

  const brief = await repo.getBrief(id);
  if (!brief) notFound();

  const [events, messages, activities, tasks, people, company, versions] = await Promise.all([
    repo.listStageEvents(id),
    repo.listMessages(id),
    repo.listActivities({ briefId: id, limit: 30 }),
    repo.listTasks({ briefId: id, limit: 30 }),
    repo.listStaff(),
    brief.companyId ? repo.getCompany(brief.companyId) : Promise.resolve(null),
    repo.listBriefVersions(id),
  ]);

  const mayReply = can(staff.role, "brief.write") && (staff.role === "MD" || staff.role === "LEAD" || brief.ownerId === staff.id || !brief.ownerId);
  const mayMove = can(staff.role, "brief.transition");
  const mayAssign = can(staff.role, "brief.assign");
  const mayNote = can(staff.role, "activity.write");
  const mayTask = can(staff.role, "task.write");
  const mayValue = can(staff.role, "value.read");

  const moves = nextStages(brief.stage, "staff").filter((stage) => stage !== "ARCHIVED");
  const gaps = missingItems({
    requirements: brief.requirements,
    company: { name: brief.companyName, countryCode: brief.countryCode },
    contact: { fullName: brief.contactName, email: brief.contactEmail },
  });
  const risk = slaState(brief.slaDueAt, brief.submittedAt);

  return (
    <>
      <div className="desk-head">
        <div>
          <p className="eyebrow" style={{ marginBottom: 4 }}>
            <Link href="/desk/briefs">Briefs</Link> / {brief.reference}
          </p>
          <h1 style={{ marginBottom: 4 }}>{brief.companyName ?? "Unknown company"}</h1>
          <p className="muted" style={{ margin: 0 }}>
            {brief.contactName ?? "No contact"} · {brief.contactEmail ?? "No email"} · created {formatDate(brief.createdAt)}
          </p>
        </div>
        <div className="row">
          <StageBadge stage={brief.stage} />
          <SlaBadge state={risk} hours={hoursRemaining(brief.slaDueAt)} />
          <PriorityBadge priority={brief.priority} />
          {brief.ownerName ? <Badge tone="info">{brief.ownerName}</Badge> : <Badge tone="danger">Unassigned</Badge>}
        </div>
      </div>

      {notice ? (
        <div className={notice.tone === "error" ? "callout callout-danger" : "callout callout-ok"} role="status" style={{ marginBottom: 18 }}>
          <p className="small" style={{ margin: 0 }}>{notice.message}</p>
        </div>
      ) : null}

      {brief.stage === "NEEDS_INFO" ? (
        <div style={{ marginBottom: 16 }}>
          <Callout tone="warn" title="Waiting on the buyer">
            The response window restarts when the buyer replies or the owner moves the brief back to review.
          </Callout>
        </div>
      ) : null}

      <div className="desk-grid">
        <div className="stack">
          <section className="card card-accent" aria-labelledby="requirement-title">
            <div className="between">
              <h2 id="requirement-title" style={{ fontSize: "1.1rem", marginBottom: 0 }}>Requirement</h2>
              <span className="small muted num">Version {brief.version}</span>
            </div>
            <dl className="small" style={{ display: "grid", gridTemplateColumns: "160px 1fr", gap: "8px 12px", margin: "14px 0" }}>
              <dt className="muted">Category</dt><dd style={{ margin: 0 }}>{categoryLabel(brief.requirements.category)}</dd>
              <dt className="muted">Buyer type</dt><dd style={{ margin: 0 }}>{buyerTypeLabel(brief.requirements.buyerType)}</dd>
              <dt className="muted">Quantity band</dt><dd style={{ margin: 0 }}>{quantityLabel(brief.requirements.quantityBand)}</dd>
              <dt className="muted">Destination</dt><dd style={{ margin: 0 }}>{brief.requirements.destinationCountry ?? "Not specified"}</dd>
              <dt className="muted">Timeline</dt><dd style={{ margin: 0 }}>{timelineLabel(brief.requirements.timeline)}</dd>
              <dt className="muted">Fabric sourcing</dt><dd style={{ margin: 0 }}>{fabricLabel(brief.requirements.fabricSourcing)}</dd>
              <dt className="muted">Tech pack</dt><dd style={{ margin: 0 }}>{brief.requirements.techPackReady === undefined ? "Not answered" : brief.requirements.techPackReady ? "Ready" : "Not ready"}</dd>
              <dt className="muted">Sample required</dt><dd style={{ margin: 0 }}>{brief.requirements.sampleRequired === undefined ? "Not answered" : brief.requirements.sampleRequired ? "Yes" : "No"}</dd>
              {brief.requirements.targetPrice ? (
                <><dt className="muted">Buyer note on price</dt><dd style={{ margin: 0 }}>{brief.requirements.targetPrice} <span className="hint">(buyer's note, never a Rexyl quote)</span></dd></>
              ) : null}
            </dl>
            {brief.requirements.notes ? (
              <div style={{ background: "var(--surface-2)", padding: 14, borderRadius: 2 }}>
                <p className="small" style={{ whiteSpace: "pre-wrap", margin: 0 }}>{brief.requirements.notes}</p>
              </div>
            ) : null}
            <div style={{ marginTop: 14 }}>
              <Progress value={brief.completenessScore} label="Completeness" />
              {gaps.length > 0 ? (
                <p className="hint" style={{ margin: "6px 0 0" }}>Missing: {gaps.join(", ")}. Qualification requires 80%.</p>
              ) : (
                <p className="hint" style={{ margin: "6px 0 0" }}>All core fields are present.</p>
              )}
            </div>

            {mayReply ? (
              <details style={{ marginTop: 16, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
                <summary className="small" style={{ cursor: "pointer", fontWeight: 700 }}>
                  Revise requirements (saves new version)
                </summary>
                <form action={updateBriefRequirementsAction} style={{ marginTop: 12 }}>
                  <input type="hidden" name="briefId" value={brief.id} />
                  <input type="hidden" name="returnTo" value={`/desk/briefs/${brief.id}`} />
                  <div className="grid grid-2">
                    <div className="field">
                      <label className="label" htmlFor="edit-category">Category</label>
                      <select id="edit-category" name="category" className="select" defaultValue={brief.requirements.category ?? ""}>
                        <option value="">Not specified</option>
                        {CATEGORIES.map((code) => <option key={code} value={code}>{CATEGORY_LABELS[code]}</option>)}
                      </select>
                    </div>
                    <div className="field">
                      <label className="label" htmlFor="edit-buyerType">Buyer type</label>
                      <select id="edit-buyerType" name="buyerType" className="select" defaultValue={brief.requirements.buyerType ?? ""}>
                        <option value="">Not specified</option>
                        {BUYER_TYPES.map((code) => <option key={code} value={code}>{BUYER_TYPE_LABELS[code]}</option>)}
                      </select>
                    </div>
                    <div className="field">
                      <label className="label" htmlFor="edit-quantityBand">Quantity band</label>
                      <select id="edit-quantityBand" name="quantityBand" className="select" defaultValue={brief.requirements.quantityBand ?? ""}>
                        <option value="">Not specified</option>
                        {QUANTITY_BANDS.map((code) => <option key={code} value={code}>{QUANTITY_LABELS[code]}</option>)}
                      </select>
                    </div>
                    <div className="field">
                      <label className="label" htmlFor="edit-timeline">Timeline</label>
                      <select id="edit-timeline" name="timeline" className="select" defaultValue={brief.requirements.timeline ?? ""}>
                        <option value="">Not specified</option>
                        {TIMELINES.map((code) => <option key={code} value={code}>{TIMELINE_LABELS[code]}</option>)}
                      </select>
                    </div>
                    <div className="field">
                      <label className="label" htmlFor="edit-fabricSourcing">Fabric sourcing</label>
                      <select id="edit-fabricSourcing" name="fabricSourcing" className="select" defaultValue={brief.requirements.fabricSourcing ?? ""}>
                        <option value="">Not specified</option>
                        {FABRIC_SOURCING.map((code) => <option key={code} value={code}>{FABRIC_LABELS[code]}</option>)}
                      </select>
                    </div>
                    <div className="field">
                      <label className="label" htmlFor="edit-destinationCountry">Destination (2-letter code)</label>
                      <input id="edit-destinationCountry" name="destinationCountry" className="input" maxLength={2} defaultValue={brief.requirements.destinationCountry ?? ""} placeholder="US" />
                    </div>
                    <div className="field">
                      <label className="label" htmlFor="edit-techPackReady">Tech pack</label>
                      <select id="edit-techPackReady" name="techPackReady" className="select" defaultValue={brief.requirements.techPackReady === undefined ? "" : brief.requirements.techPackReady ? "yes" : "no"}>
                        <option value="">Not answered</option>
                        <option value="yes">Ready</option>
                        <option value="no">Not ready</option>
                      </select>
                    </div>
                    <div className="field">
                      <label className="label" htmlFor="edit-sampleRequired">Sample required</label>
                      <select id="edit-sampleRequired" name="sampleRequired" className="select" defaultValue={brief.requirements.sampleRequired === undefined ? "" : brief.requirements.sampleRequired ? "yes" : "no"}>
                        <option value="">Not answered</option>
                        <option value="yes">Yes</option>
                        <option value="no">No</option>
                      </select>
                    </div>
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="edit-notes">Product notes (min 20 chars if entered)</label>
                    <textarea id="edit-notes" name="notes" className="textarea" maxLength={4000} defaultValue={brief.requirements.notes ?? ""} />
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="edit-reason">Revision reason (required)</label>
                    <input id="edit-reason" name="changeReason" className="input" required minLength={3} maxLength={500} placeholder="e.g. Buyer confirmed 5,000 pcs and US market via call" />
                  </div>
                  <button className="btn btn-primary btn-sm" type="submit">Save revision</button>
                </form>
              </details>
            ) : null}

            {versions.length > 0 ? (
              <details style={{ marginTop: 12, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
                <summary className="small num" style={{ cursor: "pointer", fontWeight: 600 }}>
                  Revision history ({versions.length} snapshot{versions.length === 1 ? "" : "s"})
                </summary>
                <ul className="timeline" style={{ marginTop: 10, gap: 10 }}>
                  {versions.map((v) => (
                    <li key={v.version}>
                      <time dateTime={v.createdAt}>{formatDateTime(v.createdAt)}</time>
                      <div>
                        <p className="small num" style={{ margin: 0 }}>
                          <strong>v{v.version}</strong> · {v.changeReason ?? "Recorded snapshot"}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </section>

          <section className="card" aria-labelledby="correspondence-title">
            <div className="between">
              <h2 id="correspondence-title" style={{ fontSize: "1.1rem", marginBottom: 0 }}>Correspondence</h2>
              <span className="small muted num">{messages.length} message{messages.length === 1 ? "" : "s"}</span>
            </div>
            {messages.length === 0 ? (
              <p className="small muted" style={{ margin: "10px 0" }}>Nothing sent yet. The first reply is the commitment.</p>
            ) : (
              <ul className="stack" style={{ listStyle: "none", padding: 0, margin: "12px 0" }}>
                {messages.map((message) => (
                  <li key={message.id} className="card card-flat" style={{ padding: 14, borderTop: message.direction === "INBOUND" ? "3px solid var(--info)" : "3px solid var(--brand)" }}>
                    <div className="between small muted" style={{ marginBottom: 4 }}>
                      <span>{message.direction === "INBOUND" ? "Buyer" : "Desk"} · {message.channel.toLowerCase()} · {message.deliveryStatus.toLowerCase()}</span>
                      <span className="num">{formatDateTime(message.sentAt ?? message.createdAt)}</span>
                    </div>
                    {message.subject ? <p style={{ fontWeight: 600, margin: "0 0 4px" }}>{message.subject}</p> : null}
                    <p className="small" style={{ whiteSpace: "pre-wrap", margin: 0 }}>{message.bodyText}</p>
                  </li>
                ))}
              </ul>
            )}

            {mayReply ? (
              <form action={sendReplyAction} style={{ marginTop: 12, borderTop: "1px solid var(--line)", paddingTop: 14 }}>
                <input type="hidden" name="briefId" value={brief.id} />
                <input type="hidden" name="returnTo" value={`/desk/briefs/${brief.id}`} />
                <div className="field">
                  <label className="label" htmlFor="reply-subject">Subject</label>
                  <input id="reply-subject" name="subject" className="input" defaultValue={`${brief.reference} — your sourcing brief`} maxLength={200} />
                </div>
                <div className="field">
                  <label className="label" htmlFor="reply-body">Reply to the buyer</label>
                  <textarea id="reply-body" name="body" className="textarea" required minLength={10} maxLength={8000} placeholder="Write plainly. Do not quote price, MOQ, lead time or certification unless approved and confirmed." />
                  <p className="hint">Queued for email delivery and recorded against the brief. Do not promise commercial terms here.</p>
                </div>
                <button className="btn btn-primary btn-sm" type="submit">Queue reply</button>
              </form>
            ) : (
              <p className="hint" style={{ marginTop: 10 }}>Only the owner, a lead or the MD can reply to this brief.</p>
            )}
          </section>

          <section className="card" aria-labelledby="activity-title">
            <h2 id="activity-title" style={{ fontSize: "1.1rem" }}>Internal activity</h2>
            {activities.length === 0 ? (
              <p className="small muted">No calls, notes or meetings logged.</p>
            ) : (
              <ul className="timeline" style={{ marginBottom: 16 }}>
                {activities.map((activity) => (
                  <li key={activity.id}>
                    <time dateTime={activity.occurredAt}>{formatDateTime(activity.occurredAt)}</time>
                    <div>
                      <p className="small" style={{ margin: 0 }}>
                        <strong>{activity.type}</strong> · {activity.ownerName ?? "Unknown"} · {activity.visibility.toLowerCase()}
                      </p>
                      {activity.subject ? <p className="small" style={{ margin: 0 }}>{activity.subject}</p> : null}
                      {activity.body ? <p className="small muted" style={{ margin: 0, whiteSpace: "pre-wrap" }}>{activity.body}</p> : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {mayNote ? (
              <form action={logActivityAction} style={{ borderTop: "1px solid var(--line)", paddingTop: 14 }}>
                <input type="hidden" name="briefId" value={brief.id} />
                <input type="hidden" name="returnTo" value={`/desk/briefs/${brief.id}`} />
                <div className="grid grid-2">
                  <div className="field">
                    <label className="label" htmlFor="activity-type">Type</label>
                    <select id="activity-type" name="type" className="select" defaultValue="NOTE">
                      {["NOTE", "CALL", "EMAIL", "MEETING", "WHATSAPP", "LINKEDIN", "SAMPLE"].map((type) => (
                        <option key={type} value={type}>{type}</option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="activity-subject">Subject</label>
                    <input id="activity-subject" name="subject" className="input" maxLength={200} placeholder="Optional" />
                  </div>
                </div>
                <div className="field">
                  <label className="label" htmlFor="activity-body">Note</label>
                  <textarea id="activity-body" name="body" className="textarea" maxLength={20000} placeholder="What was discussed, decided or promised — in writing." />
                </div>
                <div className="field">
                  <label className="label" htmlFor="nextActionAt">Next action (optional)</label>
                  <input id="nextActionAt" name="nextActionAt" className="input" type="datetime-local" defaultValue={dateTimeLocal(brief.nextActionAt)} />
                </div>
                <button className="btn btn-sm" type="submit">Save note</button>
              </form>
            ) : null}
          </section>
        </div>

        <aside className="stack">
          <section className="card" aria-labelledby="next-action-title">
            <h2 id="next-action-title" style={{ fontSize: "1.05rem" }}>Next action</h2>
            <p className="small" style={{ marginBottom: 4 }}>
              {brief.nextActionAt ? <>Due <strong>{formatDateTime(brief.nextActionAt)}</strong></> : "No next action set."}
            </p>
            <p className="hint" style={{ marginBottom: 10 }}>
              {brief.slaDueAt ? `Response window: ${formatDateTime(brief.slaDueAt)} (Dhaka)` : "No response window is open."}
            </p>
            <p className="small" style={{ margin: 0 }}>Last activity {relativeTime(brief.lastActivityAt)} · first response {brief.firstResponseAt ? formatDateTime(brief.firstResponseAt) : "not yet"}</p>
          </section>

          {mayMove && moves.length > 0 ? (
            <section className="card" aria-labelledby="move-title">
              <h2 id="move-title" style={{ fontSize: "1.05rem" }}>Move stage</h2>
              <form action={transitionBriefAction}>
                <input type="hidden" name="briefId" value={brief.id} />
                <input type="hidden" name="returnTo" value={`/desk/briefs/${brief.id}`} />
                <div className="field">
                  <label className="label" htmlFor="to">New stage</label>
                  <select id="to" name="to" className="select" required defaultValue={moves[0]}>
                    {moves.map((stage) => <option key={stage} value={stage}>{STAGE_LABELS[stage]}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label className="label" htmlFor="reason">Written reason (required)</label>
                  <textarea id="reason" name="reason" className="textarea" required minLength={3} maxLength={500} style={{ minHeight: 80 }} placeholder="What changed, and on what basis?" />
                </div>
                <div className="field">
                  <label className="label" htmlFor="declineReason">Decline reason (only when declining)</label>
                  <select id="declineReason" name="declineReason" className="select" defaultValue="">
                    <option value="">Not declining</option>
                    {DECLINE_REASON_CODES.map((code) => <option key={code} value={code}>{DECLINE_LABELS[code] ?? code}</option>)}
                  </select>
                </div>
                <details style={{ marginBottom: 12 }}>
                  <summary className="small" style={{ cursor: "pointer", fontWeight: 600 }}>Commercial detail (optional)</summary>
                  <div className="stack" style={{ marginTop: 10, gap: 8 }}>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="label" htmlFor="estimatedValue">Estimated value ({brief.currency})</label>
                      <input id="estimatedValue" name="estimatedValue" className="input" inputMode="decimal" placeholder="Only a confirmed estimate" disabled={!mayValue} />
                    </div>
                    <label className="check" style={{ margin: 0 }}><input type="checkbox" name="sampleApproved" /><span className="small">Sample approved</span></label>
                    <label className="check" style={{ margin: 0 }}><input type="checkbox" name="termsAccepted" /><span className="small">Terms accepted</span></label>
                    <label className="check" style={{ margin: 0 }}><input type="checkbox" name="productionStarted" /><span className="small">Production started</span></label>
                  </div>
                </details>
                <button className="btn btn-primary btn-sm" type="submit">Record transition</button>
                {brief.stage === "UNDER_REVIEW" && brief.completenessScore < 80 ? (
                  <p className="hint" style={{ margin: "8px 0 0" }}>Qualification will be refused until completeness reaches 80%.</p>
                ) : null}
                {!brief.ownerId ? (
                  <p className="hint" style={{ margin: "8px 0 0" }}>Assign an owner before moving to review or qualification.</p>
                ) : null}
              </form>
            </section>
          ) : null}

          {mayAssign ? (
            <section className="card" aria-labelledby="owner-title">
              <h2 id="owner-title" style={{ fontSize: "1.05rem" }}>Ownership</h2>
              <p className="small" style={{ marginBottom: 8 }}>Current owner: <strong>{brief.ownerName ?? "unassigned"}</strong></p>
              <form action={assignBriefAction}>
                <input type="hidden" name="briefId" value={brief.id} />
                <input type="hidden" name="returnTo" value={`/desk/briefs/${brief.id}`} />
                <div className="field">
                  <label className="label" htmlFor="ownerId">Assign to</label>
                  <select id="ownerId" name="ownerId" className="select" required defaultValue={brief.ownerId ?? ""}>
                    <option value="" disabled>Choose a person</option>
                    {people.map((person) => <option key={person.id} value={person.id}>{person.fullName} · {person.role}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label className="label" htmlFor="assign-reason">Reason</label>
                  <input id="assign-reason" name="reason" className="input" required minLength={3} maxLength={500} placeholder="Why this owner?" />
                </div>
                <button className="btn btn-sm" type="submit">Assign owner</button>
              </form>
            </section>
          ) : null}

          <section className="card" aria-labelledby="tasks-title">
            <div className="between" style={{ marginBottom: 8 }}>
              <h2 id="tasks-title" style={{ fontSize: "1.05rem", marginBottom: 0 }}>Tasks</h2>
              <Link href="/desk/tasks" className="small">All tasks</Link>
            </div>
            {tasks.length === 0 ? <p className="small muted" style={{ margin: 0 }}>No tasks on this brief.</p> : (
              <ul className="stack" style={{ listStyle: "none", padding: 0, margin: 0, gap: 8 }}>
                {tasks.map((task) => (
                  <li key={task.id} style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
                    <div className="between" style={{ alignItems: "flex-start", gap: 8 }}>
                      <span className="small" style={{ fontWeight: 600 }}>{task.title}</span>
                      <Badge tone={task.status === "DONE" ? "ok" : task.dueAt && new Date(task.dueAt).getTime() < Date.now() ? "danger" : "neutral"}>{task.status.toLowerCase()}</Badge>
                    </div>
                    <p className="hint" style={{ margin: 0 }}>{task.assigneeName ?? "Unassigned"}{task.dueAt ? ` · due ${formatDateTime(task.dueAt)}` : ""}</p>
                    {task.status !== "DONE" && mayTask ? (
                      <form action={updateTaskAction} style={{ marginTop: 4 }}>
                        <input type="hidden" name="taskId" value={task.id} />
                        <input type="hidden" name="returnTo" value={`/desk/briefs/${brief.id}`} />
                        <input type="hidden" name="status" value="DONE" />
                        <button className="btn btn-ghost btn-sm" type="submit">Mark done</button>
                      </form>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            {mayTask ? (
              <form action={createTaskAction} style={{ marginTop: 12, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
                <input type="hidden" name="briefId" value={brief.id} />
                <input type="hidden" name="companyId" value={brief.companyId ?? ""} />
                <input type="hidden" name="returnTo" value={`/desk/briefs/${brief.id}`} />
                <div className="field">
                  <label className="label" htmlFor="task-title">New task</label>
                  <input id="task-title" name="title" className="input" required minLength={3} maxLength={200} placeholder="e.g. Confirm sample fabric availability" />
                </div>
                <div className="grid grid-2">
                  <div className="field">
                    <label className="label" htmlFor="task-due">Due</label>
                    <input id="task-due" name="dueAt" className="input" type="datetime-local" />
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="task-assignee">Assignee</label>
                    <select id="task-assignee" name="assigneeId" className="select" defaultValue={brief.ownerId ?? staff.id}>
                      {people.map((person) => <option key={person.id} value={person.id}>{person.fullName}</option>)}
                    </select>
                  </div>
                </div>
                <div className="field">
                  <label className="label" htmlFor="task-priority">Priority</label>
                  <select id="task-priority" name="priority" className="select" defaultValue="NORMAL">
                    {["LOW", "NORMAL", "HIGH", "URGENT"].map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                <button className="btn btn-sm" type="submit">Create task</button>
              </form>
            ) : null}
          </section>

          <section className="card" aria-labelledby="history-title">
            <h2 id="history-title" style={{ fontSize: "1.05rem" }}>Stage history</h2>
            <ul className="timeline" style={{ gap: 10 }}>
              {events.map((event) => (
                <li key={event.id}>
                  <time dateTime={event.createdAt}>{formatDateTime(event.createdAt)}</time>
                  <div>
                    <p className="small" style={{ margin: 0 }}>
                      {event.fromStage ? `${STAGE_LABELS[event.fromStage]} → ` : ""}<strong>{STAGE_LABELS[event.toStage]}</strong>
                    </p>
                    <p className="hint" style={{ margin: 0 }}>{event.actorName ?? event.actorType.toLowerCase()}{event.reason ? ` · ${event.reason}` : ""}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="card card-flat" aria-labelledby="account-title">
            <h2 id="account-title" style={{ fontSize: "1.05rem" }}>Account</h2>
            {company ? (
              <>
                <p className="small" style={{ marginBottom: 2 }}><Link href={`/desk/companies/${company.id}`} style={{ fontWeight: 600 }}>{company.name}</Link></p>
                <p className="hint" style={{ marginBottom: 6 }}>{company.countryCode} · {company.contactCount} contacts · {company.briefCount} briefs</p>
                <p className="small" style={{ marginBottom: 0 }}>{mayValue ? `Open pipeline ${formatMoney(company.openPipelineValue)}` : "Value restricted"}</p>
              </>
            ) : (
              <p className="small muted" style={{ margin: 0 }}>No company record linked.</p>
            )}
            <hr style={{ margin: "12px 0" }} />
            <p className="hint" style={{ margin: 0 }}>Reference {brief.reference} · source {brief.source ?? "direct"} · priority {brief.priority.toLowerCase()}</p>
          </section>
        </aside>
      </div>
    </>
  );
}
