import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildNewCatalogueState,
  loadCsvRows,
  mergeCatalogueSeed,
} from "../../scripts/seed-southwest-catalog";
import { productCategoryIds } from "@/domain/catalogue";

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
          slug: "rexyl-southwest",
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
    expect(first.state.brands[0]?.slug).toBe("rexyl");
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

  it("collapses legacy duplicate style copies, preserves canonical edits, and merges media + memberships", () => {
    const baseProduct = {
      brandId: "brand-rexyl-core",
      description: "Delray T-shirt (T-shirt) — 1 colorway available.",
      technicalSpecs: {
        "Base SKU": "1000186",
        Category: "T-shirt",
        Group: "Garments (KNIT)",
        Sizes: "S, M",
      },
      status: "PUBLISHED",
      isVisible: true,
      stockStatus: "IN_STOCK",
      createdBy: null,
      updatedBy: null,
      deletedAt: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };
    const canonical = {
      ...baseProduct,
      id: "prod-knit-t-shirt-1000186",
      sku: "1000186",
      name: "Delray T-shirt",
      slug: "delray-t-shirt-1000186",
      categoryId: "cat-knit-t-shirt",
      description: "Admin polished Delray copy.",
      attributes: { colors: ["Black 001"], size: ["S", "M"] },
      stockQuantity: 100,
      images: [
        {
          id: "img-knit-black",
          imageUrl: "/products/knit/t-shirt/1000186/black-001.png",
          imageAlt: "Delray T-shirt - Black 001",
          imageSourceUrl: null,
          sortOrder: 0,
          isPrimary: true,
          updatedAt: "2026-01-01T00:00:00.000Z",
        },
      ],
      variants: [
        {
          id: "var-knit-black",
          sku: "1000186-BLACK-001",
          color: "Black 001",
          size: "S",
          stockQuantity: 100,
          stockStatus: "IN_STOCK",
          attributes: {},
        },
      ],
    };
    const duplicate = {
      ...baseProduct,
      id: "prod-workwear-t-shirt-1000186",
      sku: "1000186-workwear-t-shirt",
      name: "Delray T-shirt",
      slug: "delray-t-shirt-workwear-t-shirt-1000186",
      categoryId: "cat-workwear-t-shirt",
      description: "Delray T-shirt (T-shirt) — 2 colorways available.",
      attributes: { colors: ["Black 001", "White 101"], size: ["S", "M", "L"] },
      stockQuantity: 200,
      images: [
        {
          id: "img-workwear-black",
          imageUrl: "/products/workwear/t-shirt/1000186/black-001.png",
          imageAlt: "Delray T-shirt - Black 001",
          imageSourceUrl: null,
          sortOrder: 0,
          isPrimary: true,
          updatedAt: "2026-01-01T00:00:00.000Z",
        },
        {
          id: "img-workwear-white",
          imageUrl: "/products/workwear/t-shirt/1000186/white-101.png",
          imageAlt: "Delray T-shirt - White 101",
          imageSourceUrl: null,
          sortOrder: 1,
          isPrimary: false,
          updatedAt: "2026-01-01T00:00:00.000Z",
        },
      ],
      variants: [
        {
          id: "var-workwear-black",
          sku: "1000186-workwear-t-shirt-BLACK-001",
          color: "Black 001",
          size: "S",
          stockQuantity: 100,
          stockStatus: "IN_STOCK",
          attributes: {},
        },
        {
          id: "var-workwear-white",
          sku: "1000186-workwear-t-shirt-WHITE-101",
          color: "White 101",
          size: "S",
          stockQuantity: 100,
          stockStatus: "IN_STOCK",
          attributes: {},
        },
      ],
    };
    const existing = minimalState({
      brands: [
        {
          id: "brand-rexyl-core",
          name: "Rexyl",
          slug: "rexyl",
          logoUrl: null,
          website: null,
          description: null,
          isActive: true,
          deletedAt: null,
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        },
      ],
      categories: [
        { id: "cat-knit", parentId: null, depth: 1, name: "Garments (KNIT)", deletedAt: null },
        {
          id: "cat-knit-t-shirt",
          parentId: "cat-knit",
          depth: 2,
          name: "T-shirt",
          deletedAt: null,
        },
        { id: "cat-workwear", parentId: null, depth: 1, name: "Garments (WORKWEAR)", deletedAt: null },
        {
          id: "cat-workwear-t-shirt",
          parentId: "cat-workwear",
          depth: 2,
          name: "T-shirt",
          deletedAt: null,
        },
      ],
      products: [canonical, duplicate],
    });

    const seedProduct = {
      ...structuredClone(canonical),
      id: "prod-knit-t-shirt-1000186",
      additionalCategoryIds: ["cat-workwear-t-shirt"],
      description: "Delray T-shirt (T-shirt) — 2 colorways available.",
      attributes: { colors: ["Black 001", "White 101"], size: ["S", "M", "L"] },
      stockQuantity: 200,
      images: [
        structuredClone(canonical.images[0]),
        structuredClone(duplicate.images[1]),
      ],
      variants: [
        structuredClone(canonical.variants[0]),
        {
          ...structuredClone(duplicate.variants[1]),
          id: "var-seed-white",
          sku: "1000186-WHITE-101",
        },
      ],
    };
    const seed = minimalState({
      brands: existing.brands,
      categories: existing.categories,
      products: [seedProduct],
    });

    const first = mergeCatalogueSeed(existing, seed);
    expect(first.changed).toBe(true);
    expect(first.removedDuplicates).toBe(1);
    expect(first.mergedCategoryMemberships).toBe(1);
    expect(first.state.products).toHaveLength(1);

    const merged = first.state.products[0]!;
    expect(merged.id).toBe("prod-knit-t-shirt-1000186");
    expect(merged.categoryId).toBe("cat-knit-t-shirt");
    expect(merged.additionalCategoryIds).toEqual(["cat-workwear-t-shirt"]);
    expect(productCategoryIds(merged)).toEqual(["cat-knit-t-shirt", "cat-workwear-t-shirt"]);
    expect(merged.description).toBe("Admin polished Delray copy.");
    expect(merged.attributes.colors).toEqual(["Black 001", "White 101"]);
    expect(merged.attributes.size).toEqual(["S", "M", "L"]);
    expect(merged.images).toHaveLength(2);
    // Canonical primary asset is kept; missing color comes from the duplicate.
    expect(merged.images.find((image) => image.isPrimary)?.imageUrl).toBe(
      "/products/knit/t-shirt/1000186/black-001.png",
    );
    expect(merged.images.map((image) => image.imageUrl)).toContain(
      "/products/workwear/t-shirt/1000186/white-101.png",
    );
    expect(merged.variants).toHaveLength(2);
    expect(merged.variants.map((variant) => variant.sku).sort()).toEqual([
      "1000186-BLACK-001",
      "1000186-WHITE-101",
    ]);
    expect(merged.stockQuantity).toBe(200);

    // Reconciling a second time is a pure no-op.
    const second = mergeCatalogueSeed(first.state, seed);
    expect(second.changed).toBe(false);
    expect(second.removedDuplicates).toBe(0);
    expect(second.mergedCategoryMemberships).toBe(0);
    expect(second.state.products).toHaveLength(1);
  });
});

describe("CSV catalogue seed style collapsing", () => {
  const csvPath = path.resolve(process.cwd(), "db/seeds/rexyl_south_west_catalog_fixed.csv");

  it("builds one canonical product per style with merged memberships and media", () => {
    const rows = loadCsvRows(csvPath);
    const state = buildNewCatalogueState(rows, []);

    const expectedStyleKeys = new Set(
      rows.map(
        (row) =>
          `${row.sku.trim().toLowerCase()}::${row.productName.trim().toLowerCase().replace(/\s+/g, " ")}`,
      ),
    );

    expect(state.products).toHaveLength(expectedStyleKeys.size);
    expect(state.products).toHaveLength(69);
    expect(new Set(state.products.map((product) => product.sku.toLowerCase())).size).toBe(69);
    for (const product of state.products) {
      const memberships = productCategoryIds(product);
      expect(new Set(memberships).size).toBe(memberships.length);
      expect(memberships.every((categoryId) => state.categories.some((c) => c.id === categoryId))).toBe(
        true,
      );
      const variantSkus = product.variants.map((variant) => variant.sku.toLowerCase());
      expect(new Set(variantSkus).size).toBe(variantSkus.length);
      const imageUrls = product.images.map((image) => image.imageUrl);
      expect(new Set(imageUrls).size).toBe(imageUrls.length);
    }

    const delray = state.products.find((product) => product.name === "Delray T-shirt");
    expect(delray).toBeDefined();
    expect(productCategoryIds(delray!)).toEqual([
      "cat-knit-t-shirt",
      "cat-workwear-t-shirt",
    ]);
    expect(delray!.images).toHaveLength(9);
    expect(delray!.variants).toHaveLength(9);

    const coronado = state.products.find((product) => product.name === "Coronado Polo");
    expect(coronado).toBeDefined();
    expect(productCategoryIds(coronado!)).toEqual([
      "cat-knit-polo-shirts",
      "cat-woven-shirts-blouses",
      "cat-workwear-polo-shirts",
    ]);
    expect(coronado!.images).toHaveLength(3);
    expect(coronado!.variants).toHaveLength(3);

    const elton = state.products.find((product) => product.name === "Elton Chefs Coat");
    expect(elton).toBeDefined();
    expect(productCategoryIds(elton!)).toEqual([
      "cat-woven-jackets",
      "cat-workwear-jackets",
    ]);
    expect(elton!.images).toHaveLength(3);
    expect(elton!.variants.map((variant) => variant.sku).sort()).toEqual([
      "1001774-BLACK",
      "1001774-BLACK-001",
      "1001774-WHITE-101",
    ]);
  });
});
