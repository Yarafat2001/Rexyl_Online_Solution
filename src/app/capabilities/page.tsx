import type { Metadata } from "next";
import Link from "next/link";
import { ContentPage } from "@/components/content-page";

export const metadata: Metadata = {
  title: "Capabilities",
  description: "Knit, woven, denim and sweater sourcing from Bangladesh, coordinated by Rexyl.",
};

const CATEGORIES = [
  {
    code: "KNITS",
    name: "Knits",
    body: "Polos, tees, sweatshirts, hoodies and knit tops. We confirm the construction, fabric and decoration route during qualification rather than assuming a factory.",
    examples: ["Jersey and piqué", "Fleece and loopback", "Yarn-dyed stripes", "Print and embroidery"],
  },
  {
    code: "WOVEN",
    name: "Woven",
    body: "Shirts, trousers, chinos, jackets and overshirts. Woven programmes usually depend on fabric selection, so the fabric route is agreed early.",
    examples: ["Cotton and blends", "Twill and poplin", "Lined outerwear", "Garment dye and wash"],
  },
  {
    code: "DENIM",
    name: "Denim",
    body: "Jeans, jackets and washes. Wash development is treated as part of sampling, not an afterthought, because it changes both hand-feel and timing.",
    examples: ["Rigid and stretch", "Stone and enzyme wash", "Laser and whiskering", "Recycled content"],
  },
  {
    code: "SWEATERS",
    name: "Sweaters",
    body: "Flat knit, jacquard and blends. Gauge, yarn and panel construction are confirmed in writing before sampling.",
    examples: ["Lambswool and merino", "Cotton and blends", "Jacquard panels", "Hand-flat and machine"],
  },
];

export default function CapabilitiesPage() {
  return (
    <ContentPage
      eyebrow="Capabilities"
      title="What we source, and how we confirm it."
      lede="Rexyl coordinates apparel sourcing from Bangladesh across four core categories. A category on this page means we can assess a requirement in it — not that a specific factory, capacity or certification is already committed."
    >
      <div className="grid grid-2" style={{ marginBottom: 24 }}>
        {CATEGORIES.map((category) => (
          <section className="card card-accent" key={category.code}>
            <h2 style={{ fontSize: "1.2rem" }}>{category.name}</h2>
            <p className="small">{category.body}</p>
            <ul className="small muted" style={{ paddingLeft: 18, marginBottom: 12 }}>
              {category.examples.map((example) => <li key={example}>{example}</li>)}
            </ul>
            <Link href={`/brief?category=${category.code}`} className="btn btn-sm">Start a {category.name.toLowerCase()} brief</Link>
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
