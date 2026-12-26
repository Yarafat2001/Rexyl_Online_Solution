"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import type {
  DppCertificate,
  DppMaterial,
  DppPassportSection,
  DppPublicationStatus,
  DppTraceability,
  DppVerificationStatus,
  DppLifecycleEvent,
  DppProduct,
  DppUseGuidance,
} from "@/lib/types";

type ManagerPassport = {
  id: string;
  batchLot: string;
  productionDate: string | null;
  fabricWeightGsm: number | null;
  schemaVersion: string;
  publicationStatus: DppPublicationStatus;
  verificationStatus: DppVerificationStatus;
  identityStatus: DppVerificationStatus;
  materialsStatus: DppVerificationStatus;
  traceabilityStatus: DppVerificationStatus;
  sustainabilityStatus: DppVerificationStatus;
  useCircularityStatus: DppVerificationStatus;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  product: Pick<DppProduct, "id" | "gtin" | "sku" | "styleCode" | "productName">;
  materials: Pick<DppMaterial, "id" | "materialName" | "fibreName" | "percentage" | "verificationStatus" | "sourceReference">[];
  traceability: Pick<DppTraceability, "id" | "tier" | "stage" | "partyId" | "facilityId" | "countryCode" | "publicVisible" | "verificationStatus" | "sourceReference">[];
  useGuidance: Pick<DppUseGuidance, "careInstructions" | "repairabilityGuidance" | "endOfLifeInstructions" | "verificationStatus"> | null;
  certificates: Pick<DppCertificate, "id" | "partyId" | "certificateType" | "issuer" | "reference" | "scope" | "validFrom" | "validUntil" | "verificationStatus" | "evidenceUrl" | "documentId" | "sha256Hash" | "publicVisible">[];
  lifecycleEvents: Pick<DppLifecycleEvent, "id" | "eventType" | "occurredAt" | "details">[];
  responsibleParty: { name: string };
};

type ApiFailure = { error?: { message?: string } };

async function requestJson<T>(path: string, method: string, value?: unknown): Promise<T> {
  const response = await fetch(path, {
    method,
    credentials: "same-origin",
    headers: value === undefined ? undefined : { "content-type": "application/json" },
    body: value === undefined ? undefined : JSON.stringify(value),
  });
  const result = await response.json() as T & ApiFailure;
  if (!response.ok) throw new Error(result.error?.message ?? "The request could not be completed.");
  return result;
}

const sectionLabels: Record<DppPassportSection, string> = {
  identity: "Product identity",
  materials: "Composition & materials",
  traceability: "Origin & traceability",
  sustainability: "Sustainability & evidence",
  use_circularity: "Use & circularity",
};

const statusOptions: DppVerificationStatus[] = [
  "unknown",
  "pending_verification",
  "verified",
  "expired",
  "revoked",
];

function sectionStatus(passport: ManagerPassport, section: DppPassportSection): DppVerificationStatus {
  switch (section) {
    case "identity": return passport.identityStatus;
    case "materials": return passport.materialsStatus;
    case "traceability": return passport.traceabilityStatus;
    case "sustainability": return passport.sustainabilityStatus;
    case "use_circularity": return passport.useCircularityStatus;
  }
}

function StateBadge({ value }: { value: string }) {
  return <span className={`dpp-status dpp-status-${value}`}><span aria-hidden="true" />{value}</span>;
}

function Panel({
  title,
  description,
  status,
  children,
}: {
  title: string;
  description?: string;
  status?: DppVerificationStatus;
  children: ReactNode;
}) {
  return (
    <section className="card dpp-manager-card">
      <div className="dpp-manager-heading">
        <div>
          <h2>{title}</h2>
          {description ? <p className="muted small">{description}</p> : null}
        </div>
        {status ? <StateBadge value={status} /> : null}
      </div>
      {children}
    </section>
  );
}

function ExpandForm({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <details className="dpp-expand-form">
      <summary>{summary}</summary>
      <div className="dpp-expand-content">{children}</div>
    </details>
  );
}

export function DppPassportManager({
  passport,
  canonicalUri,
  qrDataUrl,
  canWrite,
  canVerify,
  canPublish,
  canReadRestricted,
}: {
  passport: ManagerPassport;
  canonicalUri: string;
  qrDataUrl: string;
  canWrite: boolean;
  canVerify: boolean;
  canPublish: boolean;
  canReadRestricted: boolean;
}) {
  const router = useRouter();
  const [pendingAction, setPendingAction] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const isDraft = passport.publicationStatus === "DRAFT";

  async function submit(
    event: FormEvent<HTMLFormElement>,
    endpoint: string,
    method: string,
    buildPayload: (data: FormData) => unknown,
    successMessage: string,
  ) {
    event.preventDefault();
    const form = event.currentTarget;
    const payload = buildPayload(new FormData(form));
    setPendingAction(endpoint);
    setError("");
    setMessage("");
    try {
      await requestJson(endpoint, method, payload);
      setMessage(successMessage);
      form.reset();
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The DPP record could not be updated.");
    } finally {
      setPendingAction("");
    }
  }

  async function mutate(
    endpoint: string,
    method: string,
    payload?: unknown,
    successMessage = "Passport updated.",
  ) {
    setPendingAction(endpoint);
    setError("");
    setMessage("");
    try {
      await requestJson(endpoint, method, payload);
      setMessage(successMessage);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The DPP record could not be updated.");
    } finally {
      setPendingAction("");
    }
  }

  return (
    <div className="dpp-manager">
      <div className="dpp-manager-topline">
        <div className="dpp-status-cluster">
          <span>Publication <StateBadge value={passport.publicationStatus} /></span>
          <span>Verification <StateBadge value={passport.verificationStatus} /></span>
        </div>
        <div className="row">
          <Link className="btn btn-sm" href="/admin/dpp">All passports</Link>
          {passport.publicationStatus === "PUBLISHED" ? (
            <Link className="btn btn-sm btn-primary" href={`/01/${passport.product.gtin}/10/${encodeURIComponent(passport.batchLot)}`} target="_blank" rel="noopener noreferrer">
              Open public passport
            </Link>
          ) : null}
        </div>
      </div>

      {message ? <p className="dpp-form-message dpp-form-success" role="status">{message}</p> : null}
      {error ? <p className="dpp-form-message dpp-form-error" role="alert">{error}</p> : null}

      <div className="dpp-section-status-grid">
        {(Object.keys(sectionLabels) as DppPassportSection[]).map((section) => (
          <div className="dpp-section-status-card" key={section}>
            <span>{sectionLabels[section]}</span>
            <StateBadge value={sectionStatus(passport, section)} />
          </div>
        ))}
      </div>

      <Panel title="Product & batch identity" description="Identifier fields come from the linked product and this batch record." status={passport.identityStatus}>
        <dl className="dpp-detail-facts">
          <div><dt>Product</dt><dd>{passport.product.productName || passport.product.styleCode || passport.product.sku || "Unknown"}</dd></div>
          <div><dt>Responsible party</dt><dd>{passport.responsibleParty.name}</dd></div>
          <div><dt>GTIN-14</dt><dd className="num">{passport.product.gtin}</dd></div>
          <div><dt>Style</dt><dd>{passport.product.styleCode || "unknown"}</dd></div>
          <div><dt>SKU</dt><dd>{passport.product.sku || "unknown"}</dd></div>
          <div><dt>Batch / lot</dt><dd>{passport.batchLot}</dd></div>
          <div><dt>Schema version</dt><dd>{passport.schemaVersion}</dd></div>
          <div><dt>Production date</dt><dd>{passport.productionDate || "unknown"}</dd></div>
          <div><dt>Fabric weight</dt><dd>{passport.fabricWeightGsm === null ? "unknown" : `${passport.fabricWeightGsm} GSM`}</dd></div>
        </dl>
        {canWrite && isDraft ? (
          <ExpandForm summary="Edit production date or fabric weight">
            <form onSubmit={(event) => submit(
              event,
              `/api/dpp/passports/${passport.id}`,
              "PATCH",
              (data) => ({
                productionDate: data.get("productionDate") || null,
                fabricWeightGsm: data.get("fabricWeightGsm") ? Number(data.get("fabricWeightGsm")) : null,
              }),
              "Identity fields saved.",
            )}>
              <div className="dpp-form-grid">
                <div className="field">
                  <label className="label" htmlFor="dpp-edit-production-date">Production date</label>
                  <input className="input" id="dpp-edit-production-date" name="productionDate" type="date" defaultValue={passport.productionDate ?? ""} />
                </div>
                <div className="field">
                  <label className="label" htmlFor="dpp-edit-weight">Fabric weight (GSM)</label>
                  <input className="input" id="dpp-edit-weight" name="fabricWeightGsm" type="number" min="0.01" max="10000" step="any" defaultValue={passport.fabricWeightGsm ?? ""} />
                </div>
              </div>
              <button className="btn btn-sm" type="submit" disabled={pendingAction !== ""}>Save identity fields</button>
            </form>
          </ExpandForm>
        ) : null}
      </Panel>

      <div className="dpp-manager-columns">
        <Panel title="Composition & materials" description="Material percentages should be verified against source records." status={passport.materialsStatus}>
          {passport.materials.length ? (
            <ul className="dpp-admin-records">
              {passport.materials.map((material) => (
                <li key={material.id}>
                  <div><strong>{material.materialName}</strong><span>{material.fibreName} · {material.percentage}%</span></div>
                  <StateBadge value={material.verificationStatus} />
                </li>
              ))}
            </ul>
          ) : <p className="dpp-empty-data">unknown · no material records supplied</p>}
          {passport.materials.length ? (
            <p className="dpp-total-line">Recorded composition total: <strong>{passport.materials.reduce((sum, material) => sum + material.percentage, 0)}%</strong></p>
          ) : null}
          {canWrite && isDraft ? (
            <ExpandForm summary="Add material">
              <form onSubmit={(event) => submit(
                event,
                `/api/dpp/passports/${passport.id}/materials`,
                "POST",
                (data) => ({
                  materialName: data.get("materialName"),
                  fibreName: data.get("fibreName"),
                  percentage: Number(data.get("percentage")),
                  sourceReference: data.get("sourceReference") || undefined,
                }),
                "Material record added.",
              )}>
                <div className="field"><label className="label" htmlFor="dpp-material-name">Material</label><input className="input" id="dpp-material-name" name="materialName" required maxLength={160} /></div>
                <div className="field"><label className="label" htmlFor="dpp-fibre-name">Fibre</label><input className="input" id="dpp-fibre-name" name="fibreName" required maxLength={160} /></div>
                <div className="field"><label className="label" htmlFor="dpp-material-percent">Percentage</label><input className="input" id="dpp-material-percent" name="percentage" type="number" required min="0.01" max="100" step="any" /></div>
                <div className="field"><label className="label" htmlFor="dpp-material-source">Source reference (optional)</label><input className="input" id="dpp-material-source" name="sourceReference" maxLength={500} /></div>
                <button className="btn btn-sm" type="submit" disabled={pendingAction !== ""}>Add material</button>
              </form>
            </ExpandForm>
          ) : null}
        </Panel>

        <Panel title="Origin & traceability" description="Supplier tiers and source references are restricted to Super Admin (MD/CEO)." status={passport.traceabilityStatus}>
          {passport.traceability.length ? (
            <ul className="dpp-admin-records">
              {passport.traceability.map((record) => (
                <li key={record.id}>
                  <div>
                    <strong>Tier {record.tier} · {record.stage.replaceAll("_", " ").toLowerCase()}</strong>
                    <span>{record.countryCode || "Country unknown"}{record.publicVisible ? " · public" : " · restricted"}</span>
                    {canReadRestricted && record.sourceReference ? <span>Reference: {record.sourceReference}</span> : null}
                    {canReadRestricted && record.partyId ? <span>Party ID: {record.partyId}</span> : null}
                    {canReadRestricted && record.facilityId ? <span>Facility ID: {record.facilityId}</span> : null}
                  </div>
                  <StateBadge value={record.verificationStatus} />
                </li>
              ))}
            </ul>
          ) : <p className="dpp-empty-data">unknown · no visible traceability records</p>}
          {!canReadRestricted ? <p className="dpp-restricted-note">Restricted supplier records are not included in this view.</p> : null}
          {canWrite && isDraft ? (
            <ExpandForm summary="Add traceability record">
              <form onSubmit={(event) => submit(
                event,
                `/api/dpp/passports/${passport.id}/traceability`,
                "POST",
                (data) => ({
                  tier: Number(data.get("tier")),
                  stage: data.get("stage"),
                  countryCode: data.get("countryCode") || undefined,
                  partyId: data.get("partyId") || undefined,
                  facilityId: data.get("facilityId") || undefined,
                  publicVisible: data.get("publicVisible") === "on",
                  sourceReference: data.get("sourceReference") || undefined,
                }),
                "Traceability record added.",
              )}>
                <div className="dpp-form-grid">
                  <div className="field">
                    <label className="label" htmlFor="dpp-tier">Supply-chain tier</label>
                    <select className="select" id="dpp-tier" name="tier" defaultValue="" required>
                      <option value="" disabled>Select a tier</option>
                      <option value="1">Tier 1</option><option value="2">Tier 2</option><option value="3">Tier 3</option>
                    </select>
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="dpp-stage">Stage</label>
                    <select className="select" id="dpp-stage" name="stage" defaultValue="" required>
                      <option value="" disabled>Select a stage</option>
                      <option value="MATERIAL_ORIGIN">Material origin</option>
                      <option value="MANUFACTURING">Manufacturing</option>
                      <option value="ASSEMBLY">Assembly</option>
                      <option value="OTHER">Other</option>
                    </select>
                  </div>
                  <div className="field"><label className="label" htmlFor="dpp-country-code">Country code</label><input className="input" id="dpp-country-code" name="countryCode" maxLength={2} /></div>
                  <div className="field"><label className="label" htmlFor="dpp-party-id">Party ID (if available)</label><input className="input" id="dpp-party-id" name="partyId" /></div>
                  <div className="field"><label className="label" htmlFor="dpp-facility-id">Facility ID (if available)</label><input className="input" id="dpp-facility-id" name="facilityId" /></div>
                  <div className="field"><label className="label" htmlFor="dpp-trace-source">Source reference</label><input className="input" id="dpp-trace-source" name="sourceReference" maxLength={500} /></div>
                </div>
                <label className="dpp-check-label"><input type="checkbox" name="publicVisible" /> Make the country/stage visible in the public passport</label>
                <button className="btn btn-sm" type="submit" disabled={pendingAction !== ""}>Add traceability</button>
              </form>
            </ExpandForm>
          ) : null}
        </Panel>

        <Panel title="Sustainability & evidence" description="Evidence is metadata only; this interface does not create certificates or compliance claims." status={passport.sustainabilityStatus}>
          {passport.certificates.length ? (
            <ul className="dpp-admin-records">
              {passport.certificates.map((certificate) => (
                <li key={certificate.id}>
                  <div>
                    <strong>{certificate.certificateType}</strong>
                    <span>{certificate.issuer || "Issuer unknown"}{certificate.reference ? ` · ${certificate.reference}` : ""}</span>
                    <span>{certificate.publicVisible ? "Visible in public projection" : "Restricted from public projection"}</span>
                    {canReadRestricted && certificate.evidenceUrl ? <a href={certificate.evidenceUrl} rel="noreferrer" target="_blank">Open evidence URL</a> : null}
                    {canReadRestricted && certificate.documentId ? <span>Document record: {certificate.documentId}</span> : null}
                    {canReadRestricted && certificate.sha256Hash ? <span>SHA-256: {certificate.sha256Hash}</span> : null}
                  </div>
                  <StateBadge value={certificate.verificationStatus} />
                </li>
              ))}
            </ul>
          ) : <p className="dpp-empty-data">unknown · no certificate records supplied</p>}
          {canWrite && isDraft ? (
            <ExpandForm summary="Add certificate/evidence metadata">
              <form onSubmit={(event) => submit(
                event,
                `/api/dpp/passports/${passport.id}/certificates`,
                "POST",
                (data) => ({
                  certificateType: data.get("certificateType"),
                  issuer: data.get("issuer") || undefined,
                  reference: data.get("reference") || undefined,
                  scope: data.get("scope") || undefined,
                  validFrom: data.get("validFrom") || undefined,
                  validUntil: data.get("validUntil") || undefined,
                  evidenceUrl: data.get("evidenceUrl") || undefined,
                  sha256Hash: data.get("sha256Hash") || undefined,
                  publicVisible: data.get("publicVisible") === "on",
                }),
                "Certificate metadata added with pending verification status.",
              )}>
                <div className="field"><label className="label" htmlFor="dpp-certificate-type">Certificate / evidence type</label><input className="input" id="dpp-certificate-type" name="certificateType" required maxLength={120} /></div>
                <div className="field"><label className="label" htmlFor="dpp-issuer">Issuer</label><input className="input" id="dpp-issuer" name="issuer" maxLength={200} /></div>
                <div className="field"><label className="label" htmlFor="dpp-reference">Reference</label><input className="input" id="dpp-reference" name="reference" maxLength={200} /></div>
                <div className="field"><label className="label" htmlFor="dpp-scope">Scope</label><textarea className="textarea" id="dpp-scope" name="scope" maxLength={2000} /></div>
                <div className="dpp-form-grid">
                  <div className="field"><label className="label" htmlFor="dpp-valid-from">Valid from</label><input className="input" id="dpp-valid-from" name="validFrom" type="date" /></div>
                  <div className="field"><label className="label" htmlFor="dpp-valid-until">Valid until</label><input className="input" id="dpp-valid-until" name="validUntil" type="date" /></div>
                </div>
                <div className="field"><label className="label" htmlFor="dpp-evidence-url">Evidence URL (restricted)</label><input className="input" id="dpp-evidence-url" name="evidenceUrl" type="url" /></div>
                <div className="field"><label className="label" htmlFor="dpp-evidence-hash">SHA-256 hash (optional)</label><input className="input" id="dpp-evidence-hash" name="sha256Hash" pattern="[a-fA-F0-9]{64}" /></div>
                <label className="dpp-check-label"><input type="checkbox" name="publicVisible" /> Publish certificate metadata (never the evidence URL or hash)</label>
                <button className="btn btn-sm" type="submit" disabled={pendingAction !== ""}>Add evidence metadata</button>
              </form>
            </ExpandForm>
          ) : null}
        </Panel>

        <Panel title="Care & circularity" description="Use instructions are supplied information and remain pending until verified." status={passport.useCircularityStatus}>
          <dl className="dpp-detail-facts dpp-guidance-facts">
            <div><dt>Care instructions</dt><dd>{passport.useGuidance?.careInstructions || "unknown"}</dd></div>
            <div><dt>Repairability guidance</dt><dd>{passport.useGuidance?.repairabilityGuidance || "unknown"}</dd></div>
            <div><dt>End-of-life instructions</dt><dd>{passport.useGuidance?.endOfLifeInstructions || "unknown"}</dd></div>
          </dl>
          {canWrite && isDraft ? (
            <ExpandForm summary={passport.useGuidance ? "Update use and circularity guidance" : "Add use and circularity guidance"}>
              <form onSubmit={(event) => submit(
                event,
                `/api/dpp/passports/${passport.id}/use-guidance`,
                "PUT",
                (data) => ({
                  careInstructions: data.get("careInstructions") || undefined,
                  repairabilityGuidance: data.get("repairabilityGuidance") || undefined,
                  endOfLifeInstructions: data.get("endOfLifeInstructions") || undefined,
                  sourceReference: data.get("sourceReference") || undefined,
                }),
                "Use and circularity guidance saved.",
              )}>
                <div className="field"><label className="label" htmlFor="dpp-care">Care instructions</label><textarea className="textarea" id="dpp-care" name="careInstructions" maxLength={4000} defaultValue={passport.useGuidance?.careInstructions ?? ""} /></div>
                <div className="field"><label className="label" htmlFor="dpp-repair">Repairability guidance</label><textarea className="textarea" id="dpp-repair" name="repairabilityGuidance" maxLength={4000} defaultValue={passport.useGuidance?.repairabilityGuidance ?? ""} /></div>
                <div className="field"><label className="label" htmlFor="dpp-end-of-life">End-of-life instructions</label><textarea className="textarea" id="dpp-end-of-life" name="endOfLifeInstructions" maxLength={4000} defaultValue={passport.useGuidance?.endOfLifeInstructions ?? ""} /></div>
                <div className="field"><label className="label" htmlFor="dpp-guidance-source">Source reference</label><input className="input" id="dpp-guidance-source" name="sourceReference" maxLength={500} defaultValue="" /></div>
                <button className="btn btn-sm" type="submit" disabled={pendingAction !== ""}>Save guidance</button>
              </form>
            </ExpandForm>
          ) : null}
        </Panel>
      </div>

      <Panel title="Lifecycle events" description="Events are append-only and cannot be edited or deleted.">
        {passport.lifecycleEvents.length ? (
          <ol className="dpp-admin-events">
            {passport.lifecycleEvents.map((event) => (
              <li key={event.id}>
                <strong>{event.eventType.replaceAll("_", " ")}</strong>
                <time dateTime={event.occurredAt}>{event.occurredAt}</time>
                {canReadRestricted && Object.keys(event.details).length ? <pre>{JSON.stringify(event.details, null, 2)}</pre> : null}
              </li>
            ))}
          </ol>
        ) : <p className="dpp-empty-data">No lifecycle events are recorded.</p>}
        {canWrite && passport.publicationStatus !== "REVOKED" ? (
          <ExpandForm summary="Append lifecycle event">
            <form onSubmit={(event) => submit(
              event,
              `/api/dpp/passports/${passport.id}/events`,
              "POST",
              (data) => ({
                eventType: data.get("eventType"),
                occurredAt: data.get("occurredAt") ? new Date(String(data.get("occurredAt"))).toISOString() : "",
                sourceReference: data.get("sourceReference") || undefined,
              }),
              "Lifecycle event appended.",
            )}>
              <div className="dpp-form-grid">
                <div className="field">
                  <label className="label" htmlFor="dpp-event-type">Event</label>
                  <select className="select" id="dpp-event-type" name="eventType" defaultValue="" required>
                    <option value="" disabled>Select an event</option>
                    <option value="DYED">Dyed</option><option value="SEWN">Sewn</option>
                    <option value="QC_PASSED">QC passed</option><option value="SHIPPED">Shipped</option>
                    <option value="REPAIRED">Repaired</option><option value="RECYCLED">Recycled</option>
                  </select>
                </div>
                <div className="field"><label className="label" htmlFor="dpp-event-time">Occurred at</label><input className="input" id="dpp-event-time" name="occurredAt" type="datetime-local" required /></div>
              </div>
              <div className="field"><label className="label" htmlFor="dpp-event-source">Source reference</label><input className="input" id="dpp-event-source" name="sourceReference" maxLength={500} /></div>
              <button className="btn btn-sm" type="submit" disabled={pendingAction !== ""}>Append event</button>
            </form>
          </ExpandForm>
        ) : null}
      </Panel>

      {canVerify ? (
        <Panel title="Section verification" description="Record a verification state only after reviewing real evidence. The reason is written to the audit log.">
          <div className="dpp-verification-list">
            {(Object.keys(sectionLabels) as DppPassportSection[]).map((section) => (
              <form
                className="dpp-verification-form"
                key={section}
                onSubmit={(event) => submit(
                  event,
                  `/api/dpp/passports/${passport.id}/verification`,
                  "POST",
                  (data) => ({
                    section,
                    status: data.get(`status-${section}`),
                    reason: data.get(`reason-${section}`),
                  }),
                  `${sectionLabels[section]} status updated.`,
                )}
              >
                <div>
                  <strong>{sectionLabels[section]}</strong>
                  <StateBadge value={sectionStatus(passport, section)} />
                </div>
                <div className="dpp-form-grid">
                  <div className="field">
                    <label className="label" htmlFor={`status-${section}`}>Set status</label>
                    <select className="select" id={`status-${section}`} name={`status-${section}`} defaultValue={sectionStatus(passport, section)}>
                      {statusOptions.map((status) => <option key={status} value={status}>{status}</option>)}
                    </select>
                  </div>
                  <div className="field">
                    <label className="label" htmlFor={`reason-${section}`}>Review reason</label>
                    <input className="input" id={`reason-${section}`} name={`reason-${section}`} required minLength={5} maxLength={1000} />
                  </div>
                </div>
                <button className="btn btn-sm" type="submit" disabled={pendingAction !== ""}>Record status</button>
              </form>
            ))}
          </div>
        </Panel>
      ) : null}

      <div className="dpp-manager-columns dpp-publish-grid">
        <Panel title="Publish status" description="Publishing exposes only the public projection. Restricted supplier and evidence records stay private.">
          <p>Current state: <StateBadge value={passport.publicationStatus} /></p>
          {canPublish && passport.publicationStatus === "DRAFT" ? (
            <button className="btn btn-primary" type="button" disabled={pendingAction !== ""} onClick={() => mutate(
              `/api/dpp/passports/${passport.id}/publish`,
              "POST",
              undefined,
              "Passport published.",
            )}>
              {pendingAction ? "Publishing…" : "Publish passport"}
            </button>
          ) : null}
          {canPublish && passport.publicationStatus === "PUBLISHED" ? (
            <ExpandForm summary="Revoke this passport">
              <form onSubmit={(event) => submit(
                event,
                `/api/dpp/passports/${passport.id}/revoke`,
                "POST",
                (data) => ({ reason: data.get("reason") }),
                "Passport revoked.",
              )}>
                <div className="field"><label className="label" htmlFor="dpp-revoke-reason">Reason for revocation</label><textarea className="textarea" id="dpp-revoke-reason" name="reason" required minLength={5} maxLength={1000} /></div>
                <button className="btn btn-danger btn-sm" type="submit" disabled={pendingAction !== ""}>Revoke passport</button>
              </form>
            </ExpandForm>
          ) : null}
          {passport.publicationStatus === "REVOKED" ? <p className="dpp-restricted-note">This passport has been revoked and is not shown on the public page.</p> : null}
        </Panel>

        <Panel title="GS1 Digital Link & QR" description="The QR encodes the canonical URI only; no passport details are sent to a QR service.">
          <p className="dpp-canonical-uri"><a href={canonicalUri}>{canonicalUri}</a></p>
          <div className="dpp-qr-layout">
            {/* The QR data URL is generated server-side from the canonical URI. */}
            <img className="dpp-qr-image" src={qrDataUrl} width="192" height="192" alt={`QR code for batch ${passport.batchLot}`} />
            <div>
              <p>{passport.publicationStatus === "PUBLISHED"
                  ? "Scanning this code opens the public batch passport."
                  : passport.publicationStatus === "DRAFT"
                    ? "This QR previews the canonical link; it will return not found until the passport is published."
                    : "This passport is revoked, so its public link no longer resolves."}</p>
              {passport.publicationStatus !== "REVOKED" ? (
                <a className="btn btn-sm" href={qrDataUrl} download={`dpp-${passport.product.gtin}-${encodeURIComponent(passport.batchLot)}.png`}>Download QR (PNG)</a>
              ) : <span className="hint">QR download is unavailable for revoked records.</span>}
            </div>
          </div>
        </Panel>
      </div>

      {!canReadRestricted ? (
        <p className="dpp-restricted-note">Confidential supplier tiers, private evidence URLs, document references and event details are not loaded for your role.</p>
      ) : null}
    </div>
  );
}
