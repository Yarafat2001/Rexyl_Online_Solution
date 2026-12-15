import type { Metadata } from "next";
import { ContentPage } from "@/components/content-page";
import { qualifyTiming } from "@/content/site";
import { site } from "@/content/site";

export const metadata: Metadata = {
  title: "How we communicate",
  description: "The Rexyl communication standard: what you provide, what we return, and how changes are handled.",
};

const qualify = qualifyTiming.primary.approved ? qualifyTiming.primary.value : qualifyTiming.fallback.value;

export default function HowWeCommunicatePage() {
  return (
    <ContentPage
      eyebrow="The communication standard"
      title="Six steps. Clear responsibilities. Defined timing."
      lede="Every sourcing conversation follows the same process. This page is the full standard: the responsibilities, the written outputs and what happens when something changes."
    >
      <div className="table-wrap" style={{ marginBottom: 24 }}>
        <table className="standard-table">
          <thead>
            <tr><th scope="col">Step</th><th scope="col">You</th><th scope="col">We</th><th scope="col">Timing</th></tr>
          </thead>
          <tbody>
            <tr><td><strong>1 · Introduce</strong></td><td>Name, company, country, market (2 minutes)</td><td>A reference number and a named contact</td><td>Immediate acknowledgment</td></tr>
            <tr><td><strong>2 · Define</strong></td><td>Complete the guided brief</td><td>A completeness check and only the missing questions</td><td>As you go</td></tr>
            <tr><td><strong>3 · Qualify</strong></td><td>Answer what we ask</td><td>A written decision: proceed, needs information, or decline with a reason</td><td>{qualify}</td></tr>
            <tr><td><strong>4 · Sample &amp; cost</strong></td><td>Approve the plan</td><td>Sampling plan and costing basis in writing</td><td>Agreed per brief</td></tr>
            <tr><td><strong>5 · Commit</strong></td><td>Confirm the order and terms</td><td>Confirmed order and production schedule</td><td>Agreed per brief</td></tr>
            <tr><td><strong>6 · Follow through</strong></td><td>Give timely approvals and feedback</td><td>Production updates, QC checkpoints, shipping documents</td><td>At agreed checkpoints</td></tr>
          </tbody>
        </table>
      </div>

      <h2>What we will not do online</h2>
      <p>
        We do not quote prices, confirm minimum order quantities or lead times, or claim certifications on this website.
        Those are confirmed in writing by a named person, after we understand your requirement. The assistant follows the
        same rule: it answers from approved information, cites the source, and refuses commercial terms.
      </p>

      <h2>How changes are handled</h2>
      <p>
        If a requirement changes, tell your named contact in writing. The brief is versioned, so the record shows what
        changed and when. A change to quantity, destination, specification or timeline may change the sampling plan, the
        costing basis or the response window; we will tell you which, rather than silently moving the date.
      </p>
      <p>
        If we need information we will say exactly what is missing and move the brief to <em>Needs information</em>. The
        response clock restarts when you reply. If we cannot help, we decline with a reason category and a written
        explanation — not silence.
      </p>

      <h2>Escalation</h2>
      <p>
        Your reference number is the escalation key. If a commitment is missed, reply to the thread or email{" "}
        <a href={`mailto:${site.email}`}>{site.email}</a> with the reference in the subject. The desk owner and a lead see
        the same record.
      </p>
      <p className="small muted">
        Response times are measured in Dhaka business hours: {site.hours}. Response windows are being reviewed by the
        Managing Director; until approved, the website states the aim rather than a contractual guarantee.
      </p>
    </ContentPage>
  );
}
