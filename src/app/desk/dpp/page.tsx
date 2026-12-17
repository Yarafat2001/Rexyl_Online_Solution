import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, EmptyState } from "@/components/ui";
import { can } from "@/domain/permissions";
import { formatDateTime } from "@/lib/format";
import { requirePermission } from "@/lib/auth";
import { getRepo } from "@/lib/repo-index";

export const metadata: Metadata = {
  title: "Digital Product Passports — Rexyl Desk",
  robots: { index: false, follow: false },
};

export default async function DppDeskPage() {
  if (process.env.NEXT_PUBLIC_EXPERIMENT !== "1") notFound();
  const staff = await requirePermission("dpp.read", "/desk/dpp");
  const repo = await getRepo();
  const [passports, products] = await Promise.all([
    repo.listDppPassports(200),
    repo.listDppProducts(),
  ]);
  const canWrite = can(staff.role, "dpp.write");

  return (
    <div className="dpp-desk">
      <header className="desk-head dpp-desk-head">
        <div>
          <p className="eyebrow">Product data · batch level</p>
          <h1>Digital Product Passports</h1>
          <p className="muted">
            Manage product identifiers and batch records. Missing information remains unknown until supplied and reviewed.
          </p>
        </div>
        {canWrite ? <Link className="btn btn-primary" href="/desk/dpp/new">Create batch passport</Link> : null}
      </header>

      <div className="dpp-stat-grid" aria-label="Passport record counts">
        <div className="dpp-stat"><span>Products</span><strong>{products.length}</strong></div>
        <div className="dpp-stat"><span>Batch passports shown</span><strong>{passports.length}</strong></div>
        <div className="dpp-stat"><span>Drafts shown</span><strong>{passports.filter((item) => item.publicationStatus === "DRAFT").length}</strong></div>
        <div className="dpp-stat"><span>Published shown</span><strong>{passports.filter((item) => item.publicationStatus === "PUBLISHED").length}</strong></div>
      </div>

      <section className="card dpp-list-panel" aria-labelledby="dpp-list-title">
        <div className="between">
          <div>
            <h2 id="dpp-list-title">Batch records</h2>
            <p className="muted small">Latest records in the configured data store; the list is capped at 200.</p>
          </div>
        </div>
        {passports.length === 0 ? (
          <EmptyState
            title="No batch passports found"
            body={canWrite ? "Create a passport when you have a real product identifier and batch/lot record." : "No passport records are available to your account."}
            action={canWrite ? <Link className="btn btn-sm" href="/desk/dpp/new">Create batch passport</Link> : undefined}
          />
        ) : (
          <div className="table-wrap">
            <table className="table dpp-record-table">
              <thead>
                <tr>
                  <th scope="col">Product / style</th>
                  <th scope="col">GTIN</th>
                  <th scope="col">Batch / lot</th>
                  <th scope="col">Verification</th>
                  <th scope="col">Publication</th>
                  <th scope="col">Updated</th>
                  <th scope="col"><span className="sr-only">Open record</span></th>
                </tr>
              </thead>
              <tbody>
                {passports.map((passport) => (
                  <tr key={passport.id}>
                    <td>
                      <strong>{passport.product.productName || passport.product.styleCode || passport.product.sku || "Unnamed product"}</strong>
                      {passport.product.styleCode ? <span className="dpp-cell-subtitle">{passport.product.styleCode}</span> : null}
                    </td>
                    <td className="num">{passport.product.gtin}</td>
                    <td>{passport.batchLot}</td>
                    <td><Badge tone={passport.verificationStatus === "verified" ? "ok" : "neutral"}>{passport.verificationStatus}</Badge></td>
                    <td><Badge tone={passport.publicationStatus === "PUBLISHED" ? "info" : "neutral"}>{passport.publicationStatus}</Badge></td>
                    <td>{formatDateTime(passport.updatedAt)}</td>
                    <td><Link className="btn btn-sm" href={`/desk/dpp/${passport.id}`}>Open</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
