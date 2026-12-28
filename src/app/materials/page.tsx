import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { ContentPage } from "@/components/content-page";
import { JsonLd } from "@/components/json-ld";
import { breadcrumbSchema, buildPageMetadata, webPageSchema } from "@/lib/seo";

export const dynamic = "force-dynamic";

const materialsTitle = "Materials";
const materialsDescription =
  "Imported fabrics and raw materials coordinated with apparel production in Bangladesh.";

export const metadata: Metadata = buildPageMetadata({
  title: materialsTitle,
  description: materialsDescription,
  path: "/materials",
});

export default function MaterialsPage() {
  return (
    <>
      <JsonLd
        data={[
          webPageSchema({
            name: materialsTitle,
            description: materialsDescription,
            path: "/materials",
          }),
          breadcrumbSchema([
            { name: "Home", path: "/" },
            { name: materialsTitle, path: "/materials" },
          ]),
        ]}
      />
      <ContentPage
        eyebrow="Materials"
        title="Imported fabrics and raw materials, coordinated with your order."
        lede="If your requirement depends on fabric or raw material sourced outside Bangladesh, we coordinate that alongside your manufacturing partner. Availability, options and cost depend on your specification and are confirmed after the brief is reviewed."
      >
      <figure className="content-editorial-photo">
        <Image
          src="/images/hero-atelier.webp"
          alt="Folded textile samples arranged on a worktable"
          width={928}
          height={1152}
          sizes="(max-width: 640px) 100vw, 1320px"
          loading="eager"
          fetchPriority="high"
        />
      </figure>
      <div className="grid grid-2" style={{ marginBottom: 24 }}>
        <section className="card card-accent">
          <h2 style={{ fontSize: "1.15rem" }}>Imported clothing fabrics</h2>
          <p className="small">
            Woven and knit fabrics sourced to your specification and coordinated with production. We confirm the fabric
            route — buyer-nominated, Rexyl-coordinated or still undecided — as part of the brief.
          </p>
        </section>
        <section className="card card-accent">
          <h2 style={{ fontSize: "1.15rem" }}>Imported raw materials</h2>
          <p className="small">
            Yarn, trims and components coordinated where the requirement depends on them. This is a coordination service;
            it is not a claim of ownership, stock or a fixed price list.
          </p>
        </section>
      </div>

      <h2>How the decision is made</h2>
      <ol className="small">
        <li><strong>Specify.</strong> Tell us the fabric or material, the reference if you have one, and whether you are nominating the supplier.</li>
        <li><strong>Check.</strong> We check availability and the practical route with the manufacturing partner. We do not confirm a price or lead time on this website.</li>
        <li><strong>Agree in writing.</strong> The costing basis and sampling plan record the fabric route so it is not re-litigated later.</li>
      </ol>

      <h2>What we will not claim</h2>
      <p>
        We do not claim a certification, a factory ownership, a capacity figure or a landed cost before the requirement is
        confirmed. Where a certification matters to your market, raise it in the brief and we will tell you what evidence
        the partner can provide — or that we cannot meet it.
      </p>

      <div className="callout">
        <strong style={{ display: "block", marginBottom: 4 }}>Fabric route field</strong>
        <p className="small" style={{ margin: 0 }}>
          The brief asks whether the buyer supplies fabric, Rexyl coordinates it, or it is undecided. That single answer
          changes who owns the risk and what the sampling plan needs to prove.
        </p>
      </div>

      <p style={{ marginTop: 18 }}>
        <Link href="/brief" className="btn btn-primary btn-sm">Discuss materials in your brief</Link>
        </p>
      </ContentPage>
    </>
  );
}
