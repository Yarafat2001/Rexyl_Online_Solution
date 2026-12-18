import type { Metadata } from "next";
import Link from "next/link";
import { ContentPage } from "@/components/content-page";
import { AnalyticsPing } from "@/components/analytics-ping";
import { categoryHref, getCategoryDetail } from "@/content/categories";
import { site } from "@/content/site";

export const metadata: Metadata = {
  title: "Capabilities",
  description: "Apparel sourcing from Bangladesh across core categories and additional product enquiries, coordinated by Rexyl.",
};

export default async function CapabilitiesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim().toLowerCase() : "";
  const cards = site.capabilities.cards.filter((category) =>
    !query ||
    `${category.name} ${category.examples} ${category.assessmentNotes} ${category.code}`.toLowerCase().includes(query),
  );
  const additionalCards = site.capabilities.additionalCards.filter((category) =>
    !query ||
    `${category.name} ${category.examples} ${category.assessmentNotes}`.toLowerCase().includes(query),
  );
  return (
    <ContentPage
      eyebrow="Capabilities"
      title="What we source, and how we confirm it."
      lede="Rexyl coordinates apparel sourcing from Bangladesh across four core categories. Additional product enquiries can also be submitted for review. A category means we can assess a requirement — not that a specific factory, capacity or certification is already committed."
    >
      <AnalyticsPing event="product_category_view" source="capabilities_page" />
      {query ? (
        <p className="small muted" role="status" style={{ marginBottom: 18 }}>
          Showing product results for <strong>{typeof params.q === "string" ? params.q : ""}</strong>.
        </p>
      ) : null}

      <div className="grid grid-2" style={{ marginBottom: 28 }}>
        {cards.map((category) => {
          const detail = getCategoryDetail(category.code.toLowerCase());
          return (
            <section className="cap-card" key={category.code}>
              <img src={category.image} alt={category.imageAlt} style={{ aspectRatio: "16 / 10" }} />
              <div className="cap-card-body">
                <h2 style={{ fontSize: "1.25rem", marginBottom: 4 }}>{category.name}</h2>
                <p className="small muted" style={{ marginBottom: 6 }}>{category.examples}</p>
                <p className="small" style={{ marginBottom: 14 }}>{category.assessmentNotes}</p>
                <div className="cap-card-actions">
                  {detail ? (
                    <Link href={categoryHref(detail)} className="btn btn-primary btn-sm">
                      Explore {category.name.toLowerCase()}
                    </Link>
                  ) : null}
                  <Link href={`/brief?category=${category.code}`} className="btn btn-sm">
                    Start a brief
                  </Link>
                </div>
              </div>
            </section>
          );
        })}
      </div>

      <h2>Additional product enquiries</h2>
      <p className="small muted" style={{ maxWidth: "68ch", marginBottom: 18 }}>
        These requests are captured as Other / not sure in the brief. Product fit and any certification-related evidence are reviewed individually.
      </p>
      <div className="grid grid-2" style={{ marginBottom: 28 }}>
        {additionalCards.map((category) => {
          const detail = getCategoryDetail(category.id);
          return (
            <section className="cap-card" key={category.id}>
              <img src={category.image} alt={category.imageAlt} style={{ aspectRatio: "16 / 10" }} />
              <div className="cap-card-body">
                <h2 style={{ fontSize: "1.25rem", marginBottom: 4 }}>{category.name}</h2>
                <p className="small muted" style={{ marginBottom: 6 }}>{category.examples}</p>
                <p className="small" style={{ marginBottom: 14 }}>{category.assessmentNotes}</p>
                <div className="cap-card-actions">
                  {detail ? (
                    <Link href={categoryHref(detail)} className="btn btn-primary btn-sm">
                      Explore category
                    </Link>
                  ) : null}
                  <Link href="/brief?category=OTHER" className="btn btn-sm">
                    Start a brief
                  </Link>
                </div>
              </div>
            </section>
          );
        })}
      </div>

      <h2>Other requirements</h2>
      <p>
        Describe any other product or mixed programme in your own words; we will confirm whether it fits a partner’s
        capability during qualification, and say so if it does not.
      </p>

      <h2>What we do not claim here</h2>
      <p>
        We do not publish factory names, capacity figures, certification status or minimum order quantities on this
        website. Those depend on the specific requirement, the partner and the current audit status, and are confirmed in
        writing by a named person. This is a deliberate limit, not a missing page.
      </p>

      <h2>Materials</h2>
      <p>
        If your requirement depends on imported fabric or raw material, we coordinate that alongside the manufacturing
        partner. Read more about <Link href="/materials">materials</Link>.
      </p>
    </ContentPage>
  );
}
