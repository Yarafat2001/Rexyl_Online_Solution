import { DismissibleNotice } from "@/components/dismissible-notice";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { config } from "@/lib/config";
import { localPreviewUrlForCurrentRequest } from "@/lib/customer-auth";
import { getRepo } from "@/lib/repo-index";
import { can, canAccessFinance, canApproveBuyerAccess, canMarkInvoicePaid } from "@/domain/permissions";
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
import { Badge, Callout, InactiveModuleBanner, Progress, PriorityBadge, SlaBadge, StageBadge } from "@/components/ui";
import { PendingButton } from "@/components/pending-button";
import { CopyLinkButton } from "@/components/copy-link-button";
import { buyerTypeLabel, categoriesDisplay, formatDate, formatDateTime, formatMoney, relativeTime, categoryLabel, quantityLabel, timelineLabel, fabricLabel } from "@/lib/format";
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
  createQuotationAction,
  reviseQuotationAction,
  createOrderAction,
  updateOrderMilestonesAction,
  createInvoiceAction,
  markInvoicePaidAction,
  createDocumentAction,
  approveBuyerAccessAction,
  resendBuyerPortalLinkAction,
  rejectBuyerAccessAction,
} from "@/app/admin/actions";

export const metadata: Metadata = { title: "Brief — Rexyl Admin", robots: { index: false, follow: false } };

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
  const staff = await requireStaff("/admin/briefs");
  const { id } = await params;
  const query = await searchParams;
  const notice = noticeFrom(query);
  const localPreviewUrl =
    process.env.NEXT_PUBLIC_EXPERIMENT === "1" && typeof query.localPreview === "string"
      ? await localPreviewUrlForCurrentRequest(query.localPreview)
      : null;
  const repo = await getRepo();
  const financeActive = config.flags.finance;
  const isSuperAdmin = canAccessFinance(staff.role);
  const mayCommercial = financeActive && isSuperAdmin;

  const brief = await repo.getBrief(id);
  if (!brief) notFound();

  const [events, messages, activities, tasks, people, company, versions, quotations, orders, invoices, documents, buyerCustomer] = await Promise.all([
    repo.listStageEvents(id),
    repo.listMessages(id),
    repo.listActivities({ briefId: id, limit: 30 }),
    repo.listTasks({ briefId: id, limit: 30 }),
    repo.listStaff(),
    brief.companyId ? repo.getCompany(brief.companyId) : Promise.resolve(null),
    repo.listBriefVersions(id),
    mayCommercial ? repo.listQuotations({ briefId: id }) : Promise.resolve([]),
    mayCommercial ? repo.listOrders({ briefId: id }) : Promise.resolve([]),
    mayCommercial ? repo.listInvoices({ briefId: id }) : Promise.resolve([]),
    repo.listDocuments({ briefId: id }),
    process.env.NEXT_PUBLIC_EXPERIMENT === "1" && brief.contactEmail
      ? repo.getCustomerByEmail(brief.contactEmail)
      : Promise.resolve(null),
  ]);

  const [quotationDetails, invoiceDetails] = mayCommercial
    ? await Promise.all([
        Promise.all(
          quotations.map(async (quotation) => ({ quotation, revisions: await repo.listQuotationRevisions(quotation.id) })),
        ),
        Promise.all(
          invoices.map(async (invoice) => ({ invoice, payments: await repo.listPayments(invoice.id) })),
        ),
      ])
    : [[], []];

  const mayReply = can(staff.role, "brief.write");
  const mayMove = can(staff.role, "brief.transition");
  const mayAssign = can(staff.role, "brief.assign");
  const mayNote = can(staff.role, "activity.write");
  const mayTask = can(staff.role, "task.write");
  const mayValue = can(staff.role, "value.read") && financeActive;
  const mayQuote = mayCommercial && can(staff.role, "quotation.write");
  const mayInvoice = mayCommercial && can(staff.role, "invoice.manage");
  const mayPay = mayCommercial && canMarkInvoicePaid(staff.role);
  const mayDocument = can(staff.role, "document.write");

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
        <div style={{ minWidth: 0 }}>
          <p className="small muted num" style={{ marginBottom: 4 }}>
            <Link href="/admin/briefs" prefetch={true}>Briefs</Link> / {brief.reference}
            {brief.companyId ? (
              <>
                {" · "}
                <Link href={`/admin/companies/${brief.companyId}`} prefetch={true}>
                  Company profile
                </Link>
              </>
            ) : null}
          </p>
          <h1 style={{ marginBottom: 4 }}>
            {brief.companyId ? (
              <Link
                href={`/admin/companies/${brief.companyId}`}
                prefetch={true}
                style={{ color: "inherit", textDecoration: "none" }}
                title="Open company profile"
              >
                {brief.companyName ?? "Unknown company"}
              </Link>
            ) : (
              brief.companyName ?? "Unknown company"
            )}
          </h1>
          <p className="muted" style={{ margin: 0 }}>
            {brief.contactName ?? "No contact"} · {brief.contactEmail ?? "No email"} · created {formatDate(brief.createdAt)}
          </p>
        </div>
        <div className="row">
          {brief.companyId ? (
            <Link href={`/admin/companies/${brief.companyId}`} prefetch={true} className="btn btn-sm">
              Company profile →
            </Link>
          ) : null}
          <StageBadge stage={brief.stage} />
          <SlaBadge state={risk} hours={hoursRemaining(brief.slaDueAt)} />
          <PriorityBadge priority={brief.priority} />
          {brief.ownerName ? <Badge tone="info">{brief.ownerName}</Badge> : <Badge tone="danger" dot>Unassigned</Badge>}
        </div>
      </div>

      {notice ? (
        <DismissibleNotice message={notice.message} tone={notice.tone === "error" ? "error" : "ok"} style={{ marginBottom: 18 }} />
      ) : null}

      {process.env.NEXT_PUBLIC_EXPERIMENT === "1" ? (
        <section className="card" aria-labelledby="buyer-access-title" style={{ marginBottom: 16 }}>
          <div className="between" style={{ gap: 16, alignItems: "center", flexWrap: "wrap" }}>
            <div>
              <div className="row" style={{ gap: 8, marginBottom: 4 }}>
                <h2 id="buyer-access-title" style={{ fontSize: "1.05rem", marginBottom: 0 }}>Buyer portal access</h2>
                {buyerCustomer?.status === "APPROVED" ? (
                  <Badge tone="ok" dot>{buyerCustomer.emailVerifiedAt ? "Approved & verified" : "Approved · awaiting profile setup"}</Badge>
                ) : buyerCustomer?.status === "PENDING_APPROVAL" ? (
                  <Badge tone="warn" dot>Pending desk approval</Badge>
                ) : buyerCustomer?.status === "REJECTED" ? (
                  <Badge tone="danger" dot>Rejected</Badge>
                ) : (
                  <Badge tone="neutral">Not enrolled</Badge>
                )}
              </div>
              <p className="small muted" style={{ margin: 0 }}>
                {buyerCustomer?.status === "APPROVED"
                  ? buyerCustomer.emailVerifiedAt
                    ? "Approved — the buyer has verified their email and can sign in via the buyer portal."
                    : "Approved — profile activation link emailed. The buyer can click the email link to verify and complete their profile."
                  : buyerCustomer?.status === "PENDING_APPROVAL"
                    ? "Pending desk approval. Approving will immediately email a single-use profile setup & sign-in link."
                    : buyerCustomer?.status === "REJECTED"
                      ? "Access is rejected. No portal link was sent."
                      : brief.contactEmail && brief.companyId
                        ? "No buyer profile enrolled yet. Approving will enroll this buyer and email their portal link."
                        : "No buyer email or company is linked to this brief yet."}
              </p>
            </div>
            {canApproveBuyerAccess(staff.role) ? (
              <div className="row">
                {buyerCustomer?.status === "PENDING_APPROVAL" || (!buyerCustomer && brief.contactEmail && brief.companyId) ? (
                  <>
                    <form action={approveBuyerAccessAction}>
                      <input type="hidden" name="briefId" value={brief.id} />
                      <PendingButton pendingText="Approving…">Approve Buyer Access</PendingButton>
                    </form>
                    {buyerCustomer?.status === "PENDING_APPROVAL" ? (
                      <form action={rejectBuyerAccessAction}>
                        <input type="hidden" name="briefId" value={brief.id} />
                        <PendingButton className="btn btn-sm" pendingText="Rejecting…">Reject access</PendingButton>
                      </form>
                    ) : null}
                  </>
                ) : buyerCustomer?.status === "APPROVED" ? (
                  <form action={resendBuyerPortalLinkAction}>
                    <input type="hidden" name="briefId" value={brief.id} />
                    <PendingButton className="btn btn-sm" pendingText="Sending…">
                      {buyerCustomer.emailVerifiedAt ? "Resend sign-in link" : "Resend activation link"}
                    </PendingButton>
                  </form>
                ) : null}
              </div>
            ) : null}
          </div>
          {localPreviewUrl ? (
            <div className="cp-local-preview" style={{ marginTop: 14 }}>
              <span className="small" style={{ fontWeight: 600, color: "var(--ink)" }}>
                Demo link ready — email is not configured on this machine
              </span>
              <p className="hint" style={{ margin: 0 }}>
                Single-use sign-in link for {brief.contactEmail}. Open it in this browser to continue, or copy it for
                another browser/device. The buyer will be asked to confirm before the session starts.
              </p>
              <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                <a href={localPreviewUrl} className="btn btn-primary btn-sm">
                  Open buyer sign-in link →
                </a>
                <CopyLinkButton url={localPreviewUrl} label="Copy sign-in link" />
              </div>
            </div>
          ) : null}
        </section>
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
          <section className="card" aria-labelledby="requirement-title">
            <div className="between">
              <h2 id="requirement-title" style={{ fontSize: "1.08rem", marginBottom: 0 }}>Requirement</h2>
              <span className="small muted num">Version {brief.version}</span>
            </div>
            <dl className="small" style={{ display: "grid", gridTemplateColumns: "160px minmax(0, 1fr)", gap: "8px 12px", margin: "14px 0" }}>
              <dt className="muted">Categories</dt>
              <dd style={{ margin: 0 }}>
                {categoriesDisplay(brief.requirements).length > 0 ? (
                  <div className="row" style={{ gap: 6 }}>
                    {categoriesDisplay(brief.requirements).map((cat) => (
                      <Badge key={cat} tone="info">{cat}</Badge>
                    ))}
                  </div>
                ) : (
                  categoryLabel(brief.requirements.category)
                )}
              </dd>
              <dt className="muted">Buyer type</dt><dd style={{ margin: 0 }}>{buyerTypeLabel(brief.requirements.buyerType)}</dd>
              <dt className="muted">Quantity band</dt><dd style={{ margin: 0 }}>{quantityLabel(brief.requirements.quantityBand)}</dd>
              <dt className="muted">Destination</dt><dd style={{ margin: 0 }}>{brief.requirements.destinationCountry ?? "Not specified"}</dd>
              <dt className="muted">Timeline</dt><dd style={{ margin: 0 }}>{timelineLabel(brief.requirements.timeline)}</dd>
              <dt className="muted">Fabric sourcing</dt><dd style={{ margin: 0 }}>{fabricLabel(brief.requirements.fabricSourcing)}</dd>
              <dt className="muted">Tech pack</dt><dd style={{ margin: 0 }}>{brief.requirements.techPackReady === undefined ? "Not answered" : brief.requirements.techPackReady ? "Ready" : "Not ready"}</dd>
              <dt className="muted">Sample required</dt><dd style={{ margin: 0 }}>{brief.requirements.sampleRequired === undefined ? "Not answered" : brief.requirements.sampleRequired ? "Yes" : "No"}</dd>
              {brief.requirements.targetPrice ? (
                <><dt className="muted">Buyer note on price</dt><dd style={{ margin: 0 }}>{brief.requirements.targetPrice} <span className="hint">(buyer&apos;s note, never a Rexyl quote)</span></dd></>
              ) : null}
            </dl>
            {brief.requirements.notes ? (
              <div style={{ background: "var(--surface-2)", padding: 14, borderRadius: "var(--radius-sm)" }}>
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
                  <input type="hidden" name="returnTo" value={`/admin/briefs/${brief.id}`} />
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
                  <PendingButton pendingText="Saving revision…">Save revision</PendingButton>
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
              <h2 id="correspondence-title" style={{ fontSize: "1.08rem", marginBottom: 0 }}>Correspondence</h2>
              <span className="small muted num">{messages.length} message{messages.length === 1 ? "" : "s"}</span>
            </div>
            {messages.length === 0 ? (
              <p className="small muted" style={{ margin: "10px 0" }}>Nothing sent yet. The first reply is the commitment.</p>
            ) : (
              <ul className="stack" style={{ listStyle: "none", padding: 0, margin: "12px 0" }}>
                {messages.map((message) => (
                  <li key={message.id} className="card card-flat" style={{ padding: 14 }}>
                    <div className="between small muted" style={{ marginBottom: 4 }}>
                      <span>
                        <Badge tone={message.direction === "INBOUND" ? "info" : "brand"}>{message.direction === "INBOUND" ? "Buyer" : "Desk"}</Badge>{" "}
                        {message.channel.toLowerCase()} · {message.deliveryStatus.toLowerCase()}
                      </span>
                      <span className="num">{formatDateTime(message.sentAt ?? message.createdAt)}</span>
                    </div>
                    {message.subject ? <p style={{ fontWeight: 600, margin: "6px 0 4px" }}>{message.subject}</p> : null}
                    <p className="small" style={{ whiteSpace: "pre-wrap", margin: 0 }}>{message.bodyText}</p>
                  </li>
                ))}
              </ul>
            )}

            {mayReply ? (
              <form action={sendReplyAction} style={{ marginTop: 12, borderTop: "1px solid var(--line)", paddingTop: 14 }}>
                <input type="hidden" name="briefId" value={brief.id} />
                <input type="hidden" name="returnTo" value={`/admin/briefs/${brief.id}`} />
                <div className="field">
                  <label className="label" htmlFor="reply-subject">Subject</label>
                  <input id="reply-subject" name="subject" className="input" defaultValue={`${brief.reference} — your sourcing brief`} maxLength={200} />
                </div>
                <div className="field">
                  <label className="label" htmlFor="reply-body">Reply to the buyer</label>
                  <textarea id="reply-body" name="body" className="textarea" required minLength={10} maxLength={8000} placeholder="Write plainly. Do not quote price, MOQ, lead time or certification unless approved and confirmed." />
                  <p className="hint">Queued for email delivery and recorded against the brief.</p>
                </div>
                <PendingButton pendingText="Queueing reply…">Queue reply</PendingButton>
              </form>
            ) : (
              <p className="hint" style={{ marginTop: 10 }}>Only Super Admin or Admin can reply to this brief.</p>
            )}
          </section>

          <section className="card" aria-labelledby="activity-title">
            <h2 id="activity-title" style={{ fontSize: "1.08rem" }}>Internal activity</h2>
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
                <input type="hidden" name="returnTo" value={`/admin/briefs/${brief.id}`} />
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
                <PendingButton className="btn btn-sm" pendingText="Saving note…">Save note</PendingButton>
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
                <input type="hidden" name="returnTo" value={`/admin/briefs/${brief.id}`} />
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
                  <summary className="small" style={{ cursor: "pointer", fontWeight: 600 }}>Milestone checkboxes (optional)</summary>
                  <div className="stack" style={{ marginTop: 10, gap: 8 }}>
                    {mayValue ? (
                      <div className="field" style={{ marginBottom: 0 }}>
                        <label className="label" htmlFor="estimatedValue">Estimated value ({brief.currency})</label>
                        <input id="estimatedValue" name="estimatedValue" className="input" inputMode="decimal" placeholder="Only a confirmed estimate" />
                      </div>
                    ) : null}
                    <label className="check" style={{ margin: 0 }}><input type="checkbox" name="sampleApproved" /><span className="small">Sample approved</span></label>
                    <label className="check" style={{ margin: 0 }}><input type="checkbox" name="termsAccepted" /><span className="small">Terms accepted</span></label>
                    <label className="check" style={{ margin: 0 }}><input type="checkbox" name="productionStarted" /><span className="small">Production started</span></label>
                  </div>
                </details>
                <PendingButton pendingText="Updating stage…">Record transition</PendingButton>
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
                <input type="hidden" name="returnTo" value={`/admin/briefs/${brief.id}`} />
                <div className="field">
                  <label className="label" htmlFor="ownerId">Assign to</label>
                  <select id="ownerId" name="ownerId" className="select" required defaultValue={brief.ownerId ?? ""}>
                    <option value="" disabled>Choose a person</option>
                    {people.map((person) => <option key={person.id} value={person.id}>{person.fullName} · {person.role === "MD" ? "Super Admin" : "Admin"}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label className="label" htmlFor="assign-reason">Reason</label>
                  <input id="assign-reason" name="reason" className="input" required minLength={3} maxLength={500} placeholder="Why this owner?" />
                </div>
                <PendingButton className="btn btn-sm" pendingText="Assigning…">Assign owner</PendingButton>
              </form>
            </section>
          ) : null}

          <section className="card" aria-labelledby="tasks-title">
            <div className="between" style={{ marginBottom: 8 }}>
              <h2 id="tasks-title" style={{ fontSize: "1.05rem", marginBottom: 0 }}>Tasks</h2>
              <Link href="/admin/tasks" className="small">All tasks</Link>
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
                        <input type="hidden" name="returnTo" value={`/admin/briefs/${brief.id}`} />
                        <input type="hidden" name="status" value="DONE" />
                        <PendingButton className="btn btn-ghost btn-sm" pendingText="Updating…">Mark done</PendingButton>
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
                <input type="hidden" name="returnTo" value={`/admin/briefs/${brief.id}`} />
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
                <PendingButton className="btn btn-sm" pendingText="Creating…">Create task</PendingButton>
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
                <p className="small" style={{ marginBottom: 2 }}>
                  <Link href={`/admin/companies/${company.id}`} prefetch={true} style={{ fontWeight: 700 }}>
                    {company.name}
                  </Link>
                </p>
                <p className="hint" style={{ marginBottom: 10 }}>{company.countryCode} · {company.contactCount} contacts · {company.briefCount} briefs</p>
                {mayValue ? <p className="small num" style={{ marginBottom: 10 }}>Open pipeline {formatMoney(company.openPipelineValue)}</p> : null}
                <Link href={`/admin/companies/${company.id}`} prefetch={true} className="btn btn-sm">
                  Open company profile →
                </Link>
              </>
            ) : (
              <p className="small muted" style={{ margin: 0 }}>No company record linked.</p>
            )}
            <hr style={{ margin: "12px 0" }} />
            <p className="hint num" style={{ margin: 0 }}>Reference {brief.reference} · source {brief.source ?? "direct"} · priority {brief.priority.toLowerCase()}</p>
          </section>
        </aside>
      </div>

      <section className="card" aria-labelledby="commercial-title" style={{ marginTop: 22 }}>
        <div className="between" style={{ alignItems: "flex-start", marginBottom: 12, gap: 12 }}>
          <div>
            <h2 id="commercial-title" style={{ fontSize: "1.12rem", marginBottom: 2 }}>{mayCommercial ? "Commercial records & documents" : "Documents"}</h2>
            <p className="hint" style={{ margin: 0 }}>
              {mayCommercial
                ? "Quotations, orders, invoices and shared documents."
                : !financeActive && isSuperAdmin
                  ? "Commercial quotations, orders and invoicing are inactive and staged for future activation. Shared documents remain active below."
                  : "Commercial records (quotations, orders, invoices) are restricted to Super Admin (MD/CEO) and currently inactive. Shared documents remain available."}
            </p>
          </div>
          {mayCommercial ? (
            <Badge tone="neutral">{quotations.length} quote{quotations.length === 1 ? "" : "s"} · {orders.length} order{orders.length === 1 ? "" : "s"} · {invoices.length} invoice{invoices.length === 1 ? "" : "s"}</Badge>
          ) : (
            <Badge tone="neutral" dot>{!financeActive ? "Commercial inactive" : "Commercial restricted"}</Badge>
          )}
        </div>

        <div className="stack" style={{ gap: 18 }}>
          {!financeActive && isSuperAdmin ? (
            <InactiveModuleBanner
              title="Quotations, commercial orders & invoicing are inactive"
              summary="Finance-interconnected commercial workflows are paused on briefs until FINANCE_ENABLED=true is activated."
              modules={["Quotations", "Commercial Orders", "Invoices & Payments"]}
            />
          ) : null}

          {mayCommercial ? (
            <>
              <div>
                <h3 style={{ fontSize: "1.02rem", marginBottom: 8 }}>Quotations</h3>
                {quotationDetails.length === 0 ? (
                  <p className="small muted" style={{ margin: 0 }}>No quotations have been prepared for this brief.</p>
                ) : (
                  <div className="stack" style={{ gap: 10 }}>
                    {quotationDetails.map(({ quotation, revisions }) => {
                      const current = revisions.find((revision) => revision.revision === quotation.currentRevision) ?? revisions[0];
                      const editableLines = (current?.content.lineItems ?? [])
                        .map((item) => `${item.description} | ${item.quantity} | ${item.unit} | ${item.unitPrice}`)
                        .join("\n");
                      return (
                        <div key={quotation.id} className="card card-flat" style={{ padding: 14 }}>
                          <div className="between" style={{ alignItems: "flex-start" }}>
                            <div>
                              <strong className="num">{quotation.quotationNumber}</strong>{" "}
                              <Badge tone={quotation.status === "APPROVED" ? "ok" : quotation.status === "REJECTED" ? "danger" : quotation.status === "DRAFT" ? "neutral" : "warn"}>{quotation.status}</Badge>
                              <div className="small muted">Revision {quotation.currentRevision} · {formatMoney(current?.content.total ?? 0, quotation.currency)} · updated {formatDate(quotation.updatedAt)}</div>
                            </div>
                            <span className="small muted">{revisions.length} revision{revisions.length === 1 ? "" : "s"}</span>
                          </div>
                          {current ? (
                            <ul className="small muted" style={{ margin: "8px 0", paddingLeft: 18 }}>
                              {current.content.lineItems.map((item, index) => (
                                <li key={index}>{item.description} — {item.quantity} {item.unit} × {formatMoney(item.unitPrice, quotation.currency)} = {formatMoney(item.total, quotation.currency)}</li>
                              ))}
                            </ul>
                          ) : null}
                          {mayQuote ? (
                            <details>
                              <summary className="small muted" style={{ cursor: "pointer" }}>Issue new revision</summary>
                              <form action={reviseQuotationAction} className="stack" style={{ gap: 8, marginTop: 8 }}>
                                <input type="hidden" name="quotationId" value={quotation.id} />
                                <input type="hidden" name="returnTo" value={`/admin/briefs/${brief.id}`} />
                                <div className="field" style={{ marginBottom: 0 }}>
                                  <label className="label" htmlFor={`revise-items-${quotation.id}`}>Line items</label>
                                  <textarea id={`revise-items-${quotation.id}`} name="items" className="textarea" rows={3} defaultValue={editableLines} required />
                                </div>
                                <div className="grid grid-3" style={{ gap: 8 }}>
                                  <div className="field" style={{ marginBottom: 0 }}>
                                    <label className="label" htmlFor={`revise-lead-${quotation.id}`}>Lead time</label>
                                    <input id={`revise-lead-${quotation.id}`} name="leadTime" className="input" defaultValue={current?.content.leadTime ?? ""} required />
                                  </div>
                                  <div className="field" style={{ marginBottom: 0 }}>
                                    <label className="label" htmlFor={`revise-terms-${quotation.id}`}>Payment terms</label>
                                    <input id={`revise-terms-${quotation.id}`} name="paymentTerms" className="input" defaultValue={current?.content.paymentTerms ?? ""} required />
                                  </div>
                                  <div className="field" style={{ marginBottom: 0 }}>
                                    <label className="label" htmlFor={`revise-valid-${quotation.id}`}>Valid until</label>
                                    <input id={`revise-valid-${quotation.id}`} name="validityDate" type="date" className="input" defaultValue={(current?.content.validityDate ?? "").slice(0, 10)} required />
                                  </div>
                                </div>
                                <div><PendingButton className="btn btn-sm" pendingText="Saving…">Save new revision</PendingButton></div>
                              </form>
                            </details>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}
                {mayQuote ? (
                  <details style={{ marginTop: 10 }}>
                    <summary className="small muted" style={{ cursor: "pointer" }}>Prepare a new quotation</summary>
                    <form action={createQuotationAction} className="stack" style={{ gap: 8, marginTop: 10 }}>
                      <input type="hidden" name="briefId" value={brief.id} />
                      <input type="hidden" name="returnTo" value={`/admin/briefs/${brief.id}`} />
                      <div className="grid grid-3" style={{ gap: 8 }}>
                        <div className="field" style={{ marginBottom: 0 }}>
                          <label className="label" htmlFor="q-number">Quotation number</label>
                          <input id="q-number" name="quotationNumber" className="input" placeholder={`Q-${brief.reference}`} />
                        </div>
                        <div className="field" style={{ marginBottom: 0 }}>
                          <label className="label" htmlFor="q-currency">Currency</label>
                          <input id="q-currency" name="currency" className="input" defaultValue="USD" maxLength={3} required />
                        </div>
                        <div className="field" style={{ marginBottom: 0 }}>
                          <label className="label" htmlFor="q-status">Status</label>
                          <select id="q-status" name="status" className="select" defaultValue="ISSUED">
                            <option value="ISSUED">Issued to buyer</option>
                            <option value="DRAFT">Draft (internal only)</option>
                          </select>
                        </div>
                      </div>
                      <div className="field" style={{ marginBottom: 0 }}>
                        <label className="label" htmlFor="q-items">Line items (description | quantity | unit | unit price)</label>
                        <textarea id="q-items" name="items" className="textarea" rows={3} placeholder={"Knit polo shirt | 2000 | pcs | 8.5"} required />
                      </div>
                      <div className="grid grid-3" style={{ gap: 8 }}>
                        <div className="field" style={{ marginBottom: 0 }}>
                          <label className="label" htmlFor="q-lead">Lead time</label>
                          <input id="q-lead" name="leadTime" className="input" placeholder="45 days after sample approval" required />
                        </div>
                        <div className="field" style={{ marginBottom: 0 }}>
                          <label className="label" htmlFor="q-terms">Payment terms</label>
                          <input id="q-terms" name="paymentTerms" className="input" placeholder="30% advance, 70% against BL copy" required />
                        </div>
                        <div className="field" style={{ marginBottom: 0 }}>
                          <label className="label" htmlFor="q-valid">Valid until</label>
                          <input id="q-valid" name="validityDate" type="date" className="input" required />
                        </div>
                      </div>
                      <div><PendingButton pendingText="Creating…">Create quotation</PendingButton></div>
                    </form>
                  </details>
                ) : null}
              </div>

              <div style={{ borderTop: "1px solid var(--line)", paddingTop: 14 }}>
                <h3 style={{ fontSize: "1.02rem", marginBottom: 8 }}>Orders</h3>
                {orders.length === 0 ? (
                  <p className="small muted" style={{ margin: 0 }}>No confirmed order yet.</p>
                ) : (
                  <div className="stack" style={{ gap: 10 }}>
                    {orders.map((order) => (
                      <div key={order.id} className="card card-flat" style={{ padding: 14 }}>
                        <div className="between" style={{ alignItems: "flex-start" }}>
                          <div>
                            <strong className="num">{order.orderNumber}</strong>{" "}
                            <Badge tone={order.status === "DELIVERED" ? "ok" : order.status === "CANCELLED" ? "danger" : "info"}>{order.status}</Badge>
                            <div className="small muted">{order.productionStage} · {order.sampleStatus} · {order.inspectionStatus} · {order.shipmentStatus}</div>
                          </div>
                          {order.trackingNumber ? <span className="small muted num">{order.carrier ?? ""} {order.trackingNumber}</span> : null}
                        </div>
                        {mayQuote ? (
                          <details style={{ marginTop: 8 }}>
                            <summary className="small muted" style={{ cursor: "pointer" }}>Update milestones</summary>
                            <form action={updateOrderMilestonesAction} className="grid grid-3" style={{ gap: 8, marginTop: 8, alignItems: "end" }}>
                              <input type="hidden" name="orderId" value={order.id} />
                              <input type="hidden" name="returnTo" value={`/admin/briefs/${brief.id}`} />
                              <select name="status" className="select" defaultValue={order.status}>
                                {["CONFIRMED", "IN_PRODUCTION", "INSPECTION", "SHIPPED", "DELIVERED", "CANCELLED"].map((value) => (
                                  <option key={value} value={value}>{value}</option>
                                ))}
                              </select>
                              <input name="productionStage" className="input" defaultValue={order.productionStage} />
                              <input name="shipmentStatus" className="input" defaultValue={order.shipmentStatus} />
                              <PendingButton className="btn btn-sm" pendingText="Saving…">Save milestones</PendingButton>
                            </form>
                          </details>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
                {mayQuote && orders.length < quotationDetails.length + 1 ? (
                  <details style={{ marginTop: 10 }}>
                    <summary className="small muted" style={{ cursor: "pointer" }}>Create an order</summary>
                    <form action={createOrderAction} className="grid grid-3" style={{ gap: 8, marginTop: 8, alignItems: "end" }}>
                      <input type="hidden" name="briefId" value={brief.id} />
                      <input type="hidden" name="returnTo" value={`/admin/briefs/${brief.id}`} />
                      <div className="field" style={{ marginBottom: 0 }}>
                        <label className="label" htmlFor="order-number">Order number</label>
                        <input id="order-number" name="orderNumber" className="input" placeholder={`ORD-${brief.reference}`} />
                      </div>
                      <div className="field" style={{ marginBottom: 0 }}>
                        <label className="label" htmlFor="order-quotation">From quotation</label>
                        <select id="order-quotation" name="quotationId" className="select" defaultValue="">
                          <option value="">No quotation link</option>
                          {quotations.filter((quotation) => quotation.status !== "DRAFT").map((quotation) => (
                            <option key={quotation.id} value={quotation.id}>{quotation.quotationNumber} ({quotation.status})</option>
                          ))}
                        </select>
                      </div>
                      <div><PendingButton className="btn btn-sm" pendingText="Creating…">Create order</PendingButton></div>
                    </form>
                  </details>
                ) : null}
              </div>

              <div style={{ borderTop: "1px solid var(--line)", paddingTop: 14 }}>
                <h3 style={{ fontSize: "1.02rem", marginBottom: 8 }}>Invoices &amp; payments</h3>
                {invoiceDetails.length === 0 ? (
                  <p className="small muted" style={{ margin: 0 }}>No invoice has been issued for this brief.</p>
                ) : (
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr><th>Invoice</th><th>Amount</th><th>Due</th><th>Status</th><th>Payments</th><th>Action</th></tr>
                      </thead>
                      <tbody>
                        {invoiceDetails.map(({ invoice, payments }) => (
                          <tr key={invoice.id}>
                            <td className="small num">{invoice.invoiceNumber}</td>
                            <td className="small num">{formatMoney(invoice.amount, invoice.currency)}</td>
                            <td className="small muted">{formatDate(invoice.dueDate)}</td>
                            <td className="small"><Badge tone={invoice.status === "PAID" ? "ok" : invoice.status === "VOID" ? "neutral" : "warn"}>{invoice.status}</Badge></td>
                            <td className="small muted">
                              {payments.length === 0 ? "—" : payments.map((payment) => (
                                <div key={payment.id}>{formatMoney(payment.amount, payment.currency)} · {payment.method} · {payment.reference}</div>
                              ))}
                            </td>
                            <td className="small">
                              {invoice.status === "ISSUED" && mayPay ? (
                                <details>
                                  <summary className="small muted" style={{ cursor: "pointer" }}>Mark paid</summary>
                                  <form action={markInvoicePaidAction} className="stack" style={{ gap: 6, marginTop: 6, minWidth: 220 }}>
                                    <input type="hidden" name="invoiceId" value={invoice.id} />
                                    <input type="hidden" name="returnTo" value={`/admin/briefs/${brief.id}`} />
                                    <input name="amount" type="number" step="0.01" min="0.01" className="input" defaultValue={invoice.amount} required />
                                    <input name="method" className="input" defaultValue="BANK_TRANSFER" required />
                                    <input name="reference" className="input" placeholder="Transaction reference" required />
                                    <PendingButton pendingText="Recording…">Record payment</PendingButton>
                                  </form>
                                </details>
                              ) : (
                                <span className="muted">{invoice.paymentReference ?? "—"}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {mayInvoice ? (
                  <details style={{ marginTop: 10 }}>
                    <summary className="small muted" style={{ cursor: "pointer" }}>Issue an invoice</summary>
                    <form action={createInvoiceAction} className="grid grid-3" style={{ gap: 8, marginTop: 8, alignItems: "end" }}>
                      <input type="hidden" name="briefId" value={brief.id} />
                      <input type="hidden" name="returnTo" value={`/admin/briefs/${brief.id}`} />
                      <input name="invoiceNumber" className="input" placeholder={`INV-${brief.reference}`} required />
                      <input name="amount" type="number" step="0.01" min="0.01" className="input" placeholder="Amount" required />
                      <input name="currency" className="input" defaultValue="USD" maxLength={3} required />
                      <PendingButton className="btn btn-sm" pendingText="Issuing…">Issue invoice</PendingButton>
                    </form>
                  </details>
                ) : null}
              </div>
            </>
          ) : null}

          <div style={{ borderTop: mayCommercial || (!financeActive && isSuperAdmin) ? "1px solid var(--line)" : undefined, paddingTop: mayCommercial || (!financeActive && isSuperAdmin) ? 14 : 0 }}>
            <h3 style={{ fontSize: "1.02rem", marginBottom: 8 }}>Shared documents</h3>
            {documents.length === 0 ? (
              <p className="small muted" style={{ margin: 0 }}>No documents are attached to this brief.</p>
            ) : (
              <ul className="stack" style={{ listStyle: "none", padding: 0, margin: "0 0 8px" }}>
                {documents.map((document) => (
                  <li key={document.id} className="between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 6 }}>
                    <div className="small">
                      <a href={`/api/documents/${document.id}/download`}>{document.title}</a>
                      <span className="muted"> · {document.filename} · {formatDate(document.createdAt)}</span>
                    </div>
                    <Badge tone={document.customerVisible ? "ok" : "neutral"}>{document.customerVisible ? "Customer visible" : "Internal"}</Badge>
                  </li>
                ))}
              </ul>
            )}
            {mayDocument ? (
              <details style={{ marginTop: 8 }}>
                <summary className="small muted" style={{ cursor: "pointer" }}>Attach a document</summary>
                <form action={createDocumentAction} className="stack" style={{ gap: 8, marginTop: 8 }}>
                  <input type="hidden" name="briefId" value={brief.id} />
                  <input type="hidden" name="returnTo" value={`/admin/briefs/${brief.id}`} />
                  <div className="grid grid-3" style={{ gap: 8 }}>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="label" htmlFor="doc-title">Title</label>
                      <input id="doc-title" name="title" className="input" placeholder="Sample approval sheet" required />
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="label" htmlFor="doc-filename">Filename</label>
                      <input id="doc-filename" name="filename" className="input" placeholder="approval.txt" required />
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="label" htmlFor="doc-mime">MIME type</label>
                      <input id="doc-mime" name="mime" className="input" defaultValue="text/plain" />
                    </div>
                  </div>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label className="label" htmlFor="doc-content">Document text content</label>
                    <textarea id="doc-content" name="contentText" className="textarea" rows={3} placeholder="Text stored with this document record" />
                  </div>
                  <label className="row small" style={{ gap: 6 }}>
                    <input type="checkbox" name="customerVisible" /> Share with the customer portal
                  </label>
                  <div><PendingButton className="btn btn-sm" pendingText="Attaching…">Attach document</PendingButton></div>
                </form>
              </details>
            ) : null}
          </div>
        </div>
      </section>
    </>
  );
}
