import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { BriefWizard, type BriefCategoryGroup } from "@/components/brief-wizard";
import { getPublicCatalogueSnapshot } from "@/lib/catalogue-public";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Start a sourcing brief — Rexyl Textile Ltd.",
  description:
    "Tell Rexyl what you want to make. Select one or multiple product categories, share rough quantities and timelines, and receive a reference number immediately.",
};

function mapDivisionToBriefCode(rootId: string): "KNITS" | "WOVEN" | "DENIM" | "SWEATERS" | "OTHER" {
  if (rootId === "cat-knits") return "KNITS";
  if (rootId === "cat-woven" || rootId === "cat-workwear") return "WOVEN";
  if (rootId === "cat-denim") return "DENIM";
  if (rootId === "cat-sweaters") return "SWEATERS";
  return "OTHER";
}

export default async function BriefPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const category = typeof params.category === "string" ? params.category : undefined;
  const notes = typeof params.notes === "string" ? params.notes : undefined;
  const fabric = typeof params.fabric === "string" ? params.fabric : undefined;
  const buyerType = typeof params.buyerType === "string" ? params.buyerType : undefined;
  const draft = typeof params.draft === "string" ? params.draft : undefined;

  const snap = getPublicCatalogueSnapshot();
  const divisions: BriefCategoryGroup[] = snap.categories
    .filter((c) => c.depth === 1)
    .map((root) => ({
      id: root.id,
      name: root.name,
      briefCode: mapDivisionToBriefCode(root.id),
      subcategories: snap.categories
        .filter((child) => child.parentId === root.id)
        .map((child) => ({
          id: child.id,
          name: child.name,
        })),
    }));

  return (
    <div className="public-home content-page-shell brief-page-shell">
      <SiteHeader />
      <main className="section brief-main" id="main">
        <div className="container">
          <div className="between brief-heading-row" style={{ marginBottom: 22, alignItems: "flex-start" }}>
            <div style={{ maxWidth: 680 }}>
              <p className="eyebrow" style={{ marginBottom: 6 }}>Sourcing brief</p>
              <h1 style={{ marginBottom: 6 }}>Tell us what you want to make.</h1>
              <p className="lede" style={{ marginBottom: 0 }}>
                Four short steps. Select one or multiple product categories, save &amp; resume anytime, and receive a tracked reference number immediately on submission.
              </p>
            </div>
            <div className="row">
              <Link href="/catalogue" className="btn btn-sm">Browse catalogue</Link>
              <Link href="/" className="btn btn-ghost btn-sm">Back to home</Link>
            </div>
          </div>
          <BriefWizard
            catalogueDivisions={divisions}
            initialCategory={category}
            initialNotes={notes}
            initialFabric={fabric}
            initialBuyerType={buyerType}
            initialToken={draft}
          />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
