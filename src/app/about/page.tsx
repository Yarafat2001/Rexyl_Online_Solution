import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { ContentPage } from "@/components/content-page";
import { site } from "@/content/site";

export const metadata: Metadata = {
  title: "About Rexyl",
  description: "Rexyl Textile Limited is a Bangladesh-based apparel sourcing company coordinating buyers and manufacturing partners.",
};

export default function AboutPage() {
  return (
    <ContentPage
      eyebrow="About"
      title="A sourcing company, clear about its role."
      lede="Rexyl Textile Limited coordinates apparel sourcing from Bangladesh for buyers in the USA, Nordic Europe and the Middle East. Partner factories manufacture the goods. We do not own them, and we do not share their names without authorisation."
    >
      <figure className="content-editorial-photo">
        <Image
          src="/images/cat-woven.jpg"
          alt="Folded woven shirts and trousers displayed in a textile studio"
          width={896}
          height={1200}
          sizes="(max-width: 640px) 100vw, 1320px"
          loading="eager"
          fetchPriority="high"
        />
      </figure>
      <div className="grid grid-2" style={{ marginBottom: 24 }}>
        <section className="card">
          <h2 style={{ fontSize: "1.15rem" }}>What we do</h2>
          <p className="small">
            We turn a buyer requirement into a confirmed sourcing plan: understanding the product, identifying suitable
            manufacturing partners, coordinating materials where needed, aligning sampling and costing, and following
            production through agreed checkpoints.
          </p>
        </section>
        <section className="card">
          <h2 style={{ fontSize: "1.15rem" }}>What we do not do</h2>
          <p className="small">
            We are not a marketplace, a factory or a certification body. We do not publish prices, minimum order
            quantities, lead times or certification claims online. Those are confirmed in writing after the requirement is
            understood.
          </p>
        </section>
      </div>

      <h2>Markets and Dhaka office</h2>
      <p>
        Buyers come from {site.markets.join(", ")}. Led by Managing Director {site.director.name}, our sourcing desk works
        from {site.address} during {site.hours}. Messages are answered in writing, and every brief has a reference number
        and a named owner.
      </p>

      <h2>How to reach us</h2>
      <p>
        For a specific requirement, <Link href="/brief">start a sourcing brief</Link>. For a general question, email{" "}
        <a href={`mailto:${site.infoEmail}`}>{site.infoEmail}</a> or <a href={`mailto:${site.email}`}>{site.email}</a>, or
        call <a href={`tel:${site.phone.replace(/\s+/g, "")}`}>{site.phone}</a>.
      </p>

      <h2>Grounded information assistant</h2>
      <p>
        The message assistant on our homepage answers general questions strictly from approved Rexyl documentation, cites
        what it used, and says when it does not know. It is not the intake door: the sourcing brief is. No automated
        reply creates a commercial commitment.
      </p>
    </ContentPage>
  );
}
