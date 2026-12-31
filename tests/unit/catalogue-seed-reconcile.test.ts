import { describe, expect, it } from "vitest";
import { mergeCatalogueSeed } from "../../scripts/seed-southwest-catalog";

type CatalogueState = Parameters<typeof mergeCatalogueSeed>[0];

function minimalState(overrides: Record<string, unknown> = {}): CatalogueState {
  return {
    categories: [],
    brands: [],
    filters: [],
    products: [],
    requests: [],
    ...overrides,
  } as unknown as CatalogueState;
}

describe("mergeCatalogueSeed", () => {
  it("adds missing seed categories, filters and products without dropping existing data", () => {
    const existing = minimalState({
      brands: [
        {
          id: "brand-rexyl-core",
          name: "Rexyl SouthWest",
          slug: "rexyl",
          logoUrl: null,
          website: null,
          description: "Rexyl SouthWest catalogue",
          isActive: true,
          deletedAt: null,
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        },
      ],
      categories: [{ id: "cat-knit", depth: 1, name: "Garments (KNIT)" }],
      filters: [
        {
          id: "flt-common-colors",
          code: "colors",
          label: "Color",
          categoryId: null,
          inputType: "multi_select",
          options: ["Black 001", "Rexyl SouthWest"],
          sortOrder: 10,
          isActive: true,
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        },
      ],
      products: [{ id: "prod-existing", sku: "OLD-1", slug: "existing", name: "Existing Product" }],
      requests: [{ id: "req-1", requestedName: "Keep me" }],
    });

    const seed = minimalState({
      brands: [
        {
          id: "brand-rexyl-core",
          name: "Rexyl",
          slug: "rexyl",
          logoUrl: null,
          website: null,
          description: "Rexyl catalogue",
          isActive: true,
          deletedAt: null,
          createdAt: "2026-02-01T00:00:00.000Z",
          updatedAt: "2026-02-01T00:00:00.000Z",
        },
      ],
      categories: [
        { id: "cat-knit", depth: 1, name: "Garments (KNIT)" },
        { id: "cat-knit-t-shirt", parentId: "cat-knit", depth: 2, name: "T-shirt" },
      ],
      filters: [
        {
          id: "flt-common-colors",
          code: "colors",
          label: "Color",
          categoryId: null,
          inputType: "multi_select",
          options: ["Black 001", "White 101"],
          sortOrder: 10,
          isActive: true,
          createdAt: "2026-02-01T00:00:00.000Z",
          updatedAt: "2026-02-01T00:00:00.000Z",
        },
      ],
      products: [
        { id: "prod-existing", sku: "OLD-1", slug: "existing", name: "Existing Product" },
        {
          id: "prod-new",
          sku: "NEW-1",
          slug: "new-product",
          name: "Delray T-shirt",
          categoryId: "cat-knit-t-shirt",
          brandId: "brand-rexyl-core",
          images: [{ id: "img-1" }],
          variants: [{ id: "var-1" }],
        },
      ],
    });

    const first = mergeCatalogueSeed(existing, seed);

    expect(first.changed).toBe(true);
    expect(first.addedProducts).toBe(1);
    expect(first.addedCategories).toBe(1);
    expect(first.updatedFilters).toBe(1);
    expect(first.normalizedBrands).toBe(1);
    expect(first.state.brands[0]?.name).toBe("Rexyl");
    expect(first.state.brands[0]?.description).toBe("Rexyl catalogue");
    expect(first.state.categories.map((c) => c.id)).toContain("cat-knit-t-shirt");
    expect(first.state.filters[0]?.options).toEqual(["Black 001", "Rexyl", "White 101"]);
    // Existing product and requests are preserved; the new product is added.
    expect(first.state.products.find((p) => p.id === "prod-existing")?.name).toBe("Existing Product");
    expect(first.state.products.find((p) => p.id === "prod-new")?.images).toHaveLength(1);
    expect(first.state.requests).toEqual(existing.requests);

    // Running the same reconciliation again is a no-op.
    const second = mergeCatalogueSeed(first.state, seed);
    expect(second.changed).toBe(false);
    expect(second.addedProducts).toBe(0);
  });
});
