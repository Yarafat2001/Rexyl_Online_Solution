import type { Metadata } from "next";
import { ContentPage } from "@/components/content-page";
import { JsonLd } from "@/components/json-ld";
import { site } from "@/content/site";
import { breadcrumbSchema, buildPageMetadata, webPageSchema } from "@/lib/seo";

export const dynamic = "force-dynamic";

const termsTitle = "Website terms";
const termsDescription =
  "Terms for using the Rexyl Sourcing Desk website and submitting a sourcing brief.";

export const metadata: Metadata = buildPageMetadata({
  title: termsTitle,
  description: termsDescription,
  path: "/terms",
});

export default function TermsPage() {
  return (
    <>
      <JsonLd
        data={[
          webPageSchema({
            name: termsTitle,
            description: termsDescription,
            path: "/terms",
          }),
          breadcrumbSchema([
            { name: "Home", path: "/" },
            { name: termsTitle, path: "/terms" },
          ]),
        ]}
      />
      <ContentPage
        eyebrow="Terms"
        title="Website terms"
        lede="These terms govern use of this website and the sourcing desk. They do not create a supply contract, and nothing on this site is a price, MOQ, lead-time or certification commitment."
        cta={false}
      >
      <h2>1. Who we are</h2>
      <p>
        This website is operated by Rexyl Textile Limited, a sourcing company based in Bangladesh. Contact{" "}
        <a href={`mailto:${site.infoEmail}`}>{site.infoEmail}</a>.
      </p>

      <h2>2. No offer or commitment</h2>
      <p>
        Content on this website is information, not an offer. Submitting a brief starts a conversation. It does not create
        a contract, reserve capacity, or commit Rexyl or any manufacturing partner to supply goods. Prices, minimum order
        quantities, lead times, certifications and availability are confirmed only in a written response from an
        authorised person, after the requirement is understood.
      </p>

      <h2>3. Your responsibilities</h2>
      <ul>
        <li>Give accurate information and only submit data you are entitled to share.</li>
        <li>Do not use the site to send unlawful, misleading, infringing or malicious content.</li>
        <li>Do not attempt to access another buyer’s brief, probe the desk, or circumvent rate limits and access controls.</li>
        <li>Keep your signed status link private; anyone with the link can view that brief’s status.</li>
      </ul>

      <h2>4. Assistant</h2>
      <p>
        The assistant answers from approved Rexyl information and may be unavailable or wrong. It is not a human, does not
        give legal, commercial or compliance advice, and cannot create a commitment. Verify anything important with a named
        person before relying on it.
      </p>

      <h2>5. Intellectual property</h2>
      <p>
        The site, its text and design are owned by Rexyl or used with permission. You may read, print and share pages for
        your own sourcing evaluation. You may not republish them commercially or remove attribution without written
        permission. Product names and brands mentioned by buyers remain their owners’ property.
      </p>

      <h2>6. Third-party links and services</h2>
      <p>
        The site may link to third-party services. We are not responsible for their content or practices. Where a provider
        processes data for us, our <a href="/privacy">privacy notice</a> explains the role.
      </p>

      <h2>7. Availability</h2>
      <p>
        We aim to keep the site available but do not guarantee uninterrupted access. Maintenance, security events or
        provider failures may interrupt it. If the brief wizard is unavailable, email {site.email}.
      </p>

      <h2>8. Liability</h2>
      <p>
        To the extent permitted by law, Rexyl is not liable for indirect or consequential loss arising from use of this
        website or reliance on information that was not confirmed in writing. Nothing in these terms limits liability that
        cannot lawfully be limited, including for fraud or death or personal injury caused by negligence.
      </p>

      <h2>9. Governing law</h2>
      <p>
        These terms are governed by the laws of Bangladesh, and the courts of Bangladesh have jurisdiction, without
        affecting any mandatory consumer protection you may have where you live.
      </p>

      <h2>10. Changes</h2>
      <p className="small muted">
        We may update these terms; the version in force is the one published when you use the site. Material changes to
        brief handling will also be reflected in the privacy notice.
        </p>
      </ContentPage>
    </>
  );
}
