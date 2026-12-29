import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCustomer } from "@/lib/customer-auth";
import { getRepo } from "@/lib/repo-index";
import {
  customerDocumentDtos,
  getCustomerBrief,
  listCustomerDocuments,
  listCustomerOrders,
} from "@/lib/customer-data";
import { customerBriefView, customerDocumentView, customerMessageView, customerOrderView, customerQuotationView } from "@/domain/customer";
import { Badge, Callout } from "@/components/ui";
import { DismissibleNotice } from "@/components/dismissible-notice";
import { PendingButton } from "@/components/pending-button";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { noticeFrom } from "@/lib/notices";
import { approveQuotationAction, rejectQuotationAction, sendCustomerMessageAction } from "@/app/customer/actions";
import { signBriefToken } from "@/lib/auth";

export const metadata: Metadata = { title: "Brief — Rexyl Customer Portal", robots: { index: false } };

export default async function CustomerBriefPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const auth = await requireCustomer();
  const { id } = await params;
  const notice = noticeFrom(await searchParams);
  const repo = await getRepo();
  const brief = await getCustomerBrief(repo, auth, id);
  if (!brief) notFound();

  const draftToken = brief.stage === "DRAFT" ? await signBriefToken(brief.id) : null;
  const view = customerBriefView(brief);
  const [allQuotations, orders, documents, messages] = await Promise.all([
    repo.listQuotations({ briefId: brief.id }),
    listCustomerOrders(repo, auth),
    customerDocumentDtos(repo, auth, { briefId: brief.id }),
    repo.listMessages(brief.id),
  ]);
  const briefOrders = orders.filter((order) => order.briefId === brief.id);
  const quotations = allQuotations.filter((quotation) => quotation.status !== "DRAFT");
  const quotationViews = await Promise.all(
    quotations.map(async (quotation) => customerQuotationView(quotation, await repo.listQuotationRevisions(quotation.id), brief.reference)),
  );
  const visibleMessages = messages
    .map((message) => customerMessageView(message, brief.reference, brief.id))
    .filter((message): message is NonNullable<typeof message> => message !== null);

  return (
    <>
      <div className="between" style={{ alignItems: "flex-start", marginBottom: 18 }}>
        <div>
          <p className="eyebrow" style={{ marginBottom: 4 }}>Customer portal · Brief</p>
          <h1 className="num" style={{ marginBottom: 4 }}>{view.reference}</h1>
          <p className="muted" style={{ margin: 0 }}>{view.categoryLabel} · {view.quantityLabel} · submitted {formatDate(view.submittedAt ?? view.createdAt)}</p>
        </div>
        <div className="row">
          <Badge tone={view.status === "NEEDS_INFO" ? "warn" : "info"}>{view.statusLabel}</Badge>
          <Link href="/customer/briefs" className="btn btn-sm">Back to briefs</Link>
        </div>
      </div>

      {notice ? (
        <DismissibleNotice message={notice.message} tone={notice.tone === "error" ? "error" : "ok"} style={{ marginBottom: 18 }} />
      ) : null}
      {view.status === "NEEDS_INFO" ? (
        <div style={{ marginBottom: 18 }}>
          <Callout tone="warn" title="The desk needs something from you">
            Send a message below with the missing information, quoting {view.reference}.
          </Callout>
        </div>
      ) : null}
      {brief.stage === "DRAFT" && draftToken ? (
        <div style={{ marginBottom: 18 }}>
          <Callout tone="info" title="This brief is still a draft">
            <p style={{ margin: "0 0 12px" }}>
              Created from your portal message. Complete the category, quantity, destination and timeline so Rexyl can review your requirement and reply in writing.
            </p>
            <Link href={`/brief?draft=${encodeURIComponent(draftToken)}`} className="btn btn-primary btn-sm">
              Complete &amp; submit brief
            </Link>
          </Callout>
        </div>
      ) : null}

      <div className="desk-grid">
        <div className="stack">
          <section className="card card-accent" aria-labelledby="brief-requirements">
            <h2 id="brief-requirements" style={{ fontSize: "1.1rem" }}>Your requirement</h2>
            <dl className="small" style={{ display: "grid", gridTemplateColumns: "140px 1fr", gap: "7px 12px", margin: 0 }}>
              <dt className="muted">Category</dt><dd style={{ margin: 0 }}>{view.categoryLabel}</dd>
              <dt className="muted">Quantity</dt><dd style={{ margin: 0 }}>{view.quantityLabel}</dd>
              <dt className="muted">Destination</dt><dd style={{ margin: 0 }}>{view.destinationCountry ?? "—"}</dd>
              <dt className="muted">Timeline</dt><dd style={{ margin: 0 }}>{view.timelineLabel}</dd>
              <dt className="muted">Fabric sourcing</dt><dd style={{ margin: 0 }}>{view.fabricLabel}</dd>
              <dt className="muted">Buyer type</dt><dd style={{ margin: 0 }}>{view.buyerTypeLabel}</dd>
              <dt className="muted">Tech pack</dt><dd style={{ margin: 0 }}>{view.techPackReady === null ? "—" : view.techPackReady ? "Ready" : "Not ready"}</dd>
              <dt className="muted">Sample</dt><dd style={{ margin: 0 }}>{view.sampleRequired === null ? "—" : view.sampleRequired ? "Required" : "Not required"}</dd>
              <dt className="muted">Target price</dt><dd style={{ margin: 0 }}>{view.targetPrice ?? "—"}</dd>
              <dt className="muted">Coordinator</dt><dd style={{ margin: 0 }}>{view.coordinatorName ?? "Unassigned"}</dd>
            </dl>
            {view.notes ? (
              <>
                <hr style={{ margin: "14px 0" }} />
                <p className="small" style={{ whiteSpace: "pre-wrap", margin: 0 }}>{view.notes}</p>
              </>
            ) : null}
          </section>

          <section className="card" aria-labelledby="brief-quotations">
            <h2 id="brief-quotations" style={{ fontSize: "1.1rem" }}>Quotations</h2>
            {quotationViews.length === 0 ? (
              <p className="small muted">No quotation has been published for this brief yet.</p>
            ) : (
              <div className="stack">
                {quotationViews.map((quotation) => {
                  const current = quotation.revisions.find((revision) => revision.revision === quotation.currentRevision);
                  const canAct = quotation.status === "ISSUED" && current?.status === "ISSUED";
                  return (
                    <div key={quotation.id} className="card card-flat" style={{ padding: 16 }}>
                      <div className="between">
                        <div>
                          <strong className="num">{quotation.quotationNumber}</strong>
                          <div className="small muted">Revision {quotation.currentRevision} · {formatDate(quotation.updatedAt)}</div>
                        </div>
                        <Badge tone={quotation.status === "APPROVED" ? "ok" : quotation.status === "REJECTED" ? "danger" : "warn"}>{quotation.status}</Badge>
                      </div>
                      {current ? (
                        <>
                          <ul className="small" style={{ margin: "12px 0", paddingLeft: 18 }}>
                            {current.content.lineItems.map((item, index) => (
                              <li key={index}>
                                {item.description} — {item.quantity} {item.unit} × {formatMoney(item.unitPrice, current.currency)} = <strong className="num">{formatMoney(item.total, current.currency)}</strong>
                              </li>
                            ))}
                          </ul>
                          <dl className="small" style={{ display: "grid", gridTemplateColumns: "140px 1fr", gap: "5px 10px", margin: "0 0 12px" }}>
                            <dt className="muted">Subtotal</dt><dd className="num" style={{ margin: 0 }}>{formatMoney(current.content.subtotal, current.currency)}</dd>
                            <dt className="muted">Total</dt><dd className="num" style={{ margin: 0 }}><strong>{formatMoney(current.content.total, current.currency)}</strong></dd>
                            <dt className="muted">Lead time</dt><dd style={{ margin: 0 }}>{current.content.leadTime}</dd>
                            <dt className="muted">Payment terms</dt><dd style={{ margin: 0 }}>{current.content.paymentTerms}</dd>
                            <dt className="muted">Valid until</dt><dd style={{ margin: 0 }}>{formatDate(current.content.validityDate)}</dd>
                            {current.content.incoterms ? <><dt className="muted">Incoterms</dt><dd style={{ margin: 0 }}>{current.content.incoterms}</dd></> : null}
                            {current.approvedAt ? <><dt className="muted">Approved</dt><dd style={{ margin: 0 }}>{formatDateTime(current.approvedAt)}</dd></> : null}
                            {current.rejectionReason ? <><dt className="muted">Rejection reason</dt><dd style={{ margin: 0 }}>{current.rejectionReason}</dd></> : null}
                          </dl>
                          {canAct ? (
                            <div className="grid grid-2" style={{ gap: 12 }}>
                              <form action={approveQuotationAction} style={{ margin: 0 }}>
                                <input type="hidden" name="quotationId" value={quotation.id} />
                                <input type="hidden" name="revision" value={quotation.currentRevision} />
                                <PendingButton pendingText="Approving…">Approve this quotation</PendingButton>
                              </form>
                              <form action={rejectQuotationAction} style={{ margin: 0 }}>
                                <input type="hidden" name="quotationId" value={quotation.id} />
                                <input type="hidden" name="revision" value={quotation.currentRevision} />
                                <div className="field" style={{ marginBottom: 6 }}>
                                  <label className="label" htmlFor={`reject-${quotation.id}`}>Reason to reject</label>
                                  <input id={`reject-${quotation.id}`} name="reason" className="input" placeholder="e.g. price or lead time" required />
                                </div>
                                <PendingButton className="btn btn-sm" pendingText="Rejecting…">Reject</PendingButton>
                              </form>
                            </div>
                          ) : null}
                          {quotation.revisions.length > 1 ? (
                            <details style={{ marginTop: 10 }}>
                              <summary className="small muted" style={{ cursor: "pointer" }}>Revision history ({quotation.revisions.length})</summary>
                              <ul className="small muted" style={{ margin: "8px 0 0", paddingLeft: 18 }}>
                                {quotation.revisions.map((revision) => (
                                  <li key={revision.revision}>
                                    r{revision.revision} · {revision.status} · {formatDate(revision.createdAt)}
                                    {revision.approvedAt ? ` · approved ${formatDate(revision.approvedAt)}` : ""}
                                  </li>
                                ))}
                              </ul>
                            </details>
                          ) : null}
                        </>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="card" aria-labelledby="brief-messages">
            <h2 id="brief-messages" style={{ fontSize: "1.1rem" }}>Messages</h2>
            {visibleMessages.length === 0 ? (
              <p className="small muted">No messages yet. Write to the desk below.</p>
            ) : (
              <ul className="stack" style={{ listStyle: "none", padding: 0, margin: 0 }}>
                {visibleMessages.map((message) => (
                  <li key={message.id} className="card card-flat" style={{ padding: 14, borderTop: message.direction === "OUTBOUND" ? "3px solid var(--red)" : "3px solid var(--ink)" }}>
                    <div className="between small muted" style={{ marginBottom: 4 }}>
                      <span>{message.author}</span>
                      <span className="num">{formatDateTime(message.sentAt ?? message.createdAt)}</span>
                    </div>
                    {message.subject ? <p style={{ fontWeight: 600, marginBottom: 4 }}>{message.subject}</p> : null}
                    <p className="small" style={{ whiteSpace: "pre-wrap", margin: 0 }}>{message.bodyText}</p>
                  </li>
                ))}
              </ul>
            )}
            <form action={sendCustomerMessageAction} className="stack" style={{ gap: 10, marginTop: 14, paddingTop: 14, borderTop: "1px solid var(--line)" }}>
              <input type="hidden" name="briefId" value={brief.id} />
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="customer-message-subject">Subject</label>
                <input id="customer-message-subject" name="subject" className="input" placeholder={`Question about ${brief.reference}`} />
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="customer-message-body">Message</label>
                <textarea id="customer-message-body" name="body" className="textarea" rows={4} minLength={10} required />
              </div>
              <PendingButton pendingText="Sending…">Send message</PendingButton>
            </form>
          </section>
        </div>

        <aside className="stack">
          <div className="card card-ink-top">
            <h2 style={{ fontSize: "1.05rem" }}>Status</h2>
            <p className="small">Current status: <strong>{view.statusLabel}</strong></p>
            <p className="small muted">Last update {formatDateTime(view.updatedAt)}</p>
            <p className="hint">Customer-visible updates only. Internal notes and supplier information are never shown here.</p>
          </div>
          <div className="card">
            <h2 style={{ fontSize: "1.05rem" }}>Orders</h2>
            {briefOrders.length === 0 ? (
              <p className="small muted">No confirmed order for this brief yet.</p>
            ) : (
              <ul className="stack" style={{ listStyle: "none", padding: 0, margin: 0 }}>
                {briefOrders.map((order) => {
                  const dto = customerOrderView(order, brief.reference);
                  return (
                    <li key={dto.id} className="small" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 6 }}>
                      <strong className="num">{dto.orderNumber}</strong> · {dto.status}
                      <div className="muted">{dto.productionStage} · {dto.shipmentStatus}</div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <div className="card">
            <h2 style={{ fontSize: "1.05rem" }}>Documents</h2>
            {documents.length === 0 ? (
              <p className="small muted">No shared documents yet.</p>
            ) : (
              <ul className="stack" style={{ listStyle: "none", padding: 0, margin: 0 }}>
                {documents.map((document) => (
                  <li key={document.id} className="small" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 6 }}>
                    <a href={`/api/documents/${document.id}/download`}>{document.title}</a>
                    <div className="muted">{document.filename} · {formatDate(document.createdAt)}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}
