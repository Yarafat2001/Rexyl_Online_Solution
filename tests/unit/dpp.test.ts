import { describe, expect, it } from "vitest";
import {
  canonicalDppUri,
  gtin14Schema,
  publicDppProjection,
} from "@/domain/dpp";
import { MemoryRepository } from "@/lib/repo-memory";

describe("DPP identifiers and public projection", () => {
  it("normalizes valid GTINs and rejects an invalid check digit", () => {
    expect(gtin14Schema.parse("4006381333931")).toBe("04006381333931");
    expect(gtin14Schema.safeParse("09506000134353").success).toBe(false);
  });

  it("encodes the lot in the canonical GS1 Digital Link URI", () => {
    expect(canonicalDppUri("09506000134352", "LOT A", "rexyl.example"))
      .toBe("https://rexyl.example/01/09506000134352/10/LOT%20A");
    expect(() => canonicalDppUri("09506000134352", "LOT/1", "rexyl.example")).toThrow();
  });

  it("keeps omitted DPP sections unknown and omits restricted evidence from public data", async () => {
    const repo = new MemoryRepository({ seed: false });
    const brand = await repo.createDppParty({
      partyKind: "BRAND",
      name: "Test Brand",
      createdBy: "staff-id",
    });
    const supplier = await repo.createDppParty({
      partyKind: "SUPPLIER",
      name: "Restricted Supplier",
      createdBy: "staff-id",
    });
    const facility = await repo.createDppFacility({
      partyId: supplier.id,
      name: "Restricted Facility",
      createdBy: "staff-id",
    });
    const product = await repo.createDppProduct({
      gtin: "09506000134352",
      styleCode: "STYLE-1",
      responsiblePartyId: brand.id,
      createdBy: "staff-id",
    });
    const passport = await repo.createDppPassport({
      productId: product.id,
      batchLot: "LOT-1",
      createdBy: "staff-id",
    });

    expect(passport).toMatchObject({
      identityStatus: "pending_verification",
      materialsStatus: "unknown",
      traceabilityStatus: "unknown",
      sustainabilityStatus: "unknown",
      useCircularityStatus: "unknown",
    });
    expect((await repo.getDppPassport(passport.id))?.lifecycleEvents).toHaveLength(1);
    expect(await repo.getPublishedDppPassport(product.gtin, passport.batchLot)).toBeNull();

    await repo.addDppTraceability({
      passportId: passport.id,
      tier: 2,
      stage: "MANUFACTURING",
      partyId: supplier.id,
      facilityId: facility.id,
      countryCode: "BD",
      publicVisible: false,
      sourceReference: "internal-source-reference",
      createdBy: "staff-id",
    });
    const verified = await repo.setDppPassportSectionStatus({
      id: passport.id,
      actorId: "staff-id",
      section: "traceability",
      status: "verified",
    });
    expect(verified.traceabilityStatus).toBe("verified");

    await repo.publishDppPassport({ id: passport.id, actorId: "staff-id" });
    const published = await repo.getPublishedDppPassport(product.gtin, passport.batchLot);
    expect(published).not.toBeNull();
    const publicData = publicDppProjection(published!);
    const serialized = JSON.stringify(publicData);
    expect(publicData.sections.sustainability).toBe("unknown");
    expect(publicData.useAndCircularity).toMatchObject({ verification_status: "unknown" });
    expect(publicData.origin).toEqual([]);
    expect(publicData.certificates).toEqual([]);
    expect(serialized).not.toContain("Restricted Supplier");
    expect(serialized).not.toContain("internal-source-reference");

    await expect(
      repo.updateDppPassportDraft({ id: passport.id, actorId: "staff-id", productionDate: "2026-01-01" }),
    ).rejects.toThrow(/only draft/i);
  });
});
