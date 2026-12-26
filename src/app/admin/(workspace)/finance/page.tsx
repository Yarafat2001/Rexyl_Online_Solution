import { DismissibleNotice } from "@/components/dismissible-notice";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { config } from "@/lib/config";
import { getRepo } from "@/lib/repo-index";
import { can, canAccessFinance, canMarkInvoicePaid } from "@/domain/permissions";
import { Badge, InactiveModuleBanner, Stat } from "@/components/ui";
import { PendingButton } from "@/components/pending-button";
import { formatDate, formatMoney } from "@/lib/format";
import { noticeFrom } from "@/lib/notices";
import {
  createInvoiceAction,
  markInvoicePaidAction,
  updateOrderMilestonesAction,
} from "@/app/admin/actions";

export const metadata: Metadata = { title: "Finance & Commercial — Rexyl Admin", robots: { index: false, follow: false } };

export default async function FinancePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const staff = await requireStaff("/admin/finance");
  if (!canAccessFinance(staff.role)) {
    redirect(`/admin?notice=${encodeURIComponent("Finance is inactive and restricted to Super Admin (MD/CEO).")}`);
  }
  const notice = noticeFrom(await searchParams);
  const financeActive = config.flags.finance;
  const repo = await getRepo();

  const [quotations, orders, invoices, companies] = await Promise.all([
    repo.listQuotations({}),
    repo.listOrders({}),
    repo.listInvoices({}),
    repo.listCompanies(),
  ]);

  if (!financeActive) {
    return (
      <>
        <div className="desk-head">
          <div>
            <h1 style={{ marginBottom: 4 }}>Finance &amp; commercial</h1>
            <p className="muted" style={{ margin: 0 }}>
              Super Admin (MD/CEO) staging view. Finance and interconnected commercial billing modules are intentionally inactive until future activation.
            </p>
          </div>
          <div className="row">
            <Badge tone="brand">Super Admin only</Badge>
            <Badge tone="neutral" dot>Inactive</Badge>
          </div>
        </div>

        {notice ? (
          <DismissibleNotice message={notice.message} tone={notice.tone === "error" ? "error" : "ok"} style={{ marginBottom: 18 }} />
        ) : null}

        <div style={{ marginBottom: 22 }}>
          <InactiveModuleBanner
            title="Finance & interconnected commercial billing are currently inactive"
            summary="Invoicing, append-only payment confirmation, commercial quotation pricing, commercial order confirmation, and weighted pipeline forecasting are paused at both the UI and server-action layers. Set FINANCE_ENABLED=true when ready to activate."
            modules={[
              "Invoices & Billing",
              "Append-only Payments",
              "Quotations & Pricing Revisions",
              "Commercial Orders",
              "Weighted Revenue Forecast",
            ]}
          />
        </div>

        <div className="stat-grid" style={{ marginBottom: 22 }}>
          <Stat label="Staged quotations" value={quotations.length} hint="Read-only historical count" />
          <Stat label="Staged orders" value={orders.length} hint="Read-only historical count" />
          <Stat label="Staged invoices" value={invoices.length} hint="No live billing active" />
          <Stat label="Activation flag" value="OFF" hint="FINANCE_ENABLED=false" />
        </div>

        <section className="card card-flat" aria-labelledby="finance-activation-guide">
          <h2 id="finance-activation-guide" style={{ fontSize: "1.05rem" }}>Module status &amp; access rules</h2>
          <ul className="stack small" style={{ margin: "10px 0 0", paddingLeft: 18, gap: 6 }}>
            <li><strong>Admin role:</strong> Cannot view this section, cannot see commercial monetary values, and is denied at the API/action layer.</li>
            <li><strong>Super Admin (MD/CEO):</strong> Retains visibility of this staged console and all confidential analytics, audit logs, and staff governance.</li>
            <li><strong>Future activation:</strong> Setting <code>FINANCE_ENABLED=true</code> immediately restores Invoices, Payments, Quotations, Commercial Orders, and Financial Forecasting without schema changes.</li>
          </ul>
        </section>
      </>
    );
  }

  const companyMap = new Map(companies.map((c) => [c.id, c.name]));
  const orderMap = new Map(orders.map((o) => [o.id, o]));
  const invoiceDetails = await Promise.all(
    invoices.map(async (invoice) => ({
      invoice,
      payments: await repo.listPayments(invoice.id),
      order: invoice.orderId ? (orderMap.get(invoice.orderId) ?? null) : null,
    })),
  );

  const mayQuote = can(staff.role, "quotation.write");
  const mayInvoice = can(staff.role, "invoice.manage");
  const mayPay = canMarkInvoicePaid(staff.role);

  const issued = invoiceDetails.filter(({ invoice }) => invoice.status === "ISSUED");
  const paid = invoiceDetails.filter(({ invoice }) => invoice.status === "PAID");
  const approvedQuotes = quotations.filter((quotation) => quotation.status === "APPROVED");
  const openQuotes = quotations.filter((quotation) => quotation.status === "ISSUED" || quotation.status === "DRAFT");

  return (
    <>
      <div className="desk-head">
        <div>
          <h1 style={{ marginBottom: 4 }}>Finance &amp; commercial</h1>
          <p className="muted" style={{ margin: 0 }}>
            Quotations, orders, invoices and append-only payment records. Restricted to Super Admin (MD/CEO).
          </p>
        </div>
        <Badge tone="brand">Super Admin · Active</Badge>
      </div>

      {notice ? (
        <DismissibleNotice message={notice.message} tone={notice.tone === "error" ? "error" : "ok"} style={{ marginBottom: 18 }} />
      ) : null}

      <div className="stat-grid" style={{ marginBottom: 22 }}>
        <Stat label="Open quotations" value={openQuotes.length} hint="Issued or draft" />
        <Stat label="Approved quotations" value={approvedQuotes.length} hint="Immutable commercial terms" />
        <Stat label="Issued invoices" value={issued.length} hint="Awaiting payment" tone={issued.length ? "warn" : undefined} />
        <Stat label="Paid invoices" value={paid.length} hint="Payment recorded" tone="ok" />
      </div>

      <section className="card" aria-labelledby="finance-invoices" style={{ marginBottom: 22 }}>
        <div className="between" style={{ alignItems: "flex-start" }}>
          <div>
            <h2 id="finance-invoices" style={{ fontSize: "1.1rem", marginBottom: 2 }}>Invoices &amp; payments</h2>
            <p className="hint" style={{ margin: 0 }}>Payments are append-only. Only the Super Admin (MD/CEO) may mark an invoice as paid.</p>
          </div>
          <Badge tone="neutral">{invoiceDetails.length} invoices</Badge>
        </div>

        {invoiceDetails.length === 0 ? (
          <p className="small muted" style={{ marginTop: 12, marginBottom: 0 }}>No invoices have been issued yet.</p>
        ) : (
          <div className="table-wrap" style={{ marginTop: 14 }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Invoice</th><th>Company</th><th>Order</th><th>Amount</th><th>Due</th><th>Status</th><th>Payments</th><th>Action</th>
                </tr>
              </thead>
              <tbody>
                {invoiceDetails.map(({ invoice, payments, order }) => (
                  <tr key={invoice.id}>
                    <td className="small num">{invoice.invoiceNumber}</td>
                    <td className="small">{companyMap.get(invoice.companyId) ?? "—"}</td>
                    <td className="small">{order ? <Link href={order.briefId ? `/admin/briefs/${order.briefId}` : "/admin/finance"} className="num">{order.orderNumber}</Link> : "—"}</td>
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
                            <input type="hidden" name="returnTo" value="/admin/finance" />
                            <input name="amount" type="number" step="0.01" min="0.01" className="input" defaultValue={invoice.amount} aria-label="Payment amount" required />
                            <input name="method" className="input" defaultValue="BANK_TRANSFER" aria-label="Payment method" required />
                            <input name="reference" className="input" placeholder="Transaction reference" aria-label="Payment reference" required />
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
          <details style={{ marginTop: 14 }}>
            <summary className="small muted" style={{ cursor: "pointer" }}>Issue a new invoice</summary>
            <form action={createInvoiceAction} className="grid grid-3" style={{ gap: 10, marginTop: 10, alignItems: "end" }}>
              <input type="hidden" name="returnTo" value="/admin/finance" />
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="fin-inv-number">Invoice number</label>
                <input id="fin-inv-number" name="invoiceNumber" className="input" placeholder="INV-2026-001" required />
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="fin-inv-company">Company</label>
                <select id="fin-inv-company" name="companyId" className="select" defaultValue="">
                  <option value="">Select company</option>
                  {companies.map((company) => (
                    <option key={company.id} value={company.id}>{company.name}</option>
                  ))}
                </select>
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="fin-inv-order">Order (optional)</label>
                <select id="fin-inv-order" name="orderId" className="select" defaultValue="">
                  <option value="">No order link</option>
                  {orders.map((order) => (
                    <option key={order.id} value={order.id}>{order.orderNumber}</option>
                  ))}
                </select>
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="fin-inv-amount">Amount</label>
                <input id="fin-inv-amount" name="amount" type="number" step="0.01" min="0.01" className="input" required />
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="fin-inv-currency">Currency</label>
                <input id="fin-inv-currency" name="currency" className="input" defaultValue="USD" maxLength={3} required />
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="fin-inv-due">Due date</label>
                <input id="fin-inv-due" name="dueDate" type="date" className="input" />
              </div>
              <div><PendingButton pendingText="Issuing…">Issue invoice</PendingButton></div>
            </form>
          </details>
        ) : null}
      </section>

      <section className="card" aria-labelledby="finance-orders" style={{ marginBottom: 22 }}>
        <h2 id="finance-orders" style={{ fontSize: "1.1rem" }}>Orders</h2>
        {orders.length === 0 ? (
          <p className="small muted" style={{ margin: 0 }}>No orders yet.</p>
        ) : (
          <div className="table-wrap" style={{ marginTop: 12 }}>
            <table className="table">
              <thead>
                <tr><th>Order</th><th>Company</th><th>Status</th><th>Production</th><th>Shipment</th><th>Updated</th><th>Milestones</th></tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td className="small num">{order.orderNumber}</td>
                    <td className="small">{companyMap.get(order.companyId) ?? "—"}</td>
                    <td className="small"><Badge tone={order.status === "DELIVERED" ? "ok" : order.status === "CANCELLED" ? "danger" : "info"}>{order.status}</Badge></td>
                    <td className="small">{order.productionStage}</td>
                    <td className="small">{order.shipmentStatus}</td>
                    <td className="small muted">{formatDate(order.updatedAt)}</td>
                    <td className="small">
                      {mayQuote ? (
                        <details>
                          <summary className="small muted" style={{ cursor: "pointer" }}>Update</summary>
                          <form action={updateOrderMilestonesAction} className="stack" style={{ gap: 6, marginTop: 6, minWidth: 220 }}>
                            <input type="hidden" name="orderId" value={order.id} />
                            <input type="hidden" name="returnTo" value="/admin/finance" />
                            <select name="status" className="select" defaultValue={order.status} aria-label="Order status">
                              {["CONFIRMED", "IN_PRODUCTION", "INSPECTION", "SHIPPED", "DELIVERED", "CANCELLED"].map((value) => (
                                <option key={value} value={value}>{value}</option>
                              ))}
                            </select>
                            <input name="productionStage" className="input" defaultValue={order.productionStage} aria-label="Production stage" />
                            <input name="sampleStatus" className="input" defaultValue={order.sampleStatus} aria-label="Sample status" />
                            <input name="inspectionStatus" className="input" defaultValue={order.inspectionStatus} aria-label="Inspection status" />
                            <input name="shipmentStatus" className="input" defaultValue={order.shipmentStatus} aria-label="Shipment status" />
                            <input name="carrier" className="input" defaultValue={order.carrier ?? ""} placeholder="Carrier" aria-label="Carrier" />
                            <input name="trackingNumber" className="input" defaultValue={order.trackingNumber ?? ""} placeholder="Tracking number" aria-label="Tracking number" />
                            <input name="estimatedDelivery" type="date" className="input" defaultValue={(order.estimatedDelivery ?? "").slice(0, 10)} aria-label="Estimated delivery" />
                            <PendingButton className="btn btn-sm" pendingText="Saving…">Save</PendingButton>
                          </form>
                        </details>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card" aria-labelledby="finance-quotes">
        <h2 id="finance-quotes" style={{ fontSize: "1.1rem" }}>Quotations</h2>
        {quotations.length === 0 ? (
          <p className="small muted" style={{ margin: 0 }}>No quotations have been issued yet.</p>
        ) : (
          <div className="table-wrap" style={{ marginTop: 12 }}>
            <table className="table">
              <thead>
                <tr><th>Quotation</th><th>Company</th><th>Revision</th><th>Status</th><th>Updated</th><th>Open</th></tr>
              </thead>
              <tbody>
                {quotations.map((quotation) => (
                  <tr key={quotation.id}>
                    <td className="small num">{quotation.quotationNumber}</td>
                    <td className="small">{companyMap.get(quotation.companyId) ?? "—"}</td>
                    <td className="small num">r{quotation.currentRevision}</td>
                    <td className="small"><Badge tone={quotation.status === "APPROVED" ? "ok" : quotation.status === "REJECTED" ? "danger" : quotation.status === "DRAFT" ? "neutral" : "warn"}>{quotation.status}</Badge></td>
                    <td className="small muted">{formatDate(quotation.updatedAt)}</td>
                    <td className="small"><Link href={`/admin/briefs/${quotation.briefId}`}>Brief →</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
