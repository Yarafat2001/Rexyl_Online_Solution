import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import type { publicDppProjection } from "@/domain/dpp";

type PublicDpp = ReturnType<typeof publicDppProjection>;

function Status({ value }: { value: string }) {
  return <span className={`dpp-status dpp-status-${value}`}><span aria-hidden="true" />{value}</span>;
}

function UnknownValue({ children }: { children?: string | number | null }) {
  return <span>{children === null || children === undefined || children === "" ? "unknown" : children}</span>;
}

export function DppPublicPassport({ passport }: { passport: PublicDpp }) {
  const originCountries = [...new Set(passport.origin.map((item) => item.countryCode))];
  const guidance = passport.useAndCircularity;

  return (
    <div className="public-home dpp-public-page">
      <SiteHeader />
      <main id="main" className="dpp-public-main">
        <header className="dpp-public-hero">
          <div className="container">
            <p className="eyebrow">Rexyl · batch passport</p>
            <div className="dpp-public-title-row">
              <div>
                <h1>{passport.name || passport.model || "Product passport"}</h1>
                <p className="dpp-public-lede">
                  Batch / lot <strong>{passport.batchLot}</strong>
                </p>
              </div>
              <div className="dpp-public-overall">
                <span>Recorded verification status</span>
                <Status value={passport.verification_status} />
              </div>
            </div>
            <p className="dpp-public-note">
              This view contains information recorded for this batch. Unknown or pending fields are not claims of compliance or certification.
            </p>
          </div>
        </header>

        <div className="container dpp-public-content">
          <section className="dpp-public-identity" aria-labelledby="dpp-identity-title">
            <div className="dpp-section-heading">
              <div>
                <p className="eyebrow">Batch identification</p>
                <h2 id="dpp-identity-title">Product identity</h2>
              </div>
              <Status value={passport.sections.identity} />
            </div>
            <dl className="dpp-facts-grid">
              <div><dt>GTIN-14</dt><dd><UnknownValue>{passport.gtin14}</UnknownValue></dd></div>
              <div><dt>SKU</dt><dd><UnknownValue>{passport.sku}</UnknownValue></dd></div>
              <div><dt>Style</dt><dd><UnknownValue>{passport.model}</UnknownValue></dd></div>
              <div><dt>Production date</dt><dd><UnknownValue>{passport.productionDate}</UnknownValue></dd></div>
              <div><dt>Fabric weight</dt><dd><UnknownValue>{passport.fabricWeightGsm === null ? null : `${passport.fabricWeightGsm} GSM`}</UnknownValue></dd></div>
              <div className="dpp-fact-uri">
                <dt>Digital Link</dt>
                <dd>{passport["@id"] ? <a href={passport["@id"]}>{passport["@id"]}</a> : <UnknownValue />}</dd>
              </div>
            </dl>
          </section>

          <div className="dpp-public-grid">
            <section className="dpp-public-card" aria-labelledby="dpp-materials-title">
              <div className="dpp-section-heading">
                <h2 id="dpp-materials-title">Materials &amp; composition</h2>
                <Status value={passport.sections.materials} />
              </div>
              {passport.materials.length ? (
                <ul className="dpp-material-list">
                  {passport.materials.map((material, index) => (
                    <li key={`${material.fibre}-${index}`}>
                      <div><strong>{material.material}</strong><span>{material.fibre}</span></div>
                      <strong className="dpp-material-percent">{material.percentage}%</strong>
                    </li>
                  ))}
                </ul>
              ) : <p className="dpp-empty-data">unknown · no composition records are published for this batch</p>}
            </section>

            <section className="dpp-public-card" aria-labelledby="dpp-traceability-title">
              <div className="dpp-section-heading">
                <h2 id="dpp-traceability-title">Origin &amp; traceability</h2>
                <Status value={passport.sections.traceability} />
              </div>
              {passport.origin.length ? (
                <ul className="dpp-record-list">
                  {passport.origin.map((origin, index) => (
                    <li key={`${origin.stage}-${origin.countryCode}-${index}`}>
                      <span>{origin.stage.replaceAll("_", " ").toLowerCase()}</span>
                      <strong>{origin.countryCode}</strong>
                      <Status value={origin.verification_status} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="dpp-empty-data">unknown · no public origin records are available</p>
              )}
              {originCountries.length ? <p className="dpp-inline-fact">Recorded countries: {originCountries.join(", ")}</p> : null}
            </section>

            <section className="dpp-public-card" aria-labelledby="dpp-sustainability-title">
              <div className="dpp-section-heading">
                <h2 id="dpp-sustainability-title">Sustainability evidence</h2>
                <Status value={passport.sections.sustainability} />
              </div>
              {passport.certificates.length ? (
                <ul className="dpp-record-list">
                  {passport.certificates.map((certificate, index) => (
                    <li key={`${certificate.certificateType}-${certificate.reference}-${index}`}>
                      <span>{certificate.certificateType}{certificate.issuer ? ` · ${certificate.issuer}` : ""}</span>
                      <Status value={certificate.verification_status} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="dpp-empty-data">unknown · no public certificate records are available</p>
              )}
              <p className="dpp-inline-fact">A record here is not a blanket claim of product compliance.</p>
            </section>

            <section className="dpp-public-card" aria-labelledby="dpp-use-title">
              <div className="dpp-section-heading">
                <h2 id="dpp-use-title">Care &amp; circularity</h2>
                <Status value={passport.sections.use_circularity} />
              </div>
              <dl className="dpp-guidance-list">
                <div><dt>Care</dt><dd><UnknownValue>{guidance.careInstructions}</UnknownValue></dd></div>
                <div><dt>Repair</dt><dd><UnknownValue>{guidance.repairabilityGuidance}</UnknownValue></dd></div>
                <div><dt>End of life</dt><dd><UnknownValue>{guidance.endOfLifeInstructions}</UnknownValue></dd></div>
              </dl>
              <Status value={guidance.verification_status} />
            </section>
          </div>

          <section className="dpp-public-card dpp-public-events" aria-labelledby="dpp-events-title">
            <div className="dpp-section-heading">
              <div>
                <p className="eyebrow">Append-only records</p>
                <h2 id="dpp-events-title">Lifecycle events</h2>
              </div>
            </div>
            {passport.lifecycleEvents.length ? (
              <ol className="dpp-event-list">
                {passport.lifecycleEvents.map((event, index) => (
                  <li key={`${event.eventType}-${event.occurredAt}-${index}`}>
                    <strong>{event.eventType.replaceAll("_", " ")}</strong>
                    <time dateTime={event.occurredAt}>{new Date(event.occurredAt).toLocaleDateString("en-GB", { dateStyle: "medium", timeZone: "UTC" })}</time>
                  </li>
                ))}
              </ol>
            ) : <p className="dpp-empty-data">unknown · no lifecycle events are published for this batch</p>}
          </section>

          <div className="dpp-public-footnote">
            <p>Data is shown as recorded for the identified batch. Check each section’s status before relying on its contents.</p>
            <Link href="/insights/digital-product-passport">Read the DPP buyer insight</Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
