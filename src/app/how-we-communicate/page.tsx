import type { Metadata } from "next";
import { ContentPage } from "@/components/content-page";
import { JsonLd } from "@/components/json-ld";
import { WorkflowPreview } from "@/components/workflow-preview";
import { communicationSteps } from "@/content/communication-steps";
import { site } from "@/content/site";
import { breadcrumbSchema, buildPageMetadata, howToSchema, webPageSchema } from "@/lib/seo";

export const dynamic = "force-dynamic";

const communicationTitle = "How we communicate";
const communicationDescription =
  "A clear six-step sourcing workflow: what you share, what Rexyl does, and what you receive in writing at every stage.";

export const metadata: Metadata = buildPageMetadata({
  title: communicationTitle,
  description: communicationDescription,
  path: "/how-we-communicate",
});

function ShieldCheckIcon() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 3.5 19 6v5.2c0 4.2-2.8 7.2-7 9.3-4.2-2.1-7-5.1-7-9.3V6l7-2.5Z" />
      <path d="m8.7 12 2.3 2.3 4.4-4.6" />
    </svg>
  );
}

function ChangeIcon() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20 7v5h-5" />
      <path d="M4 17v-5h5" />
      <path d="M6.2 8.3A7 7 0 0 1 19 12" />
      <path d="M17.8 15.7A7 7 0 0 1 5 12" />
    </svg>
  );
}

function MessageIcon() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 5.5h16a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5h-8.5L7 20.5V17H4a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 4 5.5Z" />
      <path d="M8 10h8M8 13h5" />
    </svg>
  );
}

const promises = [
  {
    title: "No guesses online",
    copy: "Prices, minimum quantities, lead times and certifications are confirmed in writing by your named contact.",
    icon: <ShieldCheckIcon />,
  },
  {
    title: "Changes are never silent",
    copy: "If quantity, destination, specification or timing changes, we say what changed and what it affects.",
    icon: <ChangeIcon />,
  },
  {
    title: "Every inquiry gets an answer",
    copy: "If we need more information, we name it. If we cannot help, we explain why in writing.",
    icon: <MessageIcon />,
  },
];

export default function HowWeCommunicatePage() {
  return (
    <>
      <JsonLd
        data={[
          webPageSchema({
            name: communicationTitle,
            description: communicationDescription,
            path: "/how-we-communicate",
          }),
          howToSchema({
            name: "Rexyl sourcing communication workflow",
            description: communicationDescription,
            path: "/how-we-communicate",
            steps: communicationSteps.map((step) => ({
              name: step.title,
              text: `${step.summary} ${step.whatYouGet}.`,
            })),
          }),
          breadcrumbSchema([
            { name: "Home", path: "/" },
            { name: communicationTitle, path: "/how-we-communicate" },
          ]),
        ]}
      />
      <ContentPage
        className="communication-page"
        eyebrow="How we work"
        title="Six clear steps. One named contact. No guesswork."
        lede="See what you share, what we do, and what you get in writing."
        headerVariant="glass"
      >
        <WorkflowPreview />

      <section className="comm-promises" aria-labelledby="comm-promises-title">
        <div className="comm-section-head">
          <div>
            <p className="eyebrow">Our promises</p>
            <h2 id="comm-promises-title">What you can count on.</h2>
          </div>
        </div>

        <ul className="comm-promise-grid">
          {promises.map((promise) => (
            <li key={promise.title} className="comm-promise-card">
              <span className="comm-promise-mark" aria-hidden="true">
                {promise.icon}
              </span>
              <div>
                <h3>{promise.title}</h3>
                <p>{promise.copy}</p>
              </div>
            </li>
          ))}
        </ul>

        <div className="comm-help-strip">
          <p className="comm-help-copy">
            <strong>Need to escalate?</strong> Email{" "}
            <a href={`mailto:${site.email}`}>{site.email}</a> with your reference number in the subject.
          </p>
          <p className="comm-help-hours">
            Response times follow {site.hours.replace(" · ", ", ")}. Final response targets are confirmed in writing
            with your coordinator.
          </p>
        </div>
        </section>
      </ContentPage>
    </>
  );
}
