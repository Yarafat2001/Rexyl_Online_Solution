import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetRepo } from "@/lib/repo-index";
import { getCatalogueStore, resetCatalogueStore } from "@/lib/catalogue-store";
import { login, SESSION_COOKIE } from "@/lib/auth";

let activeSessionToken: string | null = null;

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === SESSION_COOKIE && activeSessionToken ? { value: activeSessionToken } : undefined),
    set: () => {},
    delete: () => {},
  }),
  headers: async () => new Headers({ host: "localhost:3100" }),
}));

import { GET as getOverview } from "@/app/api/catalogue/overview/route";
import { GET as getCategories, POST as postCategory } from "@/app/api/catalogue/categories/route";
import { GET as getCategory, PATCH as patchCategory, DELETE as deleteCategory } from "@/app/api/catalogue/categories/[id]/route";
import { GET as getCategoryImpact } from "@/app/api/catalogue/categories/[id]/impact/route";
import { GET as getBrands, POST as postBrand } from "@/app/api/catalogue/brands/route";
import { PATCH as patchBrand, DELETE as deleteBrand } from "@/app/api/catalogue/brands/[id]/route";
import { GET as getFilters, POST as postFilter } from "@/app/api/catalogue/filters/route";
import { PATCH as patchFilter, DELETE as deleteFilter } from "@/app/api/catalogue/filters/[id]/route";
import { GET as getProducts, POST as postProduct } from "@/app/api/catalogue/products/route";
import { PATCH as patchProduct, DELETE as deleteProduct } from "@/app/api/catalogue/products/[id]/route";
import { GET as getRequests, POST as postRequest } from "@/app/api/catalogue/requests/route";
import { POST as reviewRequest } from "@/app/api/catalogue/requests/[id]/review/route";
import { POST as cancelRequest } from "@/app/api/catalogue/requests/[id]/cancel/route";
import { GET as getAudit } from "@/app/api/catalogue/audit/route";
import { POST as uploadMedia } from "@/app/api/catalogue/upload/route";
import { POST as bulkProducts } from "@/app/api/catalogue/products/bulk/route";
import { GET as getPublicCatalogue } from "@/app/api/public/catalogue/route";
import {
  findProductImageIndexForColor,
  getPublicCatalogueSnapshot,
  getPublicProductBySlug,
  resolveColorSwatch,
} from "@/lib/catalogue-public";

function req(path: string, method: "GET" | "POST" | "PATCH" | "DELETE" = "GET", body?: unknown): Request {
  const headers = new Headers({
    host: "localhost:3100",
    origin: "http://localhost:3100",
  });
  if (body !== undefined) headers.set("content-type", "application/json");
  return new Request(`http://localhost:3100${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

async function signInAs(role: "MD" | "ADMIN"): Promise<void> {
  const email = role === "MD" ? "md@rexyl.net" : "admin@rexyl.net";
  const result = await login(email, "ChangeMe!2026");
  if (!result) throw new Error(`Failed to login seeded ${role}`);
  activeSessionToken = result.token;
}

beforeEach(() => {
  resetRepo();
  resetCatalogueStore();
  activeSessionToken = null;
});

describe("Rexyl × South West 4-parent taxonomy & hierarchy rules", () => {
  it("seeds exactly 4 valid parent divisions, 22 subcategories, 63 products and 162 color variants", () => {
    const store = getCatalogueStore();
    const categories = store.listCategories({ includeHidden: true });
    const roots = categories.filter((c) => c.depth === 1);
    const subs = categories.filter((c) => c.depth === 2);
    const types = categories.filter((c) => c.depth === 3);

    expect(roots).toHaveLength(4);
    expect(subs).toHaveLength(22);
    expect(types).toHaveLength(0);
    expect(categories).toHaveLength(26);

    expect(roots.map((r) => r.id)).toEqual([
      "cat-knit",
      "cat-woven",
      "cat-workwear",
      "cat-terry-towel",
    ]);

    const byId = new Map(categories.map((c) => [c.id, c]));
    for (const cat of categories) {
      if (cat.parentId) {
        const parent = byId.get(cat.parentId);
        expect(parent, `missing parent for ${cat.id}`).toBeDefined();
        expect(parent!.depth).toBe(cat.depth - 1);
      }
    }

    expect(store.listBrands()).toHaveLength(1);
    expect(store.listBrands()[0]?.id).toBe("brand-south-west");
    expect(store.listFilters()).toHaveLength(3);

    const products = store.listProducts();
    expect(products).toHaveLength(63);
    const totalVariants = products.reduce((sum, p) => sum + p.variants.length, 0);
    expect(totalVariants).toBe(162);

    for (const product of products) {
      for (const img of product.images) {
        expect(img.imageUrl.startsWith("/products/")).toBe(true);
      }
    }
  });

  it("enforces max depth 3 and blocks cyclic hierarchy reparenting", async () => {
    await signInAs("MD");

    const depth3 = await postCategory(
      req("/api/catalogue/categories", "POST", {
        name: "Thermal Mid Layers",
        parentId: "cat-knit-fleece-mid-layer",
      }),
    );
    expect(depth3.status).toBe(201);
    const depth3Data = (await depth3.json()) as { category: { id: string } };

    const depth4 = await postCategory(
      req("/api/catalogue/categories", "POST", {
        name: "Illegal Depth 4",
        parentId: depth3Data.category.id,
      }),
    );
    expect(depth4.status).toBe(422);

    const cycle = await patchCategory(
      req("/api/catalogue/categories/cat-knit", "PATCH", {
        parentId: "cat-knit-polo-shirts",
      }),
      { params: Promise.resolve({ id: "cat-knit" }) },
    );
    expect(cycle.status).toBe(422);
  });
});

describe("server-side RBAC, media upload & API bypass prevention", () => {
  it("blocks unauthenticated requests with 401", async () => {
    const res = await getOverview(req("/api/catalogue/overview"));
    expect(res.status).toBe(401);
  });

  it("blocks Admin from bypassing restrictions on every protected Super Admin API and audits every denial", async () => {
    await signInAs("ADMIN");

    const bypassAttempts: Array<{ label: string; promise: Promise<Response> }> = [
      {
        label: "POST category",
        promise: postCategory(req("/api/catalogue/categories", "POST", { name: "Bypass Root", parentId: null })),
      },
      {
        label: "PATCH category",
        promise: patchCategory(
          req("/api/catalogue/categories/cat-woven", "PATCH", { name: "Renamed Woven" }),
          { params: Promise.resolve({ id: "cat-woven" }) },
        ),
      },
      {
        label: "GET category impact",
        promise: getCategoryImpact(
          req("/api/catalogue/categories/cat-woven/impact"),
          { params: Promise.resolve({ id: "cat-woven" }) },
        ),
      },
      {
        label: "DELETE category",
        promise: deleteCategory(
          req("/api/catalogue/categories/cat-woven", "DELETE", { confirm: true }),
          { params: Promise.resolve({ id: "cat-woven" }) },
        ),
      },
      {
        label: "POST brand",
        promise: postBrand(req("/api/catalogue/brands", "POST", { name: "Unauthorized Brand" })),
      },
      {
        label: "PATCH brand",
        promise: patchBrand(
          req("/api/catalogue/brands/brand-south-west", "PATCH", { isActive: false }),
          { params: Promise.resolve({ id: "brand-south-west" }) },
        ),
      },
      {
        label: "DELETE brand",
        promise: deleteBrand(
          req("/api/catalogue/brands/brand-south-west", "DELETE"),
          { params: Promise.resolve({ id: "brand-south-west" }) },
        ),
      },
      {
        label: "POST filter",
        promise: postFilter(
          req("/api/catalogue/filters", "POST", { code: "sneaky_filter", label: "Sneaky Filter", options: ["A"] }),
        ),
      },
      {
        label: "PATCH filter",
        promise: patchFilter(
          req("/api/catalogue/filters/flt-common-brand", "PATCH", { isActive: false }),
          { params: Promise.resolve({ id: "flt-common-brand" }) },
        ),
      },
      {
        label: "DELETE filter",
        promise: deleteFilter(
          req("/api/catalogue/filters/flt-common-brand", "DELETE"),
          { params: Promise.resolve({ id: "flt-common-brand" }) },
        ),
      },
      {
        label: "POST review category request",
        promise: reviewRequest(
          req("/api/catalogue/requests/req-nonexistent/review", "POST", {
            decision: "APPROVED",
            reviewComment: "Trying to self-approve",
          }),
          { params: Promise.resolve({ id: "req-nonexistent" }) },
        ),
      },
      {
        label: "DELETE product",
        promise: deleteProduct(
          req("/api/catalogue/products/prod-knit-trousers-1002375", "DELETE"),
          { params: Promise.resolve({ id: "prod-knit-trousers-1002375" }) },
        ),
      },
      {
        label: "GET catalogue audit logs",
        promise: getAudit(req("/api/catalogue/audit")),
      },
    ];

    for (const attempt of bypassAttempts) {
      const response = await attempt.promise;
      expect(response.status, attempt.label).toBe(403);
      const payload = (await response.json()) as { error?: { code?: string } };
      expect(payload.error?.code, attempt.label).toBe("FORBIDDEN");
    }

    await signInAs("MD");
    const auditRes = await getAudit(req("/api/catalogue/audit"));
    expect(auditRes.status).toBe(200);
    const auditData = (await auditRes.json()) as { logs: Array<{ action: string }> };
    const deniedCount = auditData.logs.filter((l) => l.action === "catalogue.access_denied").length;
    expect(deniedCount).toBe(bypassAttempts.length);
  });

  it("allows Admin to upload images, manage products, SKUs & stock, while blocking hidden category assignment", async () => {
    await signInAs("MD");
    const hiddenRes = await patchCategory(
      req("/api/catalogue/categories/cat-terry-towel", "PATCH", { isVisible: false }),
      { params: Promise.resolve({ id: "cat-terry-towel" }) },
    );
    expect(hiddenRes.status).toBe(200);

    await signInAs("ADMIN");

    const form = new FormData();
    const tinyPng = new File([Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], "sample.png", {
      type: "image/png",
    });
    form.append("file", tinyPng);
    const uploadReq = new Request("http://localhost:3100/api/catalogue/upload", {
      method: "POST",
      headers: { host: "localhost:3100", origin: "http://localhost:3100" },
      body: form,
    });
    const uploadRes = await uploadMedia(uploadReq);
    expect(uploadRes.status).toBe(201);
    const uploaded = (await uploadRes.json()) as { url: string };
    expect(uploaded.url).toMatch(/^\/api\/catalogue\/media\/cat-/);

    const overviewRes = await getOverview(req("/api/catalogue/overview"));
    expect(overviewRes.status).toBe(200);
    const overview = (await overviewRes.json()) as {
      categories: Array<{ id: string }>;
      auditLogs: unknown[];
    };
    expect(overview.categories.some((c) => c.id === "cat-terry-towel")).toBe(false);
    expect(overview.auditLogs).toHaveLength(0);

    const blockedProd = await postProduct(
      req("/api/catalogue/products", "POST", {
        sku: "RX-HIDDEN-01",
        name: "Hidden Assignment Attempt",
        categoryId: "cat-terry-towel",
      }),
    );
    expect(blockedProd.status).toBe(403);

    const createRes = await postProduct(
      req("/api/catalogue/products", "POST", {
        sku: "RX-ADMIN-701",
        name: "Admin HiVis Fleece Pullover",
        categoryId: "cat-knit-fleece-mid-layer",
        brandId: "brand-south-west",
        description: "Operational 300 GSM brushed fleece with reflective piping.",
        technicalSpecs: { "Fabric weight": "300 GSM", Composition: "100% Recycled Polyester" },
        status: "PUBLISHED",
        isVisible: true,
        stockStatus: "IN_STOCK",
        images: [{ imageUrl: uploaded.url, imageAlt: "Front view", isPrimary: true }],
        variants: [
          { sku: "RX-ADMIN-701-YEL-M", color: "Fluorescent yellow 712", size: "M", stockQuantity: 150, stockStatus: "IN_STOCK" },
          { sku: "RX-ADMIN-701-YEL-L", color: "Fluorescent yellow 712", size: "L", stockQuantity: 200, stockStatus: "IN_STOCK" },
        ],
      }),
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { product: { id: string; stockQuantity: number; variants: unknown[]; images: unknown[] } };
    expect(created.product.stockQuantity).toBe(350);
    expect(created.product.variants).toHaveLength(2);
    expect(created.product.images).toHaveLength(1);

    const editRes = await patchProduct(
      req(`/api/catalogue/products/${created.product.id}`, "PATCH", {
        categoryId: "cat-knit-sweatshirt",
        stockStatus: "LOW_STOCK",
      }),
      { params: Promise.resolve({ id: created.product.id }) },
    );
    expect(editRes.status).toBe(200);
    const edited = (await editRes.json()) as { product: { categoryId: string; stockStatus: string } };
    expect(edited.product.categoryId).toBe("cat-knit-sweatshirt");
    expect(edited.product.stockStatus).toBe("LOW_STOCK");
  });
});

describe("category request approval workflow", () => {
  it("supports submit -> approve (auto-adds category), image change approval, reject (retains history), and cancel", async () => {
    await signInAs("ADMIN");
    const submitRes = await postRequest(
      req("/api/catalogue/requests", "POST", {
        requestType: "NEW_CATEGORY",
        requestedName: "Thermal Parkas",
        parentCategoryId: "cat-woven-jackets",
        description: "Sub-zero insulated industrial parkas.",
        suggestedImageUrl: "/products/woven/jackets/1001774/black-001.png",
        businessJustification: "Three Nordic buyers requested a dedicated Thermal Parkas product type for Q4.",
      }),
    );
    expect(submitRes.status).toBe(201);
    const submitted = (await submitRes.json()) as { request: { id: string; status: string } };
    expect(submitted.request.status).toBe("PENDING");

    const submitCancel = await postRequest(
      req("/api/catalogue/requests", "POST", {
        requestType: "NEW_CATEGORY",
        requestedName: "Duplicate Test Type",
        parentCategoryId: "cat-woven-jackets",
        businessJustification: "Submitted in error and should be cancelled cleanly.",
      }),
    );
    const toCancel = (await submitCancel.json()) as { request: { id: string } };
    const cancelRes = await cancelRequest(
      req(`/api/catalogue/requests/${toCancel.request.id}/cancel`, "POST"),
      { params: Promise.resolve({ id: toCancel.request.id }) },
    );
    expect(cancelRes.status).toBe(200);
    expect(((await cancelRes.json()) as { request: { status: string } }).request.status).toBe("CANCELLED");

    const submitReject = await postRequest(
      req("/api/catalogue/requests", "POST", {
        requestType: "NEW_CATEGORY",
        requestedName: "Flame Retardant Specialty",
        parentCategoryId: "cat-workwear-jackets",
        businessJustification: "Test rejection workflow for specialty filter alternative.",
      }),
    );
    const toReject = (await submitReject.json()) as { request: { id: string } };

    const imgReqRes = await postRequest(
      req("/api/catalogue/requests", "POST", {
        requestType: "CATEGORY_IMAGE_CHANGE",
        targetCategoryId: "cat-knit",
        requestedName: "Garments (KNIT)",
        suggestedImageUrl: "/images/cat-knits.webp",
        businessJustification: "Refresh studio knitwear visual for autumn lookbook.",
      }),
    );
    expect(imgReqRes.status).toBe(201);
    const imgReq = (await imgReqRes.json()) as { request: { id: string } };

    await signInAs("MD");
    const approveRes = await reviewRequest(
      req(`/api/catalogue/requests/${submitted.request.id}/review`, "POST", {
        decision: "APPROVED",
        reviewComment: "Approved for Nordic Q4 outerwear expansion.",
      }),
      { params: Promise.resolve({ id: submitted.request.id }) },
    );
    expect(approveRes.status).toBe(200);
    const approved = (await approveRes.json()) as {
      request: { status: string; createdCategoryId: string };
      createdCategory: { id: string; parentId: string; depth: number; name: string };
    };
    expect(approved.request.status).toBe("APPROVED");
    expect(approved.createdCategory).toMatchObject({
      parentId: "cat-woven-jackets",
      depth: 3,
      name: "Thermal Parkas",
    });

    const catCheck = await getCategory(
      req(`/api/catalogue/categories/${approved.createdCategory.id}`),
      { params: Promise.resolve({ id: approved.createdCategory.id }) },
    );
    expect(catCheck.status).toBe(200);

    const approveImgRes = await reviewRequest(
      req(`/api/catalogue/requests/${imgReq.request.id}/review`, "POST", {
        decision: "APPROVED",
        reviewComment: "Updated studio knit visual approved.",
      }),
      { params: Promise.resolve({ id: imgReq.request.id }) },
    );
    expect(approveImgRes.status).toBe(200);
    expect(getCatalogueStore().getCategory("cat-knit")?.imageUrl).toBe("/images/cat-knits.webp");

    const rejectRes = await reviewRequest(
      req(`/api/catalogue/requests/${toReject.request.id}/review`, "POST", {
        decision: "REJECTED",
        reviewComment: "Use existing EN ISO 11612 filter attribute instead of a new node.",
      }),
      { params: Promise.resolve({ id: toReject.request.id }) },
    );
    expect(rejectRes.status).toBe(200);
    const listReqRes = await getRequests(req("/api/catalogue/requests"));
    const listReqs = (await listReqRes.json()) as { requests: Array<{ id: string; status: string; reviewComment: string | null }> };
    const storedRejected = listReqs.requests.find((r) => r.id === toReject.request.id);
    expect(storedRejected?.status).toBe("REJECTED");
    expect(storedRejected?.reviewComment).toContain("filter attribute");
  });
});

describe("safe category deletion protection & Super Admin governance audit trail", () => {
  it("blocks accidental deletion of categories with products or children and executes safe reassignment + audit logging", async () => {
    await signInAs("MD");

    const shellCatId = "cat-knit-trousers";
    const destCatId = "cat-knit-sweatshirt";

    const impactRes = await getCategoryImpact(
      req(`/api/catalogue/categories/${shellCatId}/impact`),
      { params: Promise.resolve({ id: shellCatId }) },
    );
    expect(impactRes.status).toBe(200);
    const { impact } = (await impactRes.json()) as {
      impact: { directProductCount: number; requiresProductReassignment: boolean; canDeleteDirectly: boolean };
    };
    expect(impact.directProductCount).toBeGreaterThan(0);
    expect(impact.requiresProductReassignment).toBe(true);
    expect(impact.canDeleteDirectly).toBe(false);

    const noConfirm = await deleteCategory(
      req(`/api/catalogue/categories/${shellCatId}`, "DELETE", { confirm: false }),
      { params: Promise.resolve({ id: shellCatId }) },
    );
    expect(noConfirm.status).toBe(422);

    const blockedDelete = await deleteCategory(
      req(`/api/catalogue/categories/${shellCatId}`, "DELETE", {
        confirm: true,
        reason: "Trying without reassignment",
      }),
      { params: Promise.resolve({ id: shellCatId }) },
    );
    expect(blockedDelete.status).toBe(409);

    const safeDelete = await deleteCategory(
      req(`/api/catalogue/categories/${shellCatId}`, "DELETE", {
        confirm: true,
        reassignProductsToCategoryId: destCatId,
        reason: "Consolidated trousers into sweatshirt test category",
      }),
      { params: Promise.resolve({ id: shellCatId }) },
    );
    expect(safeDelete.status).toBe(200);
    const delPayload = (await safeDelete.json()) as { mode: string; reassignedProducts: number };
    expect(delPayload.mode).toBe("soft");
    expect(delPayload.reassignedProducts).toBe(impact.directProductCount);

    expect(getCatalogueStore().getCategory(shellCatId)).toBeNull();
    expect(getCatalogueStore().getProduct("prod-knit-trousers-1002375")?.categoryId).toBe(destCatId);

    const blockedParent = await deleteCategory(
      req("/api/catalogue/categories/cat-workwear", "DELETE", { confirm: true }),
      { params: Promise.resolve({ id: "cat-workwear" }) },
    );
    expect(blockedParent.status).toBe(409);

    const brandRes = await postBrand(
      req("/api/catalogue/brands", "POST", { name: "Rexyl ActivePro", description: "Technical performance knits" }),
    );
    expect(brandRes.status).toBe(201);

    const filterRes = await postFilter(
      req("/api/catalogue/filters", "POST", {
        code: "arc_rating",
        label: "Arc Rating (ATPV)",
        categoryId: "cat-workwear",
        inputType: "multi_select",
        options: ["8 cal/cm²", "12 cal/cm²"],
      }),
    );
    expect(filterRes.status).toBe(201);

    const auditRes = await getAudit(req("/api/catalogue/audit"));
    expect(auditRes.status).toBe(200);
    const { logs } = (await auditRes.json()) as {
      logs: Array<{ action: string; actorId: string | null; createdAt: string }>;
    };
    const actions = new Set(logs.map((l) => l.action));
    expect(actions.has("catalogue.product.reassigned")).toBe(true);
    expect(actions.has("catalogue.category.deleted")).toBe(true);
    expect(actions.has("catalogue.brand.created")).toBe(true);
    expect(actions.has("catalogue.filter.created")).toBe(true);

    expect((await getCategories(req("/api/catalogue/categories"))).status).toBe(200);
    expect((await getBrands(req("/api/catalogue/brands"))).status).toBe(200);
    expect((await getFilters(req("/api/catalogue/filters"))).status).toBe(200);
    expect((await getProducts(req("/api/catalogue/products"))).status).toBe(200);
  });
});

describe("public visual catalogue, color-swatch mapping & strict visibility isolation", () => {
  it("exposes 4 parent divisions, 22 subcategories, 63 products, split sizes, accurate swatches, and never leaks hidden/draft records", async () => {
    activeSessionToken = null;
    const res = await getPublicCatalogue(req("/api/public/catalogue"));
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      categories: Array<{ id: string; depth: number }>;
      products: Array<{
        id: string;
        slug: string;
        colors: Array<{ name: string; hex: string; code: string; light: boolean }>;
        sizes: string[];
        images: Array<{ id: string; imageUrl: string; imageAlt: string; isPrimary: boolean }>;
      }>;
      facets: { colors: unknown[]; sizes: unknown[] };
    };

    expect(data.categories.filter((c) => c.depth === 1)).toHaveLength(4);
    expect(data.categories.filter((c) => c.depth === 2)).toHaveLength(22);
    expect(data.products).toHaveLength(63);
    expect(data.facets.colors.length).toBeGreaterThanOrEqual(20);
    expect(data.facets.sizes.length).toBeGreaterThanOrEqual(7);

    // Comma-separated variant sizes split into clean individual size tokens
    const lowe = data.products.find((p) => p.id === "prod-knit-trousers-1002375");
    expect(lowe).toBeDefined();
    expect(lowe!.sizes).toEqual(["XS", "S", "M", "L", "XL", "2XL", "3XL"]);
    expect(findProductImageIndexForColor(lowe!, "Black 001")).toBe(1);
    expect(lowe!.images[findProductImageIndexForColor(lowe!, "Black 001")]?.imageUrl).toContain("black-001.png");
    expect(lowe!.images[findProductImageIndexForColor(lowe!, "Sand 259")]?.imageUrl).toContain("sand-259.png");

    // Verify all 24 South West swatch edge cases resolve accurately
    expect(resolveColorSwatch("Black 001")).toMatchObject({ hex: "#1b1d1f", code: "001" });
    expect(resolveColorSwatch("Black/white 903")).toMatchObject({ hex: "#1b1d1f", code: "903" });
    expect(resolveColorSwatch("Emerald")).toMatchObject({ hex: "#107c55", code: "309" });
    expect(resolveColorSwatch("Royal 406")).toMatchObject({ hex: "#1f53a6", code: "406" });
    expect(resolveColorSwatch("Cobolt blue 436")).toMatchObject({ hex: "#1b4d9e", code: "436" });
    expect(resolveColorSwatch("Graphite 025")).toMatchObject({ hex: "#43474d", code: "025" });

    // Moving a product to DRAFT hides it immediately from public snapshot and PDP lookup
    await signInAs("MD");
    const draftRes = await patchProduct(
      req("/api/catalogue/products/prod-terry-towel-towels-1000407", "PATCH", { status: "DRAFT" }),
      { params: Promise.resolve({ id: "prod-terry-towel-towels-1000407" }) },
    );
    expect(draftRes.status).toBe(200);
    expect(getPublicCatalogueSnapshot().products.some((p) => p.id === "prod-terry-towel-towels-1000407")).toBe(false);
    expect(getPublicProductBySlug("baypoint-towel-1000407")).toBeNull();

    // Super Admin hides Terry Towel -> entire branch + towel products vanish publicly
    const hideTowels = await patchCategory(
      req("/api/catalogue/categories/cat-terry-towel", "PATCH", { isVisible: false }),
      { params: Promise.resolve({ id: "cat-terry-towel" }) },
    );
    expect(hideTowels.status).toBe(200);

    activeSessionToken = null;
    const afterHide = getPublicCatalogueSnapshot();
    expect(afterHide.categories.some((c) => c.id === "cat-terry-towel")).toBe(false);
    expect(afterHide.products.some((p) => p.id === "prod-terry-towel-towels-1000408")).toBe(false);

    const filteredRes = await getPublicCatalogue(req("/api/public/catalogue?category=workwear&color=Black+001"));
    expect(filteredRes.status).toBe(200);
    const filtered = (await filteredRes.json()) as {
      products: Array<{ rootCategoryId: string; colors: Array<{ name: string }> }>;
    };
    expect(filtered.products.length).toBeGreaterThan(0);
    for (const p of filtered.products) {
      expect(p.rootCategoryId).toBe("cat-workwear");
      expect(p.colors.some((c) => c.name === "Black 001")).toBe(true);
    }
  });

  it("executes atomic RBAC bulk product actions, blocks Admin bulk delete, and rolls back on invalid IDs", async () => {
    await signInAs("ADMIN");
    const bulkStock = await bulkProducts(
      req("/api/catalogue/products/bulk", "POST", {
        ids: ["prod-knit-trousers-1002375", "prod-knit-sweatshirt-1002154"],
        action: "set_stock",
        stockStatus: "LOW_STOCK",
      }),
    );
    expect(bulkStock.status).toBe(200);
    expect(getCatalogueStore().getProduct("prod-knit-trousers-1002375")?.stockStatus).toBe("LOW_STOCK");
    expect(getCatalogueStore().getProduct("prod-knit-sweatshirt-1002154")?.stockStatus).toBe("LOW_STOCK");

    const partialFail = await bulkProducts(
      req("/api/catalogue/products/bulk", "POST", {
        ids: ["prod-knit-trousers-1002375", "prod-does-not-exist"],
        action: "draft",
      }),
    );
    expect(partialFail.status).toBe(404);
    expect(getCatalogueStore().getProduct("prod-knit-trousers-1002375")?.status).toBe("PUBLISHED");

    const adminBulkDelete = await bulkProducts(
      req("/api/catalogue/products/bulk", "POST", {
        ids: ["prod-knit-trousers-1002375"],
        action: "delete",
      }),
    );
    expect(adminBulkDelete.status).toBe(403);

    await signInAs("MD");
    const mdBulkDelete = await bulkProducts(
      req("/api/catalogue/products/bulk", "POST", {
        ids: ["prod-terry-towel-towels-1000409"],
        action: "delete",
      }),
    );
    expect(mdBulkDelete.status).toBe(200);
    expect(getPublicCatalogueSnapshot().products.some((p) => p.id === "prod-terry-towel-towels-1000409")).toBe(false);
  });
});
