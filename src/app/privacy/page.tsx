import type { Metadata } from "next";
import { ContentPage } from "@/components/content-page";
import { JsonLd } from "@/components/json-ld";
import { site } from "@/content/site";
import { breadcrumbSchema, buildPageMetadata, webPageSchema } from "@/lib/seo";

export const dynamic = "force-dynamic";

const privacyTitle = "Privacy notice";
const privacyDescription =
  "How Rexyl Textile Limited collects, uses and retains sourcing-brief and website data.";

export const metadata: Metadata = buildPageMetadata({
  title: privacyTitle,
  description: privacyDescription,
  path: "/privacy",
});

export default function PrivacyPage() {
  return (
    <>
      <JsonLd
        data={[
          webPageSchema({
            name: privacyTitle,
            description: privacyDescription,
            path: "/privacy",
          }),
          breadcrumbSchema([
            { name: "Home", path: "/" },
            { name: privacyTitle, path: "/privacy" },
          ]),
        ]}
      />
      <ContentPage
        eyebrow="Privacy"
        title="Privacy notice"
        lede="This notice explains what we collect when you use this website or submit a sourcing brief, why we hold it, how long we keep it, and how to exercise your rights. Version 2026-01."
        cta={false}
      >
      <h2>Who is responsible</h2>
      <p>
        Rexyl Textile Limited (“Rexyl”, “we”) is the controller of the personal data described here. Contact:{" "}
        <a href={`mailto:${site.infoEmail}`}>{site.infoEmail}</a>. The sourcing desk is reachable at{" "}
        <a href={`mailto:${site.email}`}>{site.email}</a>.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Brief data:</strong> your name, business email, optional phone and role, company name, country, website, and the product, quantity band, timeline, destination and notes you provide.</li>
        <li><strong>Consent records:</strong> which privacy and marketing choices you made, when, and the version of this notice you saw.</li>
        <li><strong>Correspondence:</strong> emails and messages exchanged with the desk about your brief.</li>
        <li><strong>Technical data:</strong> a hashed IP address and user-agent for security, rate limiting and audit. We do not store the raw IP with the brief.</li>
        <li><strong>Assistant data:</strong> the questions you ask the assistant and its answers, retained to improve grounded answers and to review fallbacks.</li>
      </ul>

      <h2>Why we use it</h2>
      <p>
        To respond to your inquiry and take steps at your request before a contract; to operate the sourcing desk and keep
        an auditable record of decisions; to protect the service against abuse; and — only if you opt in — to send
        occasional sourcing updates. We do not sell personal data, and we do not use brief content for advertising.
      </p>

      <h2>Who can see it</h2>
      <p>
        Rexyl staff with a need to know, under role-based access. Authorised manufacturing partners may receive the
        specification needed to assess or produce your requirement, but not your full contact record unless required to
        deliver the work. Service providers process data on our instructions: hosting and database, transactional email,
        and — where enabled — an AI provider for the assistant. Providers are bound by contract and are not permitted to
        use your data for their own purposes.
      </p>
      <p>
        If data is processed outside Bangladesh, we use appropriate safeguards and keep the transfer limited to what the
        service requires.
      </p>

      <h2>How long we keep it</h2>
      <p>
        Briefs and their correspondence are retained for the sourcing relationship and a reasonable follow-up period, then
        archived or deleted according to the retention schedule. Assistant transcripts are retained for a shorter review
        period. Audit and consent records are kept as long as needed to demonstrate compliance. When you ask for erasure,
        we remove or anonymise what we can and explain any record we must retain.
      </p>

      <h2>Cookies and local storage</h2>
      <p>
        The public site sets no advertising cookies. Staff sessions use a single httpOnly cookie. The brief wizard stores
        your draft link in your browser’s local storage so you can resume; clearing it removes the link from that browser,
        not the brief from our records. You can withdraw a brief from its status page.
      </p>

      <h2>Your rights</h2>
      <p>
        Subject to applicable law, you may request access, correction, deletion, restriction or portability, object to
        processing, and withdraw consent at any time. Withdrawing marketing consent does not affect the sourcing
        correspondence you asked for.
      </p>

      <h2 id="requests">How to make a request</h2>
      <p>
        Email <a href={`mailto:${site.infoEmail}?subject=Data%20request`}>{site.infoEmail}</a> with the subject “Data
        request” and your brief reference if you have one. We may ask for enough information to verify that the request is
        yours. We aim to acknowledge requests promptly and respond within the period required by law.
      </p>

      <h2>Security and complaints</h2>
      <p>
        Access is role-based, sessions are hashed, passwords use a slow verifier, and desk actions are audited. No system
        is perfect; if you believe your data has been mishandled, contact us first so we can investigate. You may also
        complain to the relevant data-protection authority.
      </p>

      <h2>Changes</h2>
      <p className="small muted">
        We will update this notice when our practice changes and record the version. This version is 2026-01 and applies to
        briefs submitted from 15 December 2026.
        </p>
      </ContentPage>
    </>
  );
}
