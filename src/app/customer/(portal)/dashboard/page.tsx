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
import { Badge, EmptyState, Stat } from "@/components/ui";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { noticeFrom } from "@/lib/notices";

export const metadata: Metadata = { title: "Customer dashboard — Rexyl", robots: { index: false } };

function BriefIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 3h9l4 4v14H6z" />
      <path d="M15 3v4h4M9 12h7M9 16h5" />
    </svg>
  );
}

function MessageIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 6h16v10H9l-5 4V6Z" />
      <path d="M8 10h8M8 13h5" />
    </svg>
  );
}

const ONBOARDING_STEPS = [
  { title: "Share your requirement", body: "Category, quantity, destination, timeline and any tech pack." },
  { title: "Rexyl reviews & sources", body: "Your coordinator checks feasibility and comes back with questions or options." },
  { title: "Quotation & updates", body: "Follow pricing, samples and progress in one written record." },
] as const;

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
  const outboundMessages = messages.filter((message) => message.direction === "OUTBOUND");
  const recentDeskMessages = outboundMessages.slice(0, 5);
  const showRecentGrid = briefs.length > 0 || recentDeskMessages.length > 0;

  return (
    <>
      <div className="desk-head">
        <div>
          <p className="eyebrow" style={{ marginBottom: 4 }}>Buyer workspace</p>
          <h1 style={{ marginBottom: 4 }}>Welcome, {auth.customer.fullName.split(" ")[0]}</h1>
          <p className="muted" style={{ margin: 0 }}>
            {auth.memberships.map((membership) => membership.companyName).filter(Boolean).join(" · ") || "Your sourcing workspace"}
          </p>
        </div>
        <div className="row">
          <Link href="/customer/messages" className="btn btn-sm">Messages</Link>
          {briefs.length > 0 ? (
            <Link href="/brief" className="btn btn-primary btn-sm">Start a sourcing brief</Link>
          ) : null}
        </div>
      </div>

      {notice ? (
        <DismissibleNotice message={notice.message} tone={notice.tone === "error" ? "error" : "ok"} style={{ marginBottom: 18 }} />
      ) : null}

      {briefs.length === 0 ? (
        <section className="cp-onboard" aria-labelledby="cp-onboard-title">
          <div>
            <p className="eyebrow">Getting started</p>
            <h2 id="cp-onboard-title">Start your first sourcing brief</h2>
            <p>
              Tell us what you need to source. Your Rexyl coordinator reviews the requirement and replies in writing — every update stays in this workspace.
            </p>
            <div className="row">
              <Link href="/brief" className="btn btn-primary">Start a sourcing brief</Link>
              <Link href="/catalogue" className="btn cp-onboard-secondary">Browse the catalogue</Link>
            </div>
          </div>
          <ol className="cp-onboard-steps">
            {ONBOARDING_STEPS.map((step, index) => (
              <li key={step.title} className="cp-onboard-step">
                <span className="cp-step-num" aria-hidden="true">{index + 1}</span>
                <div>
                  <strong>{step.title}</strong>
                  <span>{step.body}</span>
                </div>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <div className="stat-grid cp-stat-grid" style={{ marginBottom: 22 }}>
        <Stat label="Active briefs" value={activeBriefs.length} hint="In progress with the desk" href="/customer/briefs" />
        <Stat label="Total briefs" value={briefs.length} hint="Submitted by your company" href="/customer/briefs" />
        <Stat label="Desk messages" value={outboundMessages.length} hint="Written updates from Rexyl" href="/customer/messages" />
        {financeActive ? (
          <>
            <Stat label="Quotations to review" value={pendingQuotations.length} hint="Awaiting your approval" tone={pendingQuotations.length ? "warn" : undefined} href="/customer/quotations" />
            <Stat label="Orders" value={orders.length} hint="Confirmed production" href="/customer/orders" />
            <Stat label="Outstanding invoices" value={outstanding.length} hint="Issued and unpaid" tone={outstanding.length ? "warn" : undefined} href="/customer/orders" />
          </>
        ) : (
          <Stat label="Shared documents" value={documents.length} hint="Files shared by the desk" href="/customer/orders" />
        )}
      </div>

      {showRecentGrid ? (
        <div className="grid grid-2 cp-dashboard-grid">
          <section className="card" aria-labelledby="dash-briefs">
            <div className="between">
              <h2 id="dash-briefs" style={{ fontSize: "1.1rem", marginBottom: 0 }}>Recent briefs</h2>
              <Link href="/customer/briefs" className="small">View all →</Link>
            </div>
            {briefs.length === 0 ? (
              <EmptyState
                icon={<BriefIcon />}
                title="No briefs yet"
                body="Start a sourcing brief and it will appear here with its latest status."
                action={<Link href="/brief" className="btn btn-primary btn-sm">Start a sourcing brief</Link>}
              />
            ) : (
              <ul className="cp-list">
                {briefs.slice(0, 5).map((brief) => (
                  <li key={brief.id} className="cp-list-row">
                    <Link href={`/customer/briefs/${brief.id}`} className="cp-list-main">
                      <span className="cp-list-title num">{brief.reference}</span>
                      <span className="small muted">{brief.categoryLabel} · {brief.quantityLabel}</span>
                    </Link>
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
              <EmptyState
                icon={<MessageIcon />}
                title="No messages from the desk yet"
                body="Replies and sourcing updates from your Rexyl coordinator will appear here. You can also start a conversation from any brief."
                action={<Link href="/customer/messages" className="btn btn-sm">Open messages</Link>}
              />
            ) : (
              <ul className="cp-list">
                {recentDeskMessages.map((message) => (
                  <li key={message.id} className="cp-list-row cp-list-row-stack">
                    <div className="between small muted cp-msg-meta">
                      <span>{message.briefReference}</span>
                      <span className="num">{formatDateTime(message.sentAt ?? message.createdAt)}</span>
                    </div>
                    {message.briefId ? (
                      <Link href={`/customer/messages?briefId=${message.briefId}`} className="cp-list-title">
                        {message.subject ?? message.bodyText.slice(0, 120)}
                      </Link>
                    ) : (
                      <span className="cp-list-title">{message.subject ?? message.bodyText.slice(0, 120)}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : null}

      {financeActive ? (
        <>
          <div className="grid grid-2 cp-dashboard-grid" style={{ marginTop: showRecentGrid ? 20 : 0 }}>
            <section className="card" aria-labelledby="dash-quotes">
              <div className="between">
                <h2 id="dash-quotes" style={{ fontSize: "1.1rem", marginBottom: 0 }}>Quotations</h2>
                <Link href="/customer/quotations" className="small">View all →</Link>
              </div>
              {quotations.length === 0 ? (
                <EmptyState
                  title="No quotations yet"
                  body="When your Rexyl coordinator issues a quotation for a brief, it will appear here for review."
                  action={<Link href="/customer/briefs" className="btn btn-sm">View briefs</Link>}
                />
              ) : (
                <ul className="cp-list">
                  {quotations.slice(0, 5).map((quotation) => (
                    <li key={quotation.id} className="cp-list-row">
                      <div>
                        <strong className="num cp-list-title">{quotation.quotationNumber}</strong>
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
                <EmptyState
                  title="No confirmed orders yet"
                  body="Once you approve a quotation, your order will be tracked here through production, inspection and shipment."
                />
              ) : (
                <ul className="cp-list">
                  {orders.slice(0, 4).map((order) => (
                    <li key={order.id} className="cp-list-row">
                      <div>
                        <strong className="num cp-list-title">{order.orderNumber}</strong>
                        <div className="small muted">{order.productionStage} · {order.shipmentStatus}</div>
                      </div>
                      <Badge tone={order.status === "DELIVERED" ? "ok" : "info"}>{order.status}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className="card" style={{ marginTop: 20 }}>
            <div className="between">
              <h2 style={{ fontSize: "1.1rem", marginBottom: 0 }}>Invoices</h2>
              <Link href="/customer/orders" className="small">Orders &amp; documents →</Link>
            </div>
            {invoices.length === 0 ? (
              <EmptyState
                title="No invoices have been issued"
                body="Issued invoices and payment records will be available here when your order progresses."
              />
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
        </>
      ) : null}
    </>
  );
}
