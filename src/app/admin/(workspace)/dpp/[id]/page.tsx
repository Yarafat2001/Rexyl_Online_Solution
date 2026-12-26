import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { DppPassportManager } from "@/components/dpp-passport-manager";
import { requirePermission } from "@/lib/auth";
import { can } from "@/domain/permissions";
import { auditDppChange } from "@/lib/dpp-api";
import { config } from "@/lib/config";
import { canonicalDppUri } from "@/domain/dpp";
import { dppResolverDomainForPage } from "@/lib/dpp-resolver";
import { getRepo } from "@/lib/repo-index";

export const metadata: Metadata = {
  title: "Batch Passport — Rexyl Admin",
  robots: { index: false, follow: false },
};

export default async function DppPassportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (process.env.NEXT_PUBLIC_EXPERIMENT !== "1") notFound();
  const staff = await requirePermission("dpp.read", "/admin/dpp");
  const { id } = await params;
  const repo = await getRepo();
  const passport = await repo.getDppPassport(id);
  if (!passport) notFound();

  const restricted = can(staff.role, "dpp.restricted.read");
  const [resolverDomain] = await Promise.all([
    dppResolverDomainForPage(),
    restricted
      ? auditDppChange({ repo, staff }, new Request(`${config.appUrl}/admin/dpp/${id}`), {
          action: "dpp.passport.restricted_read",
          entityType: "DPP_PASSPORT",
          entityId: id,
          after: { recordCount: passport.traceability.length + passport.certificates.length },
        })
      : Promise.resolve(),
  ]);

  const clientPassport = {
    id: passport.id,
    batchLot: passport.batchLot,
    productionDate: passport.productionDate,
    fabricWeightGsm: passport.fabricWeightGsm,
    schemaVersion: passport.schemaVersion,
    publicationStatus: passport.publicationStatus,
    verificationStatus: passport.verificationStatus,
    identityStatus: passport.identityStatus,
    materialsStatus: passport.materialsStatus,
    traceabilityStatus: passport.traceabilityStatus,
    sustainabilityStatus: passport.sustainabilityStatus,
    useCircularityStatus: passport.useCircularityStatus,
    publishedAt: passport.publishedAt,
    createdAt: passport.createdAt,
    updatedAt: passport.updatedAt,
    product: {
      id: passport.product.id,
      gtin: passport.product.gtin,
      sku: passport.product.sku,
      styleCode: passport.product.styleCode,
      productName: passport.product.productName,
    },
    materials: passport.materials.map((material) => ({
      id: material.id,
      materialName: material.materialName,
      fibreName: material.fibreName,
      percentage: material.percentage,
      verificationStatus: material.verificationStatus,
      sourceReference: restricted ? material.sourceReference : null,
    })),
    traceability: restricted
      ? passport.traceability.map((record) => ({
          id: record.id,
          tier: record.tier,
          stage: record.stage,
          partyId: record.partyId,
          facilityId: record.facilityId,
          countryCode: record.countryCode,
          publicVisible: record.publicVisible,
          verificationStatus: record.verificationStatus,
          sourceReference: record.sourceReference,
        }))
      : passport.traceability.filter((record) => record.publicVisible).map((record) => ({
          id: record.id,
          tier: record.tier,
          stage: record.stage,
          partyId: null,
          facilityId: null,
          countryCode: record.countryCode,
          publicVisible: record.publicVisible,
          verificationStatus: record.verificationStatus,
          sourceReference: null,
        })),
    useGuidance: passport.useGuidance
      ? {
          careInstructions: passport.useGuidance.careInstructions,
          repairabilityGuidance: passport.useGuidance.repairabilityGuidance,
          endOfLifeInstructions: passport.useGuidance.endOfLifeInstructions,
          verificationStatus: passport.useGuidance.verificationStatus,
        }
      : null,
    certificates: restricted
      ? passport.certificates.map((certificate) => ({
          id: certificate.id,
          partyId: certificate.partyId,
          certificateType: certificate.certificateType,
          issuer: certificate.issuer,
          reference: certificate.reference,
          scope: certificate.scope,
          validFrom: certificate.validFrom,
          validUntil: certificate.validUntil,
          verificationStatus: certificate.verificationStatus,
          evidenceUrl: certificate.evidenceUrl,
          documentId: certificate.documentId,
          sha256Hash: certificate.sha256Hash,
          publicVisible: certificate.publicVisible,
        }))
      : passport.certificates.filter((certificate) => certificate.publicVisible).map((certificate) => ({
          id: certificate.id,
          partyId: null,
          certificateType: certificate.certificateType,
          issuer: certificate.issuer,
          reference: certificate.reference,
          scope: null,
          validFrom: certificate.validFrom,
          validUntil: certificate.validUntil,
          verificationStatus: certificate.verificationStatus,
          evidenceUrl: null,
          documentId: null,
          sha256Hash: null,
          publicVisible: certificate.publicVisible,
        })),
    lifecycleEvents: passport.lifecycleEvents.map((event) => ({
      id: event.id,
      eventType: event.eventType,
      occurredAt: event.occurredAt,
      details: restricted ? event.details : {},
    })),
    responsibleParty: { name: restricted ? passport.responsibleParty.name : "Restricted by role" },
  };

  const canonicalUri = canonicalDppUri(
    passport.product.gtin,
    passport.batchLot,
    resolverDomain,
  );
  const qrDataUrl = await QRCode.toDataURL(canonicalUri, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 256,
    color: { dark: "#293b3d", light: "#ffffff" },
  });

  return (
    <div className="dpp-desk">
      <header className="desk-head dpp-desk-head">
        <div>
          <h1>{passport.product.productName || passport.product.styleCode || "Batch passport"}</h1>
          <p className="muted num">GTIN {passport.product.gtin} · Batch / lot {passport.batchLot}</p>
        </div>
        <Link className="btn btn-sm" href="/admin/dpp">Back to passports</Link>
      </header>
      <DppPassportManager
        passport={clientPassport}
        canonicalUri={canonicalUri}
        qrDataUrl={qrDataUrl}
        canWrite={can(staff.role, "dpp.write")}
        canVerify={can(staff.role, "dpp.verify")}
        canPublish={can(staff.role, "dpp.publish")}
        canReadRestricted={restricted}
      />
    </div>
  );
}
