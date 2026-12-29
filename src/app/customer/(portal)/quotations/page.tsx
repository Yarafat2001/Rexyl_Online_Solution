import type { Metadata } from "next";
import Link from "next/link";
import { config } from "@/lib/config";
import { requireCustomer } from "@/lib/customer-auth";
import { getRepo } from "@/lib/repo-index";
import { customerQuotationDtos } from "@/lib/customer-data";
import { Badge, Callout, EmptyState } from "@/components/ui";
import { DismissibleNotice } from "@/components/dismissible-notice";
import { PendingButton } from "@/components/pending-button";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { noticeFrom } from "@/lib/notices";
import { approveQuotationAction, rejectQuotationAction } from "@/app/customer/actions";

export const metadata: Metadata = { title: "Quotations — Rexyl Customer Portal", robots: { index: false } };

function QuoteIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 5h16v14H4z" />
      <path d="M8 9h8M8 13h5M15 16h2" />
    </svg>
  );
}

export default async function CustomerQuotationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const auth = await requireCustomer("/customer/quotations");
  if (!config.flags.finance) {
    return (
      <>
        <div className="desk-head">
          <div style={{ minWidth: 0 }}>
            <p className="eyebrow" style={{ marginBottom: 4 }}>Buyer workspace</p>
            <h1 style={{ marginBottom: 4 }}>Quotations</h1>
            <p className="muted" style={{ margin: 0 }}>Online commercial quotations are staged for a future release.</p>
          </div>
          <Badge tone="neutral">Inactive</Badge>
        </div>
        <div className="card">
          <Callout tone="warn" title="Handled directly in writing">
            Pricing, quotations and commercial billing are currently coordinated directly by your Rexyl sourcing coordinator via email and brief messages.{" "}
            <Link href="/customer/messages">Message the desk</Link> or <Link href="/customer/briefs">review your briefs</Link> for the latest status. Online quotation approval will activate in a future release.
          </Callout>
          <div className="row" style={{ marginTop: 14 }}>
            <Link href="/customer/messages" className="btn btn-primary btn-sm">Message the desk</Link>
            <Link href="/customer/briefs" className="btn btn-sm">View my briefs</Link>
          </div>
        </div>
      </>
    );
  }
  const repo = await getRepo();
  const notice = noticeFrom(await searchParams);
  const quotations = await customerQuotationDtos(repo, auth);

  return (
    <>
      <div className="desk-head">
        <div style={{ minWidth: 0 }}>
          <p className="eyebrow" style={{ marginBottom: 4 }}>Buyer workspace</p>
          <h1 style={{ marginBottom: 4 }}>Quotations</h1>
          <p className="muted" style={{ margin: 0 }}>
            Review, approve or reject the quotations the desk has issued.
          </p>
        </div>
        <Link href="/customer/briefs" className="btn btn-sm">View my briefs</Link>
      </div>
      {notice ? (
        <DismissibleNotice message={notice.message} tone={notice.tone === "error" ? "error" : "ok"} style={{ marginBottom: 18 }} />
      ) : null}

      {quotations.length === 0 ? (
        <div className="card cp-empty-card">
          <EmptyState
            icon={<QuoteIcon />}
            title="No quotations yet"
            body="When your Rexyl coordinator issues a quotation for one of your briefs, it will appear here for you to review, approve or reject."
            action={<Link href="/customer/briefs" className="btn btn-sm">View my briefs</Link>}
          />
        </div>
      ) : (
        <div className="stack">
          {quotations.map((quotation) => {
            const current = quotation.revisions.find((revision) => revision.revision === quotation.currentRevision);
            const canAct = quotation.status === "ISSUED" && current?.status === "ISSUED";
            return (
              <section key={quotation.id} className="card" aria-labelledby={`q-${quotation.id}`}>
                <div className="between" style={{ alignItems: "flex-start" }}>
                  <div>
                    <h2 id={`q-${quotation.id}`} className="num" style={{ fontSize: "1.15rem", marginBottom: 2 }}>{quotation.quotationNumber}</h2>
                    <p className="small muted" style={{ margin: 0 }}>
                      {quotation.briefReference ? (
                        <>Brief <Link href={`/customer/briefs/${quotation.briefId}`} className="num">{quotation.briefReference}</Link> · </>
                      ) : null}
                      Revision {quotation.currentRevision} · issued {formatDate(quotation.createdAt)}
                    </p>
                  </div>
                  <Badge tone={quotation.status === "APPROVED" ? "ok" : quotation.status === "REJECTED" ? "danger" : "warn"}>
                    {quotation.status}
                  </Badge>
                </div>

                {current ? (
                  <>
                    <div className="table-wrap" style={{ marginTop: 12 }}>
                      <table className="table">
                        <thead>
                          <tr><th>Item</th><th>Qty</th><th>Unit price</th><th>Total</th></tr>
                        </thead>
                        <tbody>
                          {current.content.lineItems.map((item, index) => (
                            <tr key={index}>
                              <td className="small">{item.description}</td>
                              <td className="small">{item.quantity} {item.unit}</td>
                              <td className="small num">{formatMoney(item.unitPrice, current.currency)}</td>
                              <td className="small num">{formatMoney(item.total, current.currency)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <dl className="small" style={{ display: "grid", gridTemplateColumns: "140px 1fr", gap: "6px 12px", margin: "12px 0" }}>
                      <dt className="muted">Subtotal</dt><dd className="num" style={{ margin: 0 }}>{formatMoney(current.content.subtotal, current.currency)}</dd>
                      <dt className="muted">Total</dt><dd className="num" style={{ margin: 0 }}><strong>{formatMoney(current.content.total, current.currency)}</strong></dd>
                      <dt className="muted">Lead time</dt><dd style={{ margin: 0 }}>{current.content.leadTime}</dd>
                      <dt className="muted">Payment terms</dt><dd style={{ margin: 0 }}>{current.content.paymentTerms}</dd>
                      <dt className="muted">Valid until</dt><dd style={{ margin: 0 }}>{formatDate(current.content.validityDate)}</dd>
                      {current.content.incoterms ? <><dt className="muted">Incoterms</dt><dd style={{ margin: 0 }}>{current.content.incoterms}</dd></> : null}
                      {current.content.notes ? <><dt className="muted">Notes</dt><dd style={{ margin: 0 }}>{current.content.notes}</dd></> : null}
                      {current.approvedAt ? <><dt className="muted">Approved</dt><dd style={{ margin: 0 }}>{formatDateTime(current.approvedAt)}</dd></> : null}
                      {current.rejectionReason ? <><dt className="muted">Rejection reason</dt><dd style={{ margin: 0 }}>{current.rejectionReason}</dd></> : null}
                    </dl>

                    {canAct ? (
                      <div className="grid grid-2" style={{ gap: 12 }}>
                        <form action={approveQuotationAction} style={{ margin: 0 }}>
                          <input type="hidden" name="quotationId" value={quotation.id} />
                          <input type="hidden" name="revision" value={quotation.currentRevision} />
                          <PendingButton className="btn btn-primary" pendingText="Approving…">Approve this quotation</PendingButton>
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
                      <details style={{ marginTop: 12 }}>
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
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
