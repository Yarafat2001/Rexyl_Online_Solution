import { DismissibleNotice } from "@/components/dismissible-notice";
import type { Metadata } from "next";
import Link from "next/link";
import { config } from "@/lib/config";
import { requireCustomer } from "@/lib/customer-auth";
import { getRepo } from "@/lib/repo-index";
import { customerDocumentDtos, customerInvoiceDtos, customerOrderDtos } from "@/lib/customer-data";
import { Badge, Callout, EmptyState } from "@/components/ui";
import { formatDate, formatMoney } from "@/lib/format";
import { noticeFrom } from "@/lib/notices";

export const metadata: Metadata = { title: "Documents & orders — Rexyl Customer Portal", robots: { index: false } };

function OrderIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7.5 12 3l8 4.5V16L12 21l-8-5V7.5Z" />
      <path d="M4 7.5 12 12l8-4.5M12 12v9" />
    </svg>
  );
}

function DocIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 3h9l4 4v14H6z" />
      <path d="M15 3v4h4M9 12h7M9 16h5" />
    </svg>
  );
}

function InvoiceIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" />
      <path d="M9 8h6M9 12h6M9 16h3" />
    </svg>
  );
}

export default async function CustomerOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const auth = await requireCustomer("/customer/orders");
  const repo = await getRepo();
  const notice = noticeFrom(await searchParams);
  const financeActive = config.flags.finance;
  const [orders, invoices, documents] = await Promise.all([
    financeActive ? customerOrderDtos(repo, auth) : Promise.resolve([]),
    financeActive ? customerInvoiceDtos(repo, auth) : Promise.resolve([]),
    customerDocumentDtos(repo, auth),
  ]);

  return (
    <>
      <div className="desk-head">
        <div style={{ minWidth: 0 }}>
          <p className="eyebrow" style={{ marginBottom: 4 }}>Buyer workspace</p>
          <h1 style={{ marginBottom: 4 }}>{financeActive ? "Orders, invoices & documents" : "Shared documents"}</h1>
          <p className="muted" style={{ margin: 0 }}>
            {financeActive
              ? "Confirmed orders, issued invoices and shared documents for your company."
              : "Documents shared with your company by the Rexyl sourcing desk."}
          </p>
        </div>
        <Link href="/customer/messages" className="btn btn-sm">Message the desk</Link>
      </div>
      {notice ? (
        <DismissibleNotice message={notice.message} tone={notice.tone === "error" ? "error" : "ok"} style={{ marginBottom: 18 }} />
      ) : null}

      {!financeActive ? (
        <div style={{ marginBottom: 20 }}>
          <Callout tone="warn" title="Commercial orders & invoicing — coming in a future release">
            Order billing and invoice tracking are currently handled offline by your Rexyl coordinator and are staged for future portal activation.{" "}
            <Link href="/customer/messages">Message the desk</Link> for order or invoice status, or review shared documents below.
          </Callout>
        </div>
      ) : null}

      {financeActive ? (
        <>
          <section className="card" aria-labelledby="orders-heading" style={{ marginBottom: 20 }}>
            <div className="between">
              <h2 id="orders-heading" style={{ fontSize: "1.1rem", marginBottom: 0 }}>Orders</h2>
              <Link href="/customer/briefs" className="small">View briefs →</Link>
            </div>
            {orders.length === 0 ? (
              <EmptyState
                icon={<OrderIcon />}
                title="No confirmed orders yet"
                body="Once you approve a quotation, your order will be tracked here through production, inspection and shipment."
              />
            ) : (
              <div className="stack" style={{ marginTop: 12 }}>
                {orders.map((order) => (
                  <div key={order.id} className="card card-flat" style={{ padding: 14 }}>
                    <div className="between" style={{ alignItems: "flex-start" }}>
                      <div>
                        <strong className="num">{order.orderNumber}</strong>
                        <div className="small muted">
                          {order.briefReference ? `Brief ${order.briefReference}` : "Order"} · updated {formatDate(order.updatedAt)}
                        </div>
                      </div>
                      <Badge tone={order.status === "DELIVERED" ? "ok" : order.status === "CANCELLED" ? "danger" : "info"}>{order.status}</Badge>
                    </div>
                    <dl className="small" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "8px 14px", margin: "12px 0 0" }}>
                      <div><dt className="muted">Production</dt><dd style={{ margin: 0 }}>{order.productionStage}</dd></div>
                      <div><dt className="muted">Sample</dt><dd style={{ margin: 0 }}>{order.sampleStatus}</dd></div>
                      <div><dt className="muted">Inspection</dt><dd style={{ margin: 0 }}>{order.inspectionStatus}</dd></div>
                      <div><dt className="muted">Shipment</dt><dd style={{ margin: 0 }}>{order.shipmentStatus}</dd></div>
                      {order.carrier ? <div><dt className="muted">Carrier</dt><dd style={{ margin: 0 }}>{order.carrier}</dd></div> : null}
                      {order.trackingNumber ? <div><dt className="muted">Tracking</dt><dd className="num" style={{ margin: 0 }}>{order.trackingNumber}</dd></div> : null}
                      {order.estimatedDelivery ? <div><dt className="muted">Est. delivery</dt><dd style={{ margin: 0 }}>{formatDate(order.estimatedDelivery)}</dd></div> : null}
                    </dl>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card" aria-labelledby="invoices-heading" style={{ marginBottom: 20 }}>
            <h2 id="invoices-heading" style={{ fontSize: "1.1rem" }}>Invoices</h2>
            {invoices.length === 0 ? (
              <EmptyState
                icon={<InvoiceIcon />}
                title="No invoices have been issued"
                body="Issued invoices and payment records will be available here when your order progresses."
              />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr><th>Invoice</th><th>Order</th><th>Issued</th><th>Due</th><th>Amount</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {invoices.map((invoice) => (
                      <tr key={invoice.id}>
                        <td className="small num">{invoice.invoiceNumber}</td>
                        <td className="small muted">{invoice.orderNumber ?? "—"}</td>
                        <td className="small muted">{formatDate(invoice.issuedAt)}</td>
                        <td className="small muted">{formatDate(invoice.dueDate)}</td>
                        <td className="small num">{formatMoney(invoice.amount, invoice.currency)}</td>
                        <td className="small">
                          <Badge tone={invoice.status === "PAID" ? "ok" : invoice.status === "VOID" ? "neutral" : "warn"}>{invoice.status}</Badge>
                          {invoice.payments.length > 0 ? (
                            <div className="small muted" style={{ marginTop: 4 }}>
                              {invoice.payments.map((payment, i) => (
                                <div key={i}>{payment.method} · {payment.reference} · {formatMoney(payment.amount, payment.currency)}</div>
                              ))}
                            </div>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}

      <section className="card" aria-labelledby="docs-heading">
        <h2 id="docs-heading" style={{ fontSize: "1.1rem" }}>Shared documents</h2>
        {documents.length === 0 ? (
          <EmptyState
            icon={<DocIcon />}
            title="No documents shared yet"
            body="Contracts, tech packs, sample reports and inspection documents from your Rexyl coordinator will appear here."
            action={<Link href="/customer/messages" className="btn btn-sm">Ask the desk</Link>}
          />
        ) : (
          <ul className="stack" style={{ listStyle: "none", padding: 0, margin: "10px 0 0" }}>
            {documents.map((document) => (
              <li key={document.id} className="between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
                <div>
                  <a href={`/api/documents/${document.id}/download`}>{document.title}</a>
                  <div className="small muted">{document.filename} · {formatDate(document.createdAt)}</div>
                </div>
                <Link
                  href={
                    document.briefId
                      ? `/customer/briefs/${document.briefId}`
                      : document.orderId
                        ? "/customer/orders"
                        : "/customer/orders"
                  }
                  className="small muted"
                >
                  View record →
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
