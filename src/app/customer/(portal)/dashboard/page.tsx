import { DismissibleNotice } from "@/components/dismissible-notice";
import type { Metadata } from "next";
import Link from "next/link";
import { config } from "@/lib/config";
import { requireCustomer } from "@/lib/customer-auth";
import { getRepo } from "@/lib/repo-index";
import {
  customerBriefDtos,
  customerDocumentDtos,
  customerInvoiceDtos,
  customerMessageDtos,
  customerOrderDtos,
  customerQuotationDtos,
} from "@/lib/customer-data";
import { Badge, Stat } from "@/components/ui";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { noticeFrom } from "@/lib/notices";

export const metadata: Metadata = { title: "Customer dashboard — Rexyl", robots: { index: false } };

export default async function CustomerDashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const auth = await requireCustomer();
  const repo = await getRepo();
  const notice = noticeFrom(await searchParams);
  const financeActive = config.flags.finance;

  const [briefs, quotations, orders, invoices, messages, documents] = await Promise.all([
    customerBriefDtos(repo, auth),
    financeActive ? customerQuotationDtos(repo, auth) : Promise.resolve([]),
    financeActive ? customerOrderDtos(repo, auth) : Promise.resolve([]),
    financeActive ? customerInvoiceDtos(repo, auth) : Promise.resolve([]),
    customerMessageDtos(repo, auth),
    customerDocumentDtos(repo, auth),
  ]);

  const activeBriefs = briefs.filter((brief) => !["COMPLETED", "CLOSED", "WITHDRAWN"].includes(brief.status));
  const pendingQuotations = quotations.filter((quotation) => {
    const current = quotation.revisions.find((revision) => revision.revision === quotation.currentRevision);
    return quotation.status === "ISSUED" && current?.status === "ISSUED";
  });
  const outstanding = invoices.filter((invoice) => invoice.status === "ISSUED");
  const recentDeskMessages = messages.filter((message) => message.direction === "OUTBOUND").slice(0, 5);

  return (
    <>
      <div className="desk-head">
        <div>
          <h1 style={{ marginBottom: 4 }}>Welcome, {auth.customer.fullName.split(" ")[0]}</h1>
          <p className="muted" style={{ margin: 0 }}>
            {auth.memberships.map((membership) => membership.companyName).filter(Boolean).join(" · ") || "Your sourcing workspace"}
          </p>
        </div>
        <div className="row">
          <Link href="/customer/messages" className="btn btn-sm">Messages</Link>
          <Link href="/brief" className="btn btn-primary btn-sm">Start an inquiry</Link>
        </div>
      </div>

      {notice ? (
        <DismissibleNotice message={notice.message} tone={notice.tone === "error" ? "error" : "ok"} style={{ marginBottom: 18 }} />
      ) : null}

      <div className="stat-grid" style={{ marginBottom: 22 }}>
        <Stat label="Active briefs" value={activeBriefs.length} hint="In progress with the desk" />
        <Stat label="Total briefs" value={briefs.length} hint="Submitted by your company" />
        <Stat label="Desk messages" value={recentDeskMessages.length} hint="Written updates from Rexyl" />
        {financeActive ? (
          <>
            <Stat label="Quotations to review" value={pendingQuotations.length} hint="Awaiting your approval" tone={pendingQuotations.length ? "warn" : undefined} />
            <Stat label="Orders" value={orders.length} hint="Confirmed production" />
            <Stat label="Outstanding invoices" value={outstanding.length} hint="Issued and unpaid" tone={outstanding.length ? "warn" : undefined} />
          </>
        ) : (
          <Stat label="Shared documents" value={documents.length} hint="Files shared by the desk" />
        )}
      </div>

      <div className="grid grid-2">
        <section className="card" aria-labelledby="dash-briefs">
          <div className="between">
            <h2 id="dash-briefs" style={{ fontSize: "1.1rem", marginBottom: 0 }}>Recent briefs</h2>
            <Link href="/customer/briefs" className="small">View all →</Link>
          </div>
          {briefs.length === 0 ? (
            <p className="small muted" style={{ marginTop: 12 }}>No briefs yet. Start an inquiry and the desk will respond in writing.</p>
          ) : (
            <ul className="stack" style={{ listStyle: "none", padding: 0, margin: "12px 0 0" }}>
              {briefs.slice(0, 5).map((brief) => (
                <li key={brief.id} className="between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
                  <div>
                    <Link href={`/customer/briefs/${brief.id}`} className="num" style={{ fontWeight: 700 }}>{brief.reference}</Link>
                    <div className="small muted">{brief.categoryLabel} · {brief.quantityLabel}</div>
                  </div>
                  <Badge tone={brief.status === "NEEDS_INFO" ? "warn" : "info"}>{brief.statusLabel}</Badge>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card" aria-labelledby="dash-messages">
          <div className="between">
            <h2 id="dash-messages" style={{ fontSize: "1.1rem", marginBottom: 0 }}>Recent desk messages</h2>
            <Link href="/customer/messages" className="small">All messages →</Link>
          </div>
          {recentDeskMessages.length === 0 ? (
            <p className="small muted" style={{ marginTop: 12 }}>No messages from the desk yet.</p>
          ) : (
            <ul className="stack" style={{ listStyle: "none", padding: 0, margin: "12px 0 0" }}>
              {recentDeskMessages.map((message) => (
                <li key={message.id} style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
                  <div className="between small muted">
                    <span>{message.briefReference}</span>
                    <span className="num">{formatDateTime(message.sentAt ?? message.createdAt)}</span>
                  </div>
                  <p className="small" style={{ margin: "2px 0 0" }}>{message.subject ?? message.bodyText.slice(0, 120)}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        {financeActive ? (
          <>
            <section className="card" aria-labelledby="dash-quotes">
              <div className="between">
                <h2 id="dash-quotes" style={{ fontSize: "1.1rem", marginBottom: 0 }}>Quotations</h2>
                <Link href="/customer/quotations" className="small">View all →</Link>
              </div>
              {quotations.length === 0 ? (
                <p className="small muted" style={{ marginTop: 12 }}>No quotations have been published yet.</p>
              ) : (
                <ul className="stack" style={{ listStyle: "none", padding: 0, margin: "12px 0 0" }}>
                  {quotations.slice(0, 5).map((quotation) => (
                    <li key={quotation.id} className="between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
                      <div>
                        <strong className="num">{quotation.quotationNumber}</strong>
                        <div className="small muted">{quotation.briefReference ?? "Brief"} · revision {quotation.currentRevision}</div>
                      </div>
                      <Badge tone={quotation.status === "APPROVED" ? "ok" : quotation.status === "REJECTED" ? "danger" : "warn"}>{quotation.status}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="card" aria-labelledby="dash-orders">
              <h2 id="dash-orders" style={{ fontSize: "1.1rem" }}>Orders &amp; delivery</h2>
              {orders.length === 0 ? (
                <p className="small muted">No confirmed orders yet.</p>
              ) : (
                <ul className="stack" style={{ listStyle: "none", padding: 0, margin: 0 }}>
                  {orders.slice(0, 4).map((order) => (
                    <li key={order.id} className="between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
                      <div>
                        <strong className="num">{order.orderNumber}</strong>
                        <div className="small muted">{order.productionStage} · {order.shipmentStatus}</div>
                      </div>
                      <Badge tone={order.status === "DELIVERED" ? "ok" : "info"}>{order.status}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        ) : null}
      </div>

      {financeActive ? (
        <section className="card" style={{ marginTop: 22 }}>
          <div className="between">
            <h2 style={{ fontSize: "1.1rem", marginBottom: 0 }}>Invoices</h2>
            <Link href="/customer/orders" className="small">Orders &amp; documents →</Link>
          </div>
          {invoices.length === 0 ? (
            <p className="small muted" style={{ marginTop: 12 }}>No invoices have been issued.</p>
          ) : (
            <div className="table-wrap" style={{ marginTop: 12 }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Invoice</th><th>Issued</th><th>Due</th><th>Amount</th><th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((invoice) => (
                    <tr key={invoice.id}>
                      <td className="small num">{invoice.invoiceNumber}</td>
                      <td className="small muted">{formatDate(invoice.issuedAt)}</td>
                      <td className="small muted">{formatDate(invoice.dueDate)}</td>
                      <td className="small num">{formatMoney(invoice.amount, invoice.currency)}</td>
                      <td className="small"><Badge tone={invoice.status === "PAID" ? "ok" : "warn"}>{invoice.status}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}
    </>
  );
}
