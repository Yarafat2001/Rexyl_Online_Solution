import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { ContentPage } from "@/components/content-page";
import { JsonLd } from "@/components/json-ld";
import { site } from "@/content/site";
import { breadcrumbSchema, buildPageMetadata, webPageSchema } from "@/lib/seo";

export const dynamic = "force-dynamic";

const aboutDescription =
  "Rexyl Textile Limited is a Bangladesh-based apparel sourcing company coordinating buyers and manufacturing partners.";

export const metadata: Metadata = buildPageMetadata({
  title: "About Rexyl",
  description: aboutDescription,
  path: "/about",
});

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
    <>
      <JsonLd
        data={[
          webPageSchema({
            type: "AboutPage",
            name: "About Rexyl",
            description: aboutDescription,
            path: "/about",
          }),
          breadcrumbSchema([
            { name: "Home", path: "/" },
            { name: "About Rexyl", path: "/about" },
          ]),
        ]}
      />
      <ContentPage
        className="about-page"
        eyebrow="About Rexyl"
        title="A sourcing company, clear about its role."
        lede="Rexyl Textile Limited coordinates apparel sourcing from Bangladesh for buyers in the USA, Nordic Europe and the Middle East. Partner factories manufacture the goods; we do not own them or share their names without authorisation."
        maxContentWidth={1240}
        cta={false}
      >
      <div className="about-profile">
        <figure className="about-portrait">
          <Image
            src="/images/cat-woven.webp"
            alt="Folded woven shirts and trousers displayed in a textile studio"
            fill
            sizes="(max-width: 1080px) 100vw, 44vw"
            loading="eager"
            fetchPriority="high"
          />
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
              We turn a buyer requirement into a confirmed sourcing plan: product scope, materials, manufacturing
              partners, sampling, costing and production follow-through at agreed checkpoints.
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
              We are not a marketplace, factory or certification body. Prices, MOQs, lead times, factory names and
              certification claims are confirmed in writing, not published online.
            </p>
          </section>
        </div>
      </div>

      <section className="about-office" aria-labelledby="about-office-title">
        <div className="about-office-lead">
          <p className="eyebrow">Company profile</p>
          <h2 id="about-office-title">Markets and Dhaka office</h2>
          <p>
            Rexyl supports apparel buyers across {site.markets.join(", ")}. The desk operates from Dhaka under Managing
            Director {site.director.name}.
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

      <section className="about-contact-panel" aria-labelledby="about-contact-title">
        <div className="about-panel-intro">
          <div className="about-panel-head">
            <span className="about-panel-icon" aria-hidden="true">
              <ContactIcon />
            </span>
            <p className="eyebrow">Direct line</p>
          </div>
          <h2 id="about-contact-title">How to reach us</h2>
          <p className="about-panel-copy">
            Start a sourcing brief for a specific requirement, or contact the Dhaka desk directly for general enquiries.
          </p>
        </div>

        <div className="about-contact-details">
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
          </div>
        </div>
        </section>
      </ContentPage>
    </>
  );
}
