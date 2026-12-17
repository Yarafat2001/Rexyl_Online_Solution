import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { BriefWizard } from "@/components/brief-wizard";

export const metadata: Metadata = {
  title: "Start a sourcing brief",
  description:
    "Tell Rexyl what you want to make. About four minutes, no account needed, and a reference number with a named contact when you submit.",
};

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

  return (
    <div className="public-home content-page-shell brief-page-shell">
      <SiteHeader />
      <main className="section brief-main" id="main">
        <div className="container">
          <div className="between brief-heading-row" style={{ marginBottom: 18, alignItems: "flex-start" }}>
            <div>
              <p className="eyebrow" style={{ marginBottom: 6 }}>Sourcing brief</p>
              <h1 style={{ marginBottom: 6 }}>Tell us what you want to make.</h1>
              <p className="lede" style={{ marginBottom: 0 }}>
                Four short steps. No account needed. You can save and resume, and you will get a reference number when you submit.
              </p>
            </div>
            <Link href="/" className="btn btn-sm">Back to home</Link>
          </div>
          <BriefWizard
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
