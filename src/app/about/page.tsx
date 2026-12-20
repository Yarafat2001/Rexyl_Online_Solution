import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { ContentPage } from "@/components/content-page";
import { site } from "@/content/site";

export const metadata: Metadata = {
  title: "About Rexyl",
  description: "Rexyl Textile Limited is a Bangladesh-based apparel sourcing company coordinating buyers and manufacturing partners.",
};

const principles = [
  {
    title: "One accountable contact",
    body: "Every brief receives a reference number and one named Rexyl owner, so you always know who is answering.",
  },
  {
    title: "Every step confirmed in writing",
    body: "Scope, sampling and commercial terms are documented clearly before they become commitments.",
  },
  {
    title: "No unverified claims online",
    body: "We publish process and product capability; prices, MOQs, lead times and certificates stay in written confirmation.",
  },
] as const;

function CompassIcon() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="8.5" />
      <path d="m15.4 8.6-2 4.8-4.8 2 2-4.8 4.8-2Z" />
    </svg>
  );
}

function BoundaryIcon() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="8.5" />
      <path d="m6.2 6.2 11.6 11.6" />
    </svg>
  );
}

function ContactIcon() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3.5" y="6" width="17" height="12" rx="2" />
      <path d="m4 7 8 6 8-6" />
    </svg>
  );
}

function AssistantIcon() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 5.5h14A1.5 1.5 0 0 1 20.5 7v8.5a1.5 1.5 0 0 1-1.5 1.5h-7.5L7 20.5V17H5a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 5 5.5Z" />
      <path d="M8 10h8M8 13h5" />
    </svg>
  );
}

function ArrowRightIcon() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 20 20"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3.5 10h12m-5-5 5 5-5 5" />
    </svg>
  );
}

export default function AboutPage() {
  return (
    <ContentPage
      className="about-page"
      eyebrow="About Rexyl"
      title="A sourcing company, clear about its role."
      lede="Rexyl Textile Limited coordinates apparel sourcing from Bangladesh for buyers in the USA, Nordic Europe and the Middle East. Partner factories manufacture the goods. We do not own them, and we do not share their names without authorisation."
      maxContentWidth={1240}
    >
      <div className="about-profile">
        <figure className="about-portrait">
          <Image
            src="/images/cat-woven.jpg"
            alt="Folded woven shirts and trousers displayed in a textile studio"
            fill
            sizes="(max-width: 1080px) 100vw, 44vw"
            loading="eager"
            fetchPriority="high"
          />
          <div className="about-portrait-badge" aria-hidden="true">
            <strong>06</strong>
            <span>
              documented
              <br />
              brief stages
            </span>
          </div>
          <figcaption>
            <span className="about-portrait-kicker">Rexyl Sourcing Desk</span>
            <strong>Dhaka, Bangladesh</strong>
            <span>{site.hours.replace(" · ", ", ")}</span>
          </figcaption>
        </figure>

        <div className="about-role-stack">
          <section className="about-role-card about-role-do" aria-labelledby="about-do-title">
            <div className="about-role-top">
              <span className="about-role-index">01</span>
              <span className="about-role-icon" aria-hidden="true">
                <CompassIcon />
              </span>
            </div>
            <h2 id="about-do-title">What we do</h2>
            <p>
              We turn a buyer requirement into a confirmed sourcing plan: understanding the product, identifying suitable
              manufacturing partners, coordinating materials where needed, aligning sampling and costing, and following
              production through agreed checkpoints.
            </p>
          </section>

          <section className="about-role-card about-role-dont" aria-labelledby="about-dont-title">
            <div className="about-role-top">
              <span className="about-role-index">02</span>
              <span className="about-role-icon" aria-hidden="true">
                <BoundaryIcon />
              </span>
            </div>
            <h2 id="about-dont-title">What we do not do</h2>
            <p>
              We are not a marketplace, a factory or a certification body. We do not publish prices, minimum order
              quantities, lead times or certification claims online. Those are confirmed in writing after the requirement is
              understood.
            </p>
          </section>
        </div>
      </div>

      <section className="about-principles" aria-labelledby="about-principles-title">
        <div className="about-principles-head">
          <div>
            <p className="eyebrow">How we work</p>
            <h2 id="about-principles-title">Clarity is part of the service.</h2>
          </div>
          <Link href="/how-we-communicate" className="about-principles-link">
            Explore the six-step standard
            <ArrowRightIcon />
          </Link>
        </div>
        <ol className="about-principles-grid">
          {principles.map((principle, index) => (
            <li className="about-principle" key={principle.title}>
              <span className="about-principle-index" aria-hidden="true">
                {String(index + 1).padStart(2, "0")}
              </span>
              <h3>{principle.title}</h3>
              <p>{principle.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="about-office" aria-labelledby="about-office-title">
        <div className="about-office-lead">
          <p className="eyebrow">Company profile</p>
          <h2 id="about-office-title">Markets and Dhaka office</h2>
          <p>
            Buyers come from {site.markets.join(", ")}. Led by Managing Director {site.director.name}, our sourcing desk works
            from {site.address} during {site.hours}. Messages are answered in writing, and every brief has a reference number
            and a named owner.
          </p>
          <blockquote className="about-quote">
            <span className="about-quote-mark" aria-hidden="true">
              “
            </span>
            <p>{site.director.quote}</p>
            <footer>
              <strong>{site.director.name}</strong>
              <span>{site.director.role}</span>
            </footer>
          </blockquote>
        </div>

        <aside className="about-office-board" aria-label="Rexyl at a glance">
          <p className="about-board-title">Rexyl at a glance</p>
          <dl className="about-facts">
            <div className="about-fact about-fact-wide about-fact-markets">
              <dt>Markets</dt>
              <dd>
                {site.markets.map((market) => (
                  <span key={market}>{market}</span>
                ))}
              </dd>
            </div>
            <div className="about-fact">
              <dt>Desk hours</dt>
              <dd>
                <span>{site.hours.replace(" · ", ", ")}</span>
              </dd>
            </div>
            <div className="about-fact">
              <dt>Leadership</dt>
              <dd>
                <span>{site.director.name}</span>
                <small>{site.director.role}</small>
              </dd>
            </div>
            <div className="about-fact">
              <dt>Brief standard</dt>
              <dd>
                <span>6 documented stages</span>
              </dd>
            </div>
            <div className="about-fact">
              <dt>Ownership</dt>
              <dd>
                <span>One named owner</span>
              </dd>
            </div>
            <div className="about-fact about-fact-wide">
              <dt>Dhaka office</dt>
              <dd>
                <span>{site.address}</span>
              </dd>
            </div>
          </dl>
        </aside>
      </section>

      <div className="about-trust">
        <section className="about-contact-panel" aria-labelledby="about-contact-title">
          <span className="about-panel-icon" aria-hidden="true">
            <ContactIcon />
          </span>
          <p className="eyebrow">Direct line</p>
          <h2 id="about-contact-title">How to reach us</h2>
          <p className="about-panel-copy">
            For a specific requirement, start a sourcing brief. For a general question, contact the Dhaka desk directly.
          </p>
          <ul className="about-contact-list">
            <li>
              <span>General enquiries</span>
              <a href={`mailto:${site.infoEmail}`}>{site.infoEmail}</a>
            </li>
            <li>
              <span>Direct</span>
              <a href={`mailto:${site.email}`}>{site.email}</a>
            </li>
            <li>
              <span>Phone</span>
              <a href={`tel:${site.phone.replace(/\s+/g, "")}`}>{site.phone}</a>
            </li>
          </ul>
          <div className="about-contact-footer">
            <Link href="/brief" className="about-contact-cta">
              Start a sourcing brief
              <ArrowRightIcon />
            </Link>
            <span>Reference number · named owner</span>
          </div>
        </section>

        <section className="about-assistant-panel" aria-labelledby="about-assistant-title">
          <span className="about-panel-icon" aria-hidden="true">
            <AssistantIcon />
          </span>
          <p className="eyebrow">Built for clarity</p>
          <h2 id="about-assistant-title">Grounded information assistant</h2>
          <div className="about-assistant-flow" aria-hidden="true">
            <span>Approved docs</span>
            <i />
            <span>Cited answer</span>
            <i />
            <span>Brief handoff</span>
          </div>
          <p className="about-panel-copy">
            The message assistant on our homepage answers general questions strictly from approved Rexyl documentation, cites
            what it used, and says when it does not know. It is not the intake door: the sourcing brief is. No automated
            reply creates a commercial commitment.
          </p>
          <ul className="about-assistant-points" aria-label="Assistant principles">
            <li>Approved documentation only</li>
            <li>Sources cited</li>
            <li>Brief remains the intake door</li>
          </ul>
        </section>
      </div>
    </ContentPage>
  );
}
