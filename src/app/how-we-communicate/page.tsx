import type { Metadata } from "next";
import { ContentPage } from "@/components/content-page";
import { CommunicationSteps } from "@/components/communication-steps";
import { site } from "@/content/site";

export const metadata: Metadata = {
  title: "How we communicate",
  description: "The Rexyl communication standard: what you provide, what we return, and how changes are handled.",
};

export default function HowWeCommunicatePage() {
  return (
    <ContentPage
      className="communication-page"
      eyebrow="The communication standard"
      title="Six steps. Clear responsibilities. Defined timing."
      lede="Every sourcing conversation follows the same process. This page is the full standard: the responsibilities, the written outputs and what happens when something changes."
      headerVariant="glass"
    >
      <CommunicationSteps />

      <div className="communication-page-copy">
        <div className="communication-policy-grid">
          <section className="communication-policy-block">
            <h2>What we will not do online</h2>
            <p>
              We do not quote prices, confirm minimum order quantities or lead times, or claim certifications on this
              website. Those are confirmed in writing by a named person, after we understand your requirement. The
              assistant follows the same rule: it answers from approved information, cites the source, and refuses
              commercial terms.
            </p>
          </section>

          <section className="communication-policy-block">
            <h2>How changes are handled</h2>
            <p>
              If a requirement changes, tell your named contact in writing. The brief is versioned, so the record
              shows what changed and when. A change to quantity, destination, specification or timeline may change the
              sampling plan, the costing basis or the response window; we will tell you which, rather than silently
              moving the date.
            </p>
            <p>
              If we need information we will say exactly what is missing and move the brief to{" "}
              <em>Needs information</em>. The response clock restarts when you reply. If we cannot help, we decline
              with a reason category and a written explanation — not silence.
            </p>
          </section>

          <section className="communication-policy-block">
            <h2>Escalation</h2>
            <p>
              Your reference number is the escalation key. If a commitment is missed, reply to the thread or email{" "}
              <a href={`mailto:${site.email}`}>{site.email}</a> with the reference in the subject. The desk owner and
              a lead see the same record.
            </p>
          </section>
        </div>

        <p className="communication-hours-note">
          Response times are measured in Dhaka business hours: {site.hours}. Response windows are being reviewed by the
          Managing Director; until approved, the website states the aim rather than a contractual guarantee.
        </p>
      </div>
    </ContentPage>
  );
}
