import type { Metadata } from "next";
import Link from "next/link";
import { ContentPage } from "@/components/content-page";
import { AnalyticsPing } from "@/components/analytics-ping";
import { site } from "@/content/site";

export const metadata: Metadata = {
  title: "Capabilities",
  description: "Knit, woven, denim and sweater sourcing from Bangladesh, coordinated by Rexyl.",
};

export default function CapabilitiesPage() {
  return (
    <ContentPage
      eyebrow="Capabilities"
      title="What we source, and how we confirm it."
      lede="Rexyl coordinates apparel sourcing from Bangladesh across four core categories. A category on this page means we can assess a requirement in it — not that a specific factory, capacity or certification is already committed."
    >
      <AnalyticsPing event="product_category_view" source="capabilities_page" />

      <div className="grid grid-2" style={{ marginBottom: 28 }}>
        {site.capabilities.cards.map((category) => (
          <section className="cap-card" key={category.code}>
            <img src={category.image} alt={category.imageAlt} style={{ aspectRatio: "16 / 10" }} />
            <div className="cap-card-body">
              <h2 style={{ fontSize: "1.25rem", marginBottom: 4 }}>{category.name}</h2>
              <p className="small muted" style={{ marginBottom: 6 }}>{category.examples}</p>
              <p className="small" style={{ marginBottom: 14 }}>{category.assessmentNotes}</p>
              <Link href={`/brief?category=${category.code}`} className="btn btn-primary btn-sm" style={{ alignSelf: "flex-start" }}>
                Start a {category.name.toLowerCase()} brief
              </Link>
            </div>
          </section>
        ))}
      </div>

      <h2>Other requirements</h2>
      <p>
        Workwear, uniforms and mixed programmes are handled as <strong>Other / not sure</strong> in the brief. Describe the
        product in your own words; we will confirm whether it fits a partner’s capability during qualification, and say so
        if it does not.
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
