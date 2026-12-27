import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetCatalogueStore, getCatalogueStore, type CatalogueStore } from "@/lib/catalogue-store";
import { resetRepo } from "@/lib/repo-index";
import { MemoryRepository } from "@/lib/repo-memory";
import type { NewBriefInput } from "@/lib/repo";
import type { StaffUser } from "@/lib/types";

const actor: StaffUser = {
  id: "staff-persistence-md",
  email: "md@rexyl.net",
  fullName: "Persistence MD",
  role: "MD",
  isActive: true,
  mfaEnabled: false,
};

const briefPayload: NewBriefInput = {
  company: { name: "Persistence Buyer AB", website: "persistence-buyer.example", countryCode: "SE" },
  contact: { fullName: "Persistent Buyer", email: "buyer@persistence-buyer.example", roleTitle: "Sourcing Manager" },
  requirements: {
    category: "KNITS",
    quantityBand: "1000_5000",
    destinationCountry: "SE",
    timeline: "STANDARD",
    fabricSourcing: "REXYL",
    techPackReady: true,
    sampleRequired: true,
    notes: "A complete test requirement used to verify durable local persistence.",
  },
  source: "Test",
};

let dataDir: string;
let previousDataDir: string | undefined;

beforeEach(() => {
  previousDataDir = process.env.REXYL_DATA_DIR;
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "rexyl-persistence-"));
  process.env.REXYL_DATA_DIR = dataDir;
  resetRepo();
  resetCatalogueStore();
});

afterEach(() => {
  resetRepo();
  resetCatalogueStore();
  if (previousDataDir === undefined) delete process.env.REXYL_DATA_DIR;
  else process.env.REXYL_DATA_DIR = previousDataDir;
  fs.rmSync(dataDir, { recursive: true, force: true });
});

async function freshCatalogue(): Promise<CatalogueStore> {
  resetCatalogueStore();
  const store = getCatalogueStore();
  await store.whenReady();
  return store;
}

describe("catalogue durable persistence", () => {
  it("persists category create, update, and transactional delete across reloads", async () => {
    let store = await freshCatalogue();
    const created = await store.createCategory(actor, { name: "Persistence Knits" });

    store = await freshCatalogue();
    expect(store.getCategory(created.id)).toMatchObject({ name: "Persistence Knits", parentId: null });

    await store.updateCategory(actor, created.id, { name: "Persistence Knits Updated", description: "saved" });
    store = await freshCatalogue();
    expect(store.getCategory(created.id)).toMatchObject({ name: "Persistence Knits Updated", description: "saved" });

    const child = await store.createCategory(actor, { name: "Persistence Child", parentId: created.id });
    const target = await store.createCategory(actor, { name: "Persistence Target" });
    const product = await store.createProduct(actor, {
      sku: "PERSIST-DEL-001",
      name: "Persisted Delete Product",
      categoryId: created.id,
      status: "DRAFT",
    });

    await expect(store.deleteCategory(actor, created.id, { confirm: true })).rejects.toThrow(/product/i);
    store = await freshCatalogue();
    expect(store.getCategory(created.id)).not.toBeNull();
    expect(store.getProduct(product.id)?.categoryId).toBe(created.id);

    const result = await store.deleteCategory(actor, created.id, {
      confirm: true,
      reassignProductsToCategoryId: target.id,
      reassignChildrenToCategoryId: null,
      reason: "Persistence test deletion",
    });
    expect(result).toMatchObject({ mode: "soft", reassignedProducts: 1, reassignedChildren: 1 });

    store = await freshCatalogue();
    expect(store.getCategory(created.id)).toBeNull();
    expect(store.getProduct(product.id)?.categoryId).toBe(target.id);
    expect(store.getCategory(child.id)?.parentId).toBeNull();
  });

  it("persists brand create, update, and delete across reloads", async () => {
    let store = await freshCatalogue();
    const brand = await store.createBrand(actor, { name: "Persistence Brand", website: "https://brand.example" });

    store = await freshCatalogue();
    expect(store.listBrands({ includeInactive: true }).find((b) => b.id === brand.id)).toMatchObject({
      name: "Persistence Brand",
      isActive: true,
    });

    await store.updateBrand(actor, brand.id, { name: "Persistence Brand Renamed", isActive: false });
    store = await freshCatalogue();
    expect(store.listBrands({ includeInactive: true }).find((b) => b.id === brand.id)).toMatchObject({
      name: "Persistence Brand Renamed",
      isActive: false,
    });

    await store.deleteBrand(actor, brand.id);
    store = await freshCatalogue();
    expect(store.listBrands({ includeInactive: true }).find((b) => b.id === brand.id)).toBeUndefined();
  });

  it("persists filter create, update, and delete across reloads", async () => {
    let store = await freshCatalogue();
    const filter = await store.createFilter(actor, {
      code: "persist_fabric",
      label: "Persistence Fabric",
      options: ["Cotton"],
    });

    store = await freshCatalogue();
    expect(store.listFilters().find((f) => f.id === filter.id)).toMatchObject({
      label: "Persistence Fabric",
      options: ["Cotton"],
    });

    await store.updateFilter(actor, filter.id, { label: "Persistence Fabric Updated", options: ["Cotton", "Wool"] });
    store = await freshCatalogue();
    expect(store.listFilters().find((f) => f.id === filter.id)).toMatchObject({
      label: "Persistence Fabric Updated",
      options: ["Cotton", "Wool"],
    });

    await store.deleteFilter(actor, filter.id);
    store = await freshCatalogue();
    expect(store.listFilters().some((f) => f.id === filter.id)).toBe(false);
  });

  it("persists product create, update, bulk actions, and delete across reloads", async () => {
    let store = await freshCatalogue();
    const category = store.listCategories()[0]!;
    const product = await store.createProduct(actor, {
      sku: "PERSIST-PROD-001",
      name: "Persisted Product",
      categoryId: category.id,
      status: "DRAFT",
      stockQuantity: 5,
    });

    store = await freshCatalogue();
    expect(store.getProduct(product.id)).toMatchObject({ sku: "PERSIST-PROD-001", stockQuantity: 5 });

    await store.updateProduct(actor, product.id, {
      name: "Persisted Product Updated",
      status: "PUBLISHED",
      isVisible: true,
      stockQuantity: 12,
    });
    store = await freshCatalogue();
    expect(store.getProduct(product.id)).toMatchObject({
      name: "Persisted Product Updated",
      status: "PUBLISHED",
      isVisible: true,
      stockQuantity: 12,
    });

    const bulk = await store.bulkUpdateProducts(actor, { ids: [product.id], action: "draft" });
    expect(bulk.affected).toBe(1);
    store = await freshCatalogue();
    expect(store.getProduct(product.id)).toMatchObject({ status: "DRAFT", isVisible: false });

    await store.deleteProduct(actor, product.id);
    store = await freshCatalogue();
    expect(store.getProduct(product.id)).toBeNull();
  });

  it("persists category request submit, cancel, approval, and image-change approval across reloads", async () => {
    let store = await freshCatalogue();
    const cancelledRequest = await store.submitCategoryRequest(actor, {
      requestType: "NEW_CATEGORY",
      requestedName: "Persistence Cancelled Category",
      businessJustification: "Planned expansion.",
    });

    store = await freshCatalogue();
    expect(store.listCategoryRequests().find((r) => r.id === cancelledRequest.id)).toMatchObject({ status: "PENDING" });

    await store.cancelCategoryRequest(actor, cancelledRequest.id);
    store = await freshCatalogue();
    expect(store.listCategoryRequests().find((r) => r.id === cancelledRequest.id)).toMatchObject({ status: "CANCELLED" });

    const approvalRequest = await store.submitCategoryRequest(actor, {
      requestType: "NEW_CATEGORY",
      requestedName: "Persistence Approved Category",
      businessJustification: "New buyer demand.",
    });
    const approval = await store.reviewCategoryRequest(actor, approvalRequest.id, {
      decision: "APPROVED",
      reviewComment: "Approved for launch.",
    });
    expect(approval.createdCategory).not.toBeNull();

    store = await freshCatalogue();
    const approvedAfterReload = store.listCategoryRequests().find((r) => r.id === approvalRequest.id);
    expect(approvedAfterReload).toMatchObject({ status: "APPROVED", createdCategoryId: approval.createdCategory!.id });
    expect(store.getCategory(approval.createdCategory!.id)).toMatchObject({
      name: "Persistence Approved Category",
    });

    const imageRequest = await store.submitCategoryRequest(actor, {
      requestType: "CATEGORY_IMAGE_CHANGE",
      targetCategoryId: approval.createdCategory!.id,
      requestedName: "Persistence Approved Category",
      suggestedImageUrl: "https://example.com/persisted-category.jpg",
      businessJustification: "Better representative imagery.",
    });
    await store.reviewCategoryRequest(actor, imageRequest.id, {
      decision: "APPROVED",
      reviewComment: "Image updated.",
    });

    store = await freshCatalogue();
    expect(store.getCategory(approval.createdCategory!.id)?.imageUrl).toBe(
      "https://example.com/persisted-category.jpg",
    );
    expect(store.listCategoryRequests().find((r) => r.id === imageRequest.id)).toMatchObject({ status: "APPROVED" });
  });
});

describe("desk repository durable persistence", () => {
  it("persists submitted briefs, companies, buyers, and tasks across reloads", async () => {
    const repo = new MemoryRepository();
    await repo.init();

    const draft = await repo.createDraft(briefPayload);
    await repo.recordConsent({ briefId: draft.id, type: "PRIVACY", textVersion: "2026-01", granted: true });
    const brief = await repo.submitBrief(draft.id, {});
    const staff = await repo.findStaffByEmail("md@rexyl.net");
    const task = await repo.createTask({
      title: "Persistent follow-up task",
      createdBy: staff!.id,
      assigneeId: staff!.id,
      dueAt: new Date(Date.now() + 86_400_000).toISOString(),
    });

    expect(fs.existsSync(path.join(dataDir, "desk-state.json"))).toBe(true);

    // Simulate a server restart: construct a new repository pointing at the same folder.
    const reloaded = new MemoryRepository();
    await reloaded.init();

    const briefs = await reloaded.listBriefs({ limit: 500 });
    expect(briefs.items.find((b) => b.id === brief.id)).toMatchObject({
      reference: brief.reference,
      stage: "SUBMITTED",
      companyName: briefPayload.company.name,
    });
    const companies = await reloaded.listCompanies();
    expect(companies.some((c) => c.id === brief.companyId && c.name === briefPayload.company.name)).toBe(true);
    const contacts = await reloaded.listContacts();
    expect(contacts.some((c) => c.email === briefPayload.contact.email)).toBe(true);
    const tasks = await reloaded.listTasks({ limit: 100 });
    expect(tasks.some((t) => t.id === task.id && t.title === "Persistent follow-up task")).toBe(true);
    expect((await reloaded.findStaffByEmail("md@rexyl.net"))?.id).toBe(staff!.id);
  });
});
