import { describe, expect, it } from "vitest";
import {
  missingItems,
  requirementsSchema,
  scoreBrief,
  transitionSchema,
} from "@/domain/brief";

const company = { name: "Nordic Buyer AB", countryCode: "SE" };
const contact = { fullName: "Anna Lind", email: "anna@nordic-buyer.example" };

const complete = {
  category: "KNITS" as const,
  quantityBand: "1000_5000" as const,
  destinationCountry: "SE",
  timeline: "STANDARD" as const,
  fabricSourcing: "REXYL" as const,
  techPackReady: true,
  sampleRequired: true,
  notes: "Heavyweight jersey polos for a spring drop, soft hand-feel.",
};

describe("brief completeness", () => {
  it("scores a complete brief at 100", () => {
    expect(scoreBrief({ requirements: complete, company, contact })).toBe(100);
  });

  it("scores an empty brief at 0", () => {
    expect(scoreBrief({ requirements: {}, company: {}, contact: {} })).toBe(0);
  });

  it("clears the submission threshold with core requirement fields", () => {
    const score = scoreBrief({
      requirements: {
        category: "KNITS",
        quantityBand: "1000_5000",
        destinationCountry: "SE",
        timeline: "URGENT",
        fabricSourcing: "BUYER",
      },
      company,
      contact,
    });
    expect(score).toBeGreaterThanOrEqual(50);
  });

  it("does not reach qualification without the core fields", () => {
    const score = scoreBrief({
      requirements: { category: "KNITS" },
      company,
      contact,
    });
    expect(score).toBeLessThan(80);
  });

  it("lists the gaps a buyer must fill", () => {
    const gaps = missingItems({
      requirements: { category: "KNITS" },
      company: { name: null, countryCode: null },
      contact: { fullName: null, email: null },
    });
    expect(gaps).toEqual([
      "Quantity band",
      "Destination country",
      "Timeline",
      "Fabric sourcing",
      "Company name",
      "Contact name",
      "Contact email",
    ]);
  });

  it("accepts a draft with no requirement fields but rejects an unusable note", () => {
    expect(requirementsSchema.safeParse({}).success).toBe(true);
    const short = requirementsSchema.safeParse({ notes: "too short" });
    expect(short.success).toBe(false);
  });

  it("normalises a lower-case country code", () => {
    const parsed = requirementsSchema.parse({ destinationCountry: "se" });
    expect(parsed.destinationCountry).toBe("SE");
  });

  it("accepts optional buyerType", () => {
    const parsed = requirementsSchema.parse({ category: "WOVEN", buyerType: "FASHION_RETAILER" });
    expect(parsed.buyerType).toBe("FASHION_RETAILER");
  });

  it("accepts multiple selected categories and credits category completeness", () => {
    const parsed = requirementsSchema.parse({
      categories: ["Knits & Jersey", "Workwear & Hi-Vis", "Denim & Utility"],
    });
    expect(parsed.categories).toHaveLength(3);
    const score = scoreBrief({
      requirements: parsed,
      company: { name: "ABC Group", countryCode: "GB" },
      contact: { fullName: "Yeasin Arafat", email: "buyer@abc.example" },
    });
    expect(score).toBe(52);
    expect(missingItems({
      requirements: parsed,
      company: { name: "ABC Group", countryCode: "GB" },
      contact: { fullName: "Yeasin Arafat", email: "buyer@abc.example" },
    })).not.toContain("Product category");
  });
});

describe("transition payload", () => {
  it("requires a written reason", () => {
    expect(transitionSchema.safeParse({ to: "TRIAGE", reason: "" }).success).toBe(false);
  });

  it("accepts a documented decline", () => {
    const parsed = transitionSchema.safeParse({
      to: "DECLINED",
      reason: "Quantity is below a viable run.",
      decision: "DECLINE",
      declineReason: "QUANTITY_TOO_LOW",
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects an unknown decline code", () => {
    const parsed = transitionSchema.safeParse({
      to: "DECLINED",
      reason: "Not a good fit.",
      decision: "DECLINE",
      declineReason: "NOT_REAL",
    });
    expect(parsed.success).toBe(false);
  });
});
