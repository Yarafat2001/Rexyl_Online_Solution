import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DppCreateForm } from "@/components/dpp-create-form";
import { can } from "@/domain/permissions";
import { requirePermission } from "@/lib/auth";
import { auditDppChange } from "@/lib/dpp-api";
import { config } from "@/lib/config";
import { getRepo } from "@/lib/repo-index";

export const metadata: Metadata = {
  title: "Create a Batch Passport — Rexyl Desk",
  robots: { index: false, follow: false },
};

export default async function NewDppPassportPage() {
  if (process.env.NEXT_PUBLIC_EXPERIMENT !== "1") notFound();
  const staff = await requirePermission("dpp.write", "/desk/dpp/new");
  const repo = await getRepo();
  const products = await repo.listDppProducts();
  const canReadRestricted = can(staff.role, "dpp.restricted.read");
  const parties = canReadRestricted ? await repo.listDppParties() : [];
  if (canReadRestricted) {
    await auditDppChange({ repo, staff }, new Request(`${config.appUrl}/desk/dpp/new`), {
      action: "dpp.parties.restricted_read",
      entityType: "DPP_PARTY",
      after: { recordCount: parties.length },
    });
  }

  return (
    <div className="dpp-desk">
      <header className="desk-head dpp-desk-head">
        <div>
          <p className="eyebrow">Digital Product Passports</p>
          <h1>Create a batch passport</h1>
          <p className="muted">Use a real GTIN, product record and batch/lot identifier. No sample passport data is prefilled.</p>
        </div>
        <Link className="btn" href="/desk/dpp">Back to passports</Link>
      </header>
      <DppCreateForm
        products={products.map(({ id, gtin, sku, styleCode, productName }) => ({
          id, gtin, sku, styleCode, productName,
        }))}
        parties={parties.map(({ id, name, partyKind }) => ({ id, name, partyKind }))}
      />
    </div>
  );
}
