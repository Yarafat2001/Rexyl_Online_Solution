import { randomUUID } from "node:crypto";
import type { StaffUser, AuditLogEntry } from "@/lib/types";
import { getRepo } from "@/lib/repo-index";
import { isLocalDiskStoreEnabled, readLocalJson, writeLocalJsonAtomic } from "@/lib/local-store";
import {
  isPostgresCatalogueSyncConfigured,
  loadCatalogueSnapshotFromPg,
  saveCatalogueSnapshotToPg,
} from "@/lib/catalogue-pg-sync";

const CATALOGUE_STATE_FILE = "catalogue-state.json";
import {
  buildCategoryPath,
  computeCatalogueReport,
  descendantIds,
  nodeTypeForDepth,
  normalizeBrandCopy,
  normalizeBrandDisplayName,
  productCategoryIds,
  productMatchesCategories,
  slugify,
  validateHierarchyMove,
  type CatalogueBrand,
  type CatalogueCategory,
  type CatalogueCategoryImpact,
  type CatalogueCategoryRequest,
  type CatalogueFilter,
  type CatalogueProduct,
  type CatalogueProductImage,
  type CatalogueProductVariant,
  type CatalogueReport,
  type CategoryRequestType,
  type FilterInputType,
  type ProductStatus,
  type StockStatus,
} from "@/domain/catalogue";
import {
  buildSeedBrands,
  buildSeedCategories,
  buildSeedCategoryRequests,
  buildSeedFilters,
  buildSeedProducts,
} from "@/content/catalogue-taxonomy-seed";

export class CatalogueError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: Record<string, unknown>;

  constructor(status: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

type CatalogueState = {
  categories: CatalogueCategory[];
  brands: CatalogueBrand[];
  filters: CatalogueFilter[];
  products: CatalogueProduct[];
  requests: CatalogueCategoryRequest[];
};

function isValidCatalogueState(value: unknown): value is CatalogueState {
  if (!value || typeof value !== "object") return false;
  const state = value as Partial<CatalogueState>;
  return (
    Array.isArray(state.categories) &&
    state.categories.length > 0 &&
    Array.isArray(state.brands) &&
    Array.isArray(state.filters) &&
    Array.isArray(state.products) &&
    Array.isArray(state.requests)
  );
}

const now = () => new Date().toISOString();
const clone = <T,>(v: T): T => structuredClone(v);

function createSeedState(): CatalogueState {
  const ts = now();
  return {
    categories: buildSeedCategories(ts),
    brands: buildSeedBrands(ts),
    filters: buildSeedFilters(ts),
    products: buildSeedProducts(ts),
    requests: buildSeedCategoryRequests(ts),
  };
}

/** Renames legacy "Rexyl SouthWest" branding in hydrated snapshots to "Rexyl". */
function normalizeLegacyCatalogueBranding(state: CatalogueState): boolean {
  let changed = false;
  const stamp = now();
  for (const brand of state.brands) {
    const nextName = normalizeBrandDisplayName(brand.name);
    if (nextName !== brand.name) {
      brand.name = nextName;
      brand.updatedAt = stamp;
      changed = true;
    }
    if (brand.description) {
      const nextDescription = normalizeBrandCopy(brand.description);
      if (nextDescription !== brand.description) {
        brand.description = nextDescription;
        brand.updatedAt = stamp;
        changed = true;
      }
    }
  }
  for (const filter of state.filters) {
    const nextOptions = filter.options.map((option) => normalizeBrandDisplayName(option));
    if (nextOptions.some((option, index) => option !== filter.options[index])) {
      filter.options = nextOptions;
      filter.updatedAt = stamp;
      changed = true;
    }
  }
  return changed;
}

export type CataloguePersistenceInfo = {
  mode: "postgres" | "local-disk" | "memory";
  lastError: string | null;
  hydratedFromPostgres: boolean;
};

export class CatalogueStore {
  private state: CatalogueState;
  private _version = 1;
  private writeQueue: Promise<void> = Promise.resolve();
  private cachedReport: { version: number; value: CatalogueReport } | null = null;
  private readonly readyPromise: Promise<void>;
  private lastPersistError: string | null = null;
  private hydratedFromPostgres = false;
  /** Set only when DATABASE_URL is configured but dev-only repo fallback is active. */
  private pgSyncDisabledForFallback = false;

  constructor() {
    const restored = isLocalDiskStoreEnabled()
      ? readLocalJson<CatalogueState>(CATALOGUE_STATE_FILE, isValidCatalogueState)
      : null;
    const seeded = restored === null;
    this.state = restored ?? createSeedState();
    const normalizedLegacyBrand = normalizeLegacyCatalogueBranding(this.state);
    this.readyPromise = this.hydrateDurableState(seeded, normalizedLegacyBrand);
  }

  /**
   * Hydrates the catalogue before any write is accepted (and at server start via
   * instrumentation). With DATABASE_URL the PostgreSQL snapshot is authoritative;
   * on first run the restored local file or seed becomes the first snapshot.
   * Without DATABASE_URL the atomic local JSON file is the durable store.
   */
  private async hydrateDurableState(seeded: boolean, normalizedLegacyBrand = false): Promise<void> {
    if (!isPostgresCatalogueSyncConfigured()) {
      if ((seeded || normalizedLegacyBrand) && isLocalDiskStoreEnabled()) {
        try {
          writeLocalJsonAtomic(CATALOGUE_STATE_FILE, this.state, isValidCatalogueState);
        } catch (error) {
          this.lastPersistError = error instanceof Error ? error.message : String(error);
          console.warn("[catalogue-store] Could not persist initial catalogue:", this.lastPersistError);
        }
      }
      return;
    }

    try {
      const repo = await getRepo();
      if (repo.kind !== "postgres") {
        // Development fallback: DATABASE_URL was set but unreachable, so the
        // repository is using the local store. Treat catalogue the same way.
        this.pgSyncDisabledForFallback = true;
        if ((seeded || normalizedLegacyBrand) && isLocalDiskStoreEnabled()) {
          writeLocalJsonAtomic(CATALOGUE_STATE_FILE, this.state, isValidCatalogueState);
        }
        return;
      }

      const snapshot = await loadCatalogueSnapshotFromPg<CatalogueState>();
      if (snapshot && isValidCatalogueState(snapshot.payload)) {
        this.state = snapshot.payload;
        this.hydratedFromPostgres = true;
        const normalizedSnapshot = normalizeLegacyCatalogueBranding(this.state);
        // Bump version so caches built before hydration are invalidated.
        this._version = Math.max(this._version + 1, snapshot.version + 1);
        if (normalizedSnapshot) {
          await saveCatalogueSnapshotToPg(this.state, this._version);
        }
        this.cachedReport = null;
        this.refreshLocalCache();
        this.lastPersistError = null;
        return;
      }

      // First run against PostgreSQL: seed the durable snapshot from local/seed state.
      await saveCatalogueSnapshotToPg(this.state, this._version);
      this.lastPersistError = null;
      if (seeded) {
        try {
          if (isLocalDiskStoreEnabled()) {
            writeLocalJsonAtomic(CATALOGUE_STATE_FILE, this.state, isValidCatalogueState);
          }
        } catch (error) {
          console.warn(
            "[catalogue-store] Could not persist local catalogue seed:",
            error instanceof Error ? error.message : error,
          );
        }
      }
    } catch (error) {
      this.lastPersistError = error instanceof Error ? error.message : String(error);
      console.warn("[catalogue-store] PostgreSQL catalogue hydration failed:", this.lastPersistError);
    }
  }

  /** Resolves once durable hydration has settled. Never rejects. */
  whenReady(): Promise<void> {
    return this.readyPromise;
  }

  get persistenceInfo(): CataloguePersistenceInfo {
    return {
      mode: isPostgresCatalogueSyncConfigured() && !this.pgSyncDisabledForFallback
        ? "postgres"
        : isLocalDiskStoreEnabled()
          ? "local-disk"
          : "memory",
      lastError: this.lastPersistError,
      hydratedFromPostgres: this.hydratedFromPostgres,
    };
  }

  /** Monotonic state version for O(1) snapshot & report cache invalidation. */
  get version(): number {
    return this._version;
  }

  private refreshLocalCache(): void {
    if (!isLocalDiskStoreEnabled()) return;
    try {
      writeLocalJsonAtomic(CATALOGUE_STATE_FILE, this.state, isValidCatalogueState);
    } catch (error) {
      console.warn(
        "[catalogue-store] Could not update local catalogue cache:",
        error instanceof Error ? error.message : error,
      );
    }
  }

  private async persistState(): Promise<void> {
    const usesPostgres = isPostgresCatalogueSyncConfigured() && !this.pgSyncDisabledForFallback;
    if (usesPostgres) {
      // PostgreSQL is the durable source of truth in this mode; the local file
      // is only a best-effort cache for diagnostics/fast restarts.
      await saveCatalogueSnapshotToPg(this.state, this._version);
      this.refreshLocalCache();
      return;
    }
    if (isLocalDiskStoreEnabled()) {
      writeLocalJsonAtomic(CATALOGUE_STATE_FILE, this.state, isValidCatalogueState);
    }
  }

  /**
   * Serializes every catalogue mutation, persists the resulting state to the
   * durable store, and rolls the in-memory state back if validation or
   * persistence fails. Re-entrant flows (e.g. request approval creating a
   * category) call the private *Unlocked helpers so they share one transaction.
   */
  private async withWriteLock<T>(fn: () => Promise<T>): Promise<T> {
    let release!: () => void;
    const prev = this.writeQueue;
    this.writeQueue = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      await this.readyPromise;
      const snapshotBefore = clone(this.state);
      const versionBefore = this._version;
      try {
        const result = await fn();
        this._version += 1;
        await this.persistState();
        this.lastPersistError = null;
        return result;
      } catch (error) {
        this.state = snapshotBefore;
        this._version = versionBefore;
        if (!(error instanceof CatalogueError)) {
          this.lastPersistError = error instanceof Error ? error.message : String(error);
        }
        throw error;
      }
    } finally {
      release();
    }
  }

  private async audit(
    actor: StaffUser,
    action: string,
    entityType: string,
    entityId: string,
    before?: unknown,
    after?: unknown,
  ): Promise<void> {
    this._version += 1;
    const repo = await getRepo();
    await repo.audit({
      actorType: "staff",
      actorId: actor.id,
      action,
      entityType,
      entityId,
      before,
      after,
    });
  }

  /* --------------------------------------------------------------- queries */

  listCategories(options: { includeHidden?: boolean; includeDeleted?: boolean } = {}): CatalogueCategory[] {
    return this.state.categories
      .filter((c) => {
        if (!options.includeDeleted && c.deletedAt) return false;
        if (!options.includeHidden && !c.isVisible) return false;
        return true;
      })
      .sort((a, b) => a.depth - b.depth || a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
      .map(clone);
  }

  getCategory(id: string): CatalogueCategory | null {
    const found = this.state.categories.find((c) => c.id === id && !c.deletedAt);
    return found ? clone(found) : null;
  }

  listBrands(options: { includeInactive?: boolean } = {}): CatalogueBrand[] {
    return this.state.brands
      .filter((b) => !b.deletedAt && (options.includeInactive || b.isActive))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(clone);
  }

  listFilters(categoryId?: string | null): CatalogueFilter[] {
    return this.state.filters
      .filter((f) => categoryId === undefined || f.categoryId === categoryId)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label))
      .map(clone);
  }

  listProducts(filter: {
    categoryId?: string;
    brandId?: string;
    status?: ProductStatus;
    stockStatus?: StockStatus;
    search?: string;
  } = {}): CatalogueProduct[] {
    const activeCats = this.state.categories.filter((c) => !c.deletedAt);
    let allowedCategoryIds: Set<string> | null = null;
    if (filter.categoryId) {
      allowedCategoryIds = descendantIds(filter.categoryId, activeCats);
      allowedCategoryIds.add(filter.categoryId);
    }
    const q = filter.search?.trim().toLowerCase() ?? "";

    return this.state.products
      .filter((p) => {
        if (p.deletedAt) return false;
        if (allowedCategoryIds && !productMatchesCategories(p, allowedCategoryIds)) return false;
        if (filter.brandId && p.brandId !== filter.brandId) return false;
        if (filter.status && p.status !== filter.status) return false;
        if (filter.stockStatus && p.stockStatus !== filter.stockStatus) return false;
        if (q) {
          const hit = [
            p.name,
            p.sku,
            p.description,
            ...p.variants.map((v) => v.sku),
          ].some((value) => value.toLowerCase().includes(q));
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map(clone);
  }

  getProduct(id: string): CatalogueProduct | null {
    const found = this.state.products.find((p) => p.id === id && !p.deletedAt);
    return found ? clone(found) : null;
  }

  listCategoryRequests(status?: CatalogueCategoryRequest["status"]): CatalogueCategoryRequest[] {
    return this.state.requests
      .filter((r) => !status || r.status === status)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(clone);
  }

  countPendingRequests(): number {
    return this.state.requests.filter((r) => r.status === "PENDING").length;
  }

  report(): CatalogueReport {
    if (this.cachedReport && this.cachedReport.version === this._version) {
      return clone(this.cachedReport.value);
    }
    const value = computeCatalogueReport({
      categories: this.state.categories,
      brands: this.state.brands,
      filters: this.state.filters,
      products: this.state.products,
      requests: this.state.requests,
    });
    this.cachedReport = { version: this._version, value };
    return clone(value);
  }

  async listAuditLogs(limit = 50): Promise<AuditLogEntry[]> {
    const repo = await getRepo();
    const all = await repo.listAuditLogs(Math.max(limit * 4, 200));
    return all
      .filter(
        (entry) =>
          entry.action.startsWith("catalogue.") ||
          entry.entityType.startsWith("CATALOGUE_"),
      )
      .slice(0, limit);
  }

  /* ------------------------------------------------------------ categories */

  async createCategory(
    actor: StaffUser,
    input: {
      name: string;
      parentId?: string | null;
      slug?: string;
      description?: string | null;
      sortOrder?: number;
      isVisible?: boolean;
      imageUrl?: string | null;
      imageAlt?: string | null;
      bannerUrl?: string | null;
      sourceUrl?: string | null;
    },
  ): Promise<CatalogueCategory> {
    return this.withWriteLock(() => this.createCategoryUnlocked(actor, input));
  }

  private async createCategoryUnlocked(
    actor: StaffUser,
    input: {
      name: string;
      parentId?: string | null;
      slug?: string;
      description?: string | null;
      sortOrder?: number;
      isVisible?: boolean;
      imageUrl?: string | null;
      imageAlt?: string | null;
      bannerUrl?: string | null;
      sourceUrl?: string | null;
    },
  ): Promise<CatalogueCategory> {
    const parentId = input.parentId || null;
    let depth: 1 | 2 | 3 = 1;
    let parentPrefix = "cat";
    if (parentId) {
      const parent = this.state.categories.find((c) => c.id === parentId && !c.deletedAt);
      if (!parent) throw new CatalogueError(404, "PARENT_NOT_FOUND", "Parent category does not exist.");
      if (parent.depth >= 3) {
        throw new CatalogueError(422, "MAX_DEPTH", "Cannot add child categories below Product Type (depth 3).");
      }
      depth = (parent.depth + 1) as 2 | 3;
      parentPrefix = parent.id;
    }

    const normalizedSlug = slugify(input.slug || input.name);
    const duplicate = this.state.categories.find(
      (c) => !c.deletedAt && c.parentId === parentId && c.slug === normalizedSlug,
    );
    if (duplicate) {
      throw new CatalogueError(409, "DUPLICATE_CATEGORY", `A category with slug "${normalizedSlug}" already exists under this parent.`);
    }

    const siblings = this.state.categories.filter((c) => !c.deletedAt && c.parentId === parentId);
    const maxSort = siblings.reduce((max, s) => Math.max(max, s.sortOrder), 0);
    const baseId = `${parentPrefix}-${normalizedSlug}`;
    const id = this.state.categories.some((c) => c.id === baseId)
      ? `${baseId}-${randomUUID().slice(0, 6)}`
      : baseId;

    const ts = now();
    const category: CatalogueCategory = {
      id,
      parentId,
      name: input.name.trim(),
      sourceLabel: input.name.trim(),
      slug: normalizedSlug,
      depth,
      nodeType: nodeTypeForDepth(depth),
      description: input.description?.trim() || null,
      sortOrder: input.sortOrder ?? maxSort + 10,
      isVisible: input.isVisible ?? true,
      imageUrl: input.imageUrl?.trim() || null,
      imageAlt: input.imageAlt?.trim() || null,
      bannerUrl: input.bannerUrl?.trim() || null,
      sourceUrl: input.sourceUrl?.trim() || null,
      imageSearchQuery: null,
      deletedAt: null,
      createdAt: ts,
      updatedAt: ts,
    };
    this.state.categories.push(category);

    await this.audit(actor, "catalogue.category.created", "CATALOGUE_CATEGORY", category.id, undefined, {
      id: category.id,
      name: category.name,
      parentId: category.parentId,
      depth: category.depth,
      nodeType: category.nodeType,
      isVisible: category.isVisible,
    });
    return clone(category);
  }

  async updateCategory(
    actor: StaffUser,
    id: string,
    patch: {
      name?: string;
      parentId?: string | null;
      slug?: string;
      description?: string | null;
      sortOrder?: number;
      isVisible?: boolean;
      imageUrl?: string | null;
      imageAlt?: string | null;
      bannerUrl?: string | null;
      sourceUrl?: string | null;
    },
  ): Promise<CatalogueCategory> {
    return this.withWriteLock(() => this.updateCategoryUnlocked(actor, id, patch));
  }

  private async updateCategoryUnlocked(
    actor: StaffUser,
    id: string,
    patch: {
      name?: string;
      parentId?: string | null;
      slug?: string;
      description?: string | null;
      sortOrder?: number;
      isVisible?: boolean;
      imageUrl?: string | null;
      imageAlt?: string | null;
      bannerUrl?: string | null;
      sourceUrl?: string | null;
    },
  ): Promise<CatalogueCategory> {
    const category = this.state.categories.find((c) => c.id === id && !c.deletedAt);
    if (!category) throw new CatalogueError(404, "CATEGORY_NOT_FOUND", "Category not found.");

    const before = {
      name: category.name,
      parentId: category.parentId,
      depth: category.depth,
      sortOrder: category.sortOrder,
      isVisible: category.isVisible,
      imageUrl: category.imageUrl,
      bannerUrl: category.bannerUrl,
    };

    let hierarchyChanged = false;
    if (patch.parentId !== undefined && patch.parentId !== category.parentId) {
      const check = validateHierarchyMove(id, patch.parentId, this.state.categories);
      if (!check.ok) throw new CatalogueError(422, "INVALID_HIERARCHY", check.message);
      const delta = check.nextDepth - category.depth;
      category.parentId = patch.parentId;
      category.depth = check.nextDepth;
      category.nodeType = nodeTypeForDepth(check.nextDepth);
      if (delta !== 0) {
        const descendants = descendantIds(id, this.state.categories);
        for (const desc of this.state.categories) {
          if (descendants.has(desc.id)) {
            desc.depth = (desc.depth + delta) as 1 | 2 | 3;
            desc.nodeType = nodeTypeForDepth(desc.depth);
            desc.updatedAt = now();
          }
        }
      }
      hierarchyChanged = true;
    }

    if (patch.name !== undefined) category.name = patch.name.trim();
    if (patch.slug !== undefined) {
      const nextSlug = slugify(patch.slug);
      const duplicate = this.state.categories.find(
        (c) => !c.deletedAt && c.id !== id && c.parentId === category.parentId && c.slug === nextSlug,
      );
      if (duplicate) {
        throw new CatalogueError(409, "DUPLICATE_SLUG", `Slug "${nextSlug}" is already in use under this parent.`);
      }
      category.slug = nextSlug;
    }
    if (patch.description !== undefined) category.description = patch.description?.trim() || null;
    if (patch.sortOrder !== undefined) category.sortOrder = patch.sortOrder;
    if (patch.isVisible !== undefined) category.isVisible = patch.isVisible;
    if (patch.imageUrl !== undefined) category.imageUrl = patch.imageUrl?.trim() || null;
    if (patch.imageAlt !== undefined) category.imageAlt = patch.imageAlt?.trim() || null;
    if (patch.bannerUrl !== undefined) category.bannerUrl = patch.bannerUrl?.trim() || null;
    if (patch.sourceUrl !== undefined) category.sourceUrl = patch.sourceUrl?.trim() || null;
    category.updatedAt = now();

    const after = {
      name: category.name,
      parentId: category.parentId,
      depth: category.depth,
      sortOrder: category.sortOrder,
      isVisible: category.isVisible,
      imageUrl: category.imageUrl,
      bannerUrl: category.bannerUrl,
    };

    await this.audit(
      actor,
      hierarchyChanged ? "catalogue.category.hierarchy_changed" : "catalogue.category.updated",
      "CATALOGUE_CATEGORY",
      category.id,
      before,
      after,
    );
    return clone(category);
  }

  inspectCategoryImpact(id: string): CatalogueCategoryImpact {
    const category = this.state.categories.find((c) => c.id === id && !c.deletedAt);
    if (!category) throw new CatalogueError(404, "CATEGORY_NOT_FOUND", "Category not found.");

    const activeCats = this.state.categories.filter((c) => !c.deletedAt);
    const directChildren = activeCats.filter((c) => c.parentId === id);
    const descendants = descendantIds(id, activeCats);
    const activeProducts = this.state.products.filter((p) => !p.deletedAt);
    const directProductCount = activeProducts.filter((p) => productCategoryIds(p).includes(id)).length;
    const descendantProductCount = activeProducts.filter((p) =>
      productCategoryIds(p).some((categoryId) => descendants.has(categoryId)),
    ).length;
    const attachedFilterCount = this.state.filters.filter((f) => f.categoryId === id).length;
    const historicalRequestCount = this.state.requests.filter(
      (r) => r.parentCategoryId === id || r.targetCategoryId === id || r.createdCategoryId === id,
    ).length;

    return {
      categoryId: category.id,
      categoryName: category.name,
      directProductCount,
      descendantProductCount,
      directChildCount: directChildren.length,
      totalDescendantCount: descendants.size,
      attachedFilterCount,
      historicalRequestCount,
      canDeleteDirectly: directProductCount === 0 && directChildren.length === 0,
      requiresProductReassignment: directProductCount > 0,
      requiresChildReassignment: directChildren.length > 0,
    };
  }

  async deleteCategory(
    actor: StaffUser,
    id: string,
    options: {
      confirm: true;
      reassignProductsToCategoryId?: string | null;
      reassignChildrenToCategoryId?: string | null;
      permanent?: boolean;
      reason?: string;
    },
  ): Promise<{ deletedId: string; mode: "soft" | "permanent"; reassignedProducts: number; reassignedChildren: number }> {
    return this.withWriteLock(async () => {
    const category = this.state.categories.find((c) => c.id === id && !c.deletedAt);
    if (!category) throw new CatalogueError(404, "CATEGORY_NOT_FOUND", "Category not found.");

    const impact = this.inspectCategoryImpact(id);
    const activeCats = this.state.categories.filter((c) => !c.deletedAt);
    const descendants = descendantIds(id, activeCats);

    // Pre-validate every product/child reassignment before mutating or writing
    // audit rows, so a rejected deletion never leaves partial side effects.
    if (impact.directProductCount > 0) {
      const targetId = options.reassignProductsToCategoryId;
      if (!targetId) {
        throw new CatalogueError(
          409,
          "CATEGORY_HAS_PRODUCTS",
          `Cannot delete "${category.name}" while ${impact.directProductCount} product(s) are assigned to it. Choose a target category to reassign products first.`,
          { impact },
        );
      }
      if (targetId === id || descendants.has(targetId)) {
        throw new CatalogueError(422, "INVALID_REASSIGN_TARGET", "Cannot reassign products to the category being deleted or one of its children.");
      }
      if (!activeCats.some((c) => c.id === targetId)) {
        throw new CatalogueError(404, "REASSIGN_TARGET_NOT_FOUND", "Target category for product reassignment was not found.");
      }
    }

    let nextParentId: string | null = null;
    const childMoves: Array<{ child: CatalogueCategory; nextDepth: 1 | 2 | 3 }> = [];
    if (impact.directChildCount > 0) {
      if (options.reassignChildrenToCategoryId === undefined) {
        throw new CatalogueError(
          409,
          "CATEGORY_HAS_CHILDREN",
          `Cannot delete "${category.name}" while it has ${impact.directChildCount} child categor${impact.directChildCount === 1 ? "y" : "ies"}. Reassign child categories before deletion.`,
          { impact },
        );
      }
      nextParentId = options.reassignChildrenToCategoryId || null;
      for (const child of activeCats.filter((c) => c.parentId === id)) {
        const moveCheck = validateHierarchyMove(child.id, nextParentId, this.state.categories);
        if (!moveCheck.ok) {
          throw new CatalogueError(422, "INVALID_CHILD_REASSIGNMENT", `Could not move child "${child.name}": ${moveCheck.message}`);
        }
        childMoves.push({ child, nextDepth: moveCheck.nextDepth });
      }
    }

    // 1. Reassign products
    let reassignedProducts = 0;
    if (impact.directProductCount > 0) {
      const target = activeCats.find((c) => c.id === options.reassignProductsToCategoryId)!;
      const affected = this.state.products.filter((p) => !p.deletedAt && productCategoryIds(p).includes(id));
      for (const product of affected) {
        const previousCategoryId = product.categoryId;
        const previousCategoryIds = productCategoryIds(product);
        if (product.categoryId === id) {
          product.categoryId = target.id;
        }
        const nextAdditional = previousCategoryIds
          .map((categoryId) => (categoryId === id ? target.id : categoryId))
          .filter((categoryId) => categoryId !== product.categoryId);
        const uniqueAdditional = Array.from(new Set(nextAdditional));
        if (uniqueAdditional.length > 0) product.additionalCategoryIds = uniqueAdditional;
        else delete product.additionalCategoryIds;
        product.updatedBy = actor.id;
        product.updatedAt = now();
        reassignedProducts += 1;
        await this.audit(
          actor,
          "catalogue.product.reassigned",
          "CATALOGUE_PRODUCT",
          product.id,
          { categoryId: previousCategoryId, additionalCategoryIds: previousCategoryIds.slice(1) },
          {
            categoryId: product.categoryId,
            additionalCategoryIds: uniqueAdditional,
            reason: options.reason ?? `Reassigned before deleting ${category.name}`,
          },
        );
      }
    }

    // 2. Reassign child categories
    let reassignedChildren = 0;
    for (const { child, nextDepth } of childMoves) {
      const prevParent = child.parentId;
      const delta = nextDepth - child.depth;
      child.parentId = nextParentId;
      child.depth = nextDepth;
      child.nodeType = nodeTypeForDepth(nextDepth);
      child.updatedAt = now();
      if (delta !== 0) {
        const childDesc = descendantIds(child.id, this.state.categories);
        for (const d of this.state.categories) {
          if (childDesc.has(d.id)) {
            d.depth = (d.depth + delta) as 1 | 2 | 3;
            d.nodeType = nodeTypeForDepth(d.depth);
            d.updatedAt = now();
          }
        }
      }
      reassignedChildren += 1;
      await this.audit(
        actor,
        "catalogue.category.hierarchy_changed",
        "CATALOGUE_CATEGORY",
        child.id,
        { parentId: prevParent },
        { parentId: nextParentId, reason: options.reason ?? `Reparented before deleting ${category.name}` },
      );
    }

    // Detach filters linked directly to the deleted category -> promote or mark inactive
    for (const flt of this.state.filters) {
      if (flt.categoryId === id) {
        flt.categoryId = null;
        flt.isActive = false;
        flt.updatedAt = now();
      }
    }

    const before = {
      id: category.id,
      name: category.name,
      parentId: category.parentId,
      depth: category.depth,
      isVisible: category.isVisible,
    };

    const mode: "soft" | "permanent" = options.permanent && impact.historicalRequestCount === 0 ? "permanent" : "soft";
    if (mode === "permanent") {
      this.state.categories = this.state.categories.filter((c) => c.id !== id);
    } else {
      category.deletedAt = now();
      category.isVisible = false;
      category.updatedAt = category.deletedAt;
    }

    await this.audit(actor, "catalogue.category.deleted", "CATALOGUE_CATEGORY", id, before, {
      mode,
      reassignedProducts,
      reassignedChildren,
      reason: options.reason ?? "Super Admin confirmed safe deletion",
    });

    return { deletedId: id, mode, reassignedProducts, reassignedChildren };
    });
  }

  /* ---------------------------------------------------------------- brands */

  async createBrand(
    actor: StaffUser,
    input: { name: string; slug?: string; logoUrl?: string | null; website?: string | null; description?: string | null; isActive?: boolean },
  ): Promise<CatalogueBrand> {
    return this.withWriteLock(async () => {
    const slug = slugify(input.slug || input.name);
    if (this.state.brands.some((b) => !b.deletedAt && b.slug === slug)) {
      throw new CatalogueError(409, "DUPLICATE_BRAND", `A brand with slug "${slug}" already exists.`);
    }
    const ts = now();
    const brand: CatalogueBrand = {
      id: `brand-${slug}-${randomUUID().slice(0, 6)}`,
      name: input.name.trim(),
      slug,
      logoUrl: input.logoUrl?.trim() || null,
      website: input.website?.trim() || null,
      description: input.description?.trim() || null,
      isActive: input.isActive ?? true,
      deletedAt: null,
      createdAt: ts,
      updatedAt: ts,
    };
    this.state.brands.push(brand);
    await this.audit(actor, "catalogue.brand.created", "CATALOGUE_BRAND", brand.id, undefined, {
      name: brand.name,
      slug: brand.slug,
      isActive: brand.isActive,
    });
    return clone(brand);
    });
  }

  async updateBrand(
    actor: StaffUser,
    id: string,
    patch: { name?: string; slug?: string; logoUrl?: string | null; website?: string | null; description?: string | null; isActive?: boolean },
  ): Promise<CatalogueBrand> {
    return this.withWriteLock(async () => {
    const brand = this.state.brands.find((b) => b.id === id && !b.deletedAt);
    if (!brand) throw new CatalogueError(404, "BRAND_NOT_FOUND", "Brand not found.");
    const before = { name: brand.name, logoUrl: brand.logoUrl, isActive: brand.isActive };

    if (patch.name !== undefined) brand.name = patch.name.trim();
    if (patch.slug !== undefined) {
      const nextSlug = slugify(patch.slug);
      if (this.state.brands.some((b) => !b.deletedAt && b.id !== id && b.slug === nextSlug)) {
        throw new CatalogueError(409, "DUPLICATE_BRAND", `Brand slug "${nextSlug}" already exists.`);
      }
      brand.slug = nextSlug;
    }
    if (patch.logoUrl !== undefined) brand.logoUrl = patch.logoUrl?.trim() || null;
    if (patch.website !== undefined) brand.website = patch.website?.trim() || null;
    if (patch.description !== undefined) brand.description = patch.description?.trim() || null;
    if (patch.isActive !== undefined) brand.isActive = patch.isActive;
    brand.updatedAt = now();

    await this.audit(actor, "catalogue.brand.updated", "CATALOGUE_BRAND", brand.id, before, {
      name: brand.name,
      logoUrl: brand.logoUrl,
      isActive: brand.isActive,
    });
    return clone(brand);
    });
  }

  async deleteBrand(actor: StaffUser, id: string): Promise<void> {
    return this.withWriteLock(async () => {
    const brand = this.state.brands.find((b) => b.id === id && !b.deletedAt);
    if (!brand) throw new CatalogueError(404, "BRAND_NOT_FOUND", "Brand not found.");
    const before = { name: brand.name, slug: brand.slug };
    brand.deletedAt = now();
    brand.isActive = false;
    brand.updatedAt = brand.deletedAt;

    let detachedProducts = 0;
    for (const product of this.state.products) {
      if (!product.deletedAt && product.brandId === id) {
        product.brandId = null;
        product.updatedAt = now();
        detachedProducts += 1;
      }
    }
    await this.audit(actor, "catalogue.brand.deleted", "CATALOGUE_BRAND", id, before, { detachedProducts });
    });
  }

  /* --------------------------------------------------------------- filters */

  async createFilter(
    actor: StaffUser,
    input: { code: string; label: string; categoryId?: string | null; inputType?: FilterInputType; options?: string[]; sortOrder?: number; isActive?: boolean },
  ): Promise<CatalogueFilter> {
    return this.withWriteLock(async () => {
    const categoryId = input.categoryId || null;
    if (categoryId && !this.state.categories.some((c) => c.id === categoryId && !c.deletedAt)) {
      throw new CatalogueError(404, "CATEGORY_NOT_FOUND", "Target category for filter was not found.");
    }
    if (this.state.filters.some((f) => f.code === input.code && f.categoryId === categoryId)) {
      throw new CatalogueError(409, "DUPLICATE_FILTER", `Filter "${input.code}" already exists for this scope.`);
    }
    const ts = now();
    const filter: CatalogueFilter = {
      id: `flt-${input.code}-${randomUUID().slice(0, 6)}`,
      code: input.code,
      label: input.label.trim(),
      categoryId,
      inputType: input.inputType ?? "multi_select",
      options: input.options ?? [],
      sortOrder: input.sortOrder ?? 100,
      isActive: input.isActive ?? true,
      createdAt: ts,
      updatedAt: ts,
    };
    this.state.filters.push(filter);
    await this.audit(actor, "catalogue.filter.created", "CATALOGUE_FILTER", filter.id, undefined, {
      code: filter.code,
      label: filter.label,
      categoryId: filter.categoryId,
      optionsCount: filter.options.length,
    });
    return clone(filter);
    });
  }

  async updateFilter(
    actor: StaffUser,
    id: string,
    patch: { code?: string; label?: string; categoryId?: string | null; inputType?: FilterInputType; options?: string[]; sortOrder?: number; isActive?: boolean },
  ): Promise<CatalogueFilter> {
    return this.withWriteLock(async () => {
    const filter = this.state.filters.find((f) => f.id === id);
    if (!filter) throw new CatalogueError(404, "FILTER_NOT_FOUND", "Filter not found.");
    const before = { label: filter.label, categoryId: filter.categoryId, options: filter.options, isActive: filter.isActive };

    if (patch.categoryId !== undefined && patch.categoryId !== null) {
      if (!this.state.categories.some((c) => c.id === patch.categoryId && !c.deletedAt)) {
        throw new CatalogueError(404, "CATEGORY_NOT_FOUND", "Target category for filter was not found.");
      }
      filter.categoryId = patch.categoryId;
    } else if (patch.categoryId === null) {
      filter.categoryId = null;
    }
    if (patch.code !== undefined) filter.code = patch.code;
    if (patch.label !== undefined) filter.label = patch.label.trim();
    if (patch.inputType !== undefined) filter.inputType = patch.inputType;
    if (patch.options !== undefined) filter.options = patch.options;
    if (patch.sortOrder !== undefined) filter.sortOrder = patch.sortOrder;
    if (patch.isActive !== undefined) filter.isActive = patch.isActive;
    filter.updatedAt = now();

    await this.audit(actor, "catalogue.filter.updated", "CATALOGUE_FILTER", filter.id, before, {
      label: filter.label,
      categoryId: filter.categoryId,
      options: filter.options,
      isActive: filter.isActive,
    });
    return clone(filter);
    });
  }

  async deleteFilter(actor: StaffUser, id: string): Promise<void> {
    return this.withWriteLock(async () => {
    const filter = this.state.filters.find((f) => f.id === id);
    if (!filter) throw new CatalogueError(404, "FILTER_NOT_FOUND", "Filter not found.");
    this.state.filters = this.state.filters.filter((f) => f.id !== id);
    await this.audit(actor, "catalogue.filter.deleted", "CATALOGUE_FILTER", id, {
      code: filter.code,
      label: filter.label,
      categoryId: filter.categoryId,
    });
    });
  }

  /* -------------------------------------------------------------- products */

  private resolveAdditionalCategoryIds(
    actor: StaffUser,
    primaryCategoryId: string,
    additionalCategoryIds: string[] | undefined,
  ): string[] {
    const normalized: string[] = [];
    const seen = new Set<string>([primaryCategoryId]);
    for (const rawId of additionalCategoryIds ?? []) {
      const id = rawId.trim();
      if (!id || seen.has(id)) continue;
      const category = this.state.categories.find((c) => c.id === id && !c.deletedAt);
      if (!category) throw new CatalogueError(404, "CATEGORY_NOT_FOUND", `Additional category "${id}" does not exist.`);
      if (actor.role !== "MD" && !category.isVisible) {
        throw new CatalogueError(403, "CATEGORY_INACTIVE", "Admin can only assign products to active, visible categories.");
      }
      seen.add(id);
      normalized.push(id);
    }
    return normalized;
  }

  async createProduct(
    actor: StaffUser,
    input: {
      sku: string;
      name: string;
      slug?: string;
      categoryId: string;
      additionalCategoryIds?: string[];
      brandId?: string | null;
      description?: string;
      technicalSpecs?: Record<string, string>;
      attributes?: Record<string, string[]>;
      status?: ProductStatus;
      isVisible?: boolean;
      stockStatus?: StockStatus;
      stockQuantity?: number;
      images?: Array<{ id?: string; imageUrl: string; imageAlt: string; imageSourceUrl?: string | null; sortOrder?: number; isPrimary?: boolean }>;
      variants?: Array<{ id?: string; sku: string; color?: string | null; size?: string | null; stockQuantity?: number; stockStatus?: StockStatus; attributes?: Record<string, string> }>;
    },
  ): Promise<CatalogueProduct> {
    return this.withWriteLock(async () => {
    const category = this.state.categories.find((c) => c.id === input.categoryId && !c.deletedAt);
    if (!category) throw new CatalogueError(404, "CATEGORY_NOT_FOUND", "Assigned category does not exist.");
    if (actor.role !== "MD" && !category.isVisible) {
      throw new CatalogueError(403, "CATEGORY_INACTIVE", "Admin can only assign products to active, visible categories.");
    }
    const brandId = input.brandId || null;
    if (brandId && !this.state.brands.some((b) => b.id === brandId && !b.deletedAt)) {
      throw new CatalogueError(404, "BRAND_NOT_FOUND", "Assigned brand does not exist.");
    }
    if (this.state.products.some((p) => !p.deletedAt && p.sku.toLowerCase() === input.sku.trim().toLowerCase())) {
      throw new CatalogueError(409, "DUPLICATE_SKU", `A product with SKU "${input.sku.trim()}" already exists.`);
    }
    const additionalCategoryIds = this.resolveAdditionalCategoryIds(
      actor,
      category.id,
      input.additionalCategoryIds,
    );

    const ts = now();
    const images: CatalogueProductImage[] = (input.images ?? []).map((img, idx) => ({
      id: img.id || `img-${randomUUID().slice(0, 8)}`,
      imageUrl: img.imageUrl.trim(),
      imageAlt: img.imageAlt.trim(),
      imageSourceUrl: img.imageSourceUrl?.trim() || null,
      sortOrder: img.sortOrder ?? idx,
      isPrimary: img.isPrimary ?? idx === 0,
      updatedAt: ts,
    }));
    const variants: CatalogueProductVariant[] = (input.variants ?? []).map((v) => ({
      id: v.id || `var-${randomUUID().slice(0, 8)}`,
      sku: v.sku.trim(),
      color: v.color?.trim() || null,
      size: v.size?.trim() || null,
      stockQuantity: v.stockQuantity ?? 0,
      stockStatus: v.stockStatus ?? "IN_STOCK",
      attributes: v.attributes ?? {},
    }));

    const totalStock = variants.length > 0
      ? variants.reduce((sum, v) => sum + v.stockQuantity, 0)
      : (input.stockQuantity ?? 0);

    const product: CatalogueProduct = {
      id: `prod-${slugify(input.sku)}-${randomUUID().slice(0, 6)}`,
      sku: input.sku.trim(),
      name: input.name.trim(),
      slug: slugify(input.slug || input.name),
      categoryId: category.id,
      ...(additionalCategoryIds.length > 0 ? { additionalCategoryIds } : {}),
      brandId,
      description: input.description?.trim() ?? "",
      technicalSpecs: input.technicalSpecs ?? {},
      attributes: input.attributes ?? {},
      status: input.status ?? "DRAFT",
      isVisible: input.isVisible ?? (input.status === "PUBLISHED"),
      stockStatus: input.stockStatus ?? (totalStock > 0 ? "IN_STOCK" : "MADE_TO_ORDER"),
      stockQuantity: totalStock,
      images,
      variants,
      createdBy: actor.id,
      updatedBy: actor.id,
      deletedAt: null,
      createdAt: ts,
      updatedAt: ts,
    };
    this.state.products.push(product);

    await this.audit(actor, "catalogue.product.created", "CATALOGUE_PRODUCT", product.id, undefined, {
      sku: product.sku,
      name: product.name,
      categoryId: product.categoryId,
      additionalCategoryIds: product.additionalCategoryIds ?? [],
      brandId: product.brandId,
      status: product.status,
      variantCount: product.variants.length,
    });
    return clone(product);
    });
  }

  async updateProduct(
    actor: StaffUser,
    id: string,
    patch: {
      sku?: string;
      name?: string;
      slug?: string;
      categoryId?: string;
      additionalCategoryIds?: string[];
      brandId?: string | null;
      description?: string;
      technicalSpecs?: Record<string, string>;
      attributes?: Record<string, string[]>;
      status?: ProductStatus;
      isVisible?: boolean;
      stockStatus?: StockStatus;
      stockQuantity?: number;
      images?: Array<{ id?: string; imageUrl: string; imageAlt: string; imageSourceUrl?: string | null; sortOrder?: number; isPrimary?: boolean }>;
      variants?: Array<{ id?: string; sku: string; color?: string | null; size?: string | null; stockQuantity?: number; stockStatus?: StockStatus; attributes?: Record<string, string> }>;
    },
  ): Promise<CatalogueProduct> {
    return this.withWriteLock(async () => {
    const product = this.state.products.find((p) => p.id === id && !p.deletedAt);
    if (!product) throw new CatalogueError(404, "PRODUCT_NOT_FOUND", "Product not found.");

    const before = {
      sku: product.sku,
      name: product.name,
      categoryId: product.categoryId,
      additionalCategoryIds: productCategoryIds(product).slice(1),
      brandId: product.brandId,
      status: product.status,
      isVisible: product.isVisible,
      stockStatus: product.stockStatus,
      stockQuantity: product.stockQuantity,
    };

    const previousCategoryIds = productCategoryIds(product);
    const nextPrimaryCategoryId = patch.categoryId ?? product.categoryId;
    if (patch.categoryId !== undefined && patch.categoryId !== product.categoryId) {
      const target = this.state.categories.find((c) => c.id === patch.categoryId && !c.deletedAt);
      if (!target) throw new CatalogueError(404, "CATEGORY_NOT_FOUND", "Assigned category does not exist.");
      if (actor.role !== "MD" && !target.isVisible) {
        throw new CatalogueError(403, "CATEGORY_INACTIVE", "Admin can only assign products to active, visible categories.");
      }
    }
    const nextAdditionalCategoryIds =
      patch.additionalCategoryIds !== undefined
        ? this.resolveAdditionalCategoryIds(actor, nextPrimaryCategoryId, patch.additionalCategoryIds)
        : previousCategoryIds.slice(1).filter((categoryId) => categoryId !== nextPrimaryCategoryId);
    const categoryReassigned =
      nextPrimaryCategoryId !== product.categoryId ||
      JSON.stringify(nextAdditionalCategoryIds) !== JSON.stringify(previousCategoryIds.slice(1));
    product.categoryId = nextPrimaryCategoryId;
    if (nextAdditionalCategoryIds.length > 0) product.additionalCategoryIds = nextAdditionalCategoryIds;
    else delete product.additionalCategoryIds;

    if (patch.brandId !== undefined) {
      if (patch.brandId && !this.state.brands.some((b) => b.id === patch.brandId && !b.deletedAt)) {
        throw new CatalogueError(404, "BRAND_NOT_FOUND", "Assigned brand does not exist.");
      }
      product.brandId = patch.brandId || null;
    }

    if (patch.sku !== undefined && patch.sku.trim().toLowerCase() !== product.sku.toLowerCase()) {
      if (this.state.products.some((p) => !p.deletedAt && p.id !== id && p.sku.toLowerCase() === patch.sku!.trim().toLowerCase())) {
        throw new CatalogueError(409, "DUPLICATE_SKU", `SKU "${patch.sku.trim()}" already exists.`);
      }
      product.sku = patch.sku.trim();
    }

    if (patch.name !== undefined) product.name = patch.name.trim();
    if (patch.slug !== undefined) product.slug = slugify(patch.slug);
    if (patch.description !== undefined) product.description = patch.description.trim();
    if (patch.technicalSpecs !== undefined) product.technicalSpecs = patch.technicalSpecs;
    if (patch.attributes !== undefined) product.attributes = patch.attributes;
    if (patch.status !== undefined) product.status = patch.status;
    if (patch.isVisible !== undefined) product.isVisible = patch.isVisible;
    if (patch.stockStatus !== undefined) product.stockStatus = patch.stockStatus;

    const ts = now();
    if (patch.images !== undefined) {
      product.images = patch.images.map((img, idx) => ({
        id: img.id || `img-${randomUUID().slice(0, 8)}`,
        imageUrl: img.imageUrl.trim(),
        imageAlt: img.imageAlt.trim(),
        imageSourceUrl: img.imageSourceUrl?.trim() || null,
        sortOrder: img.sortOrder ?? idx,
        isPrimary: img.isPrimary ?? idx === 0,
        updatedAt: ts,
      }));
    }
    if (patch.variants !== undefined) {
      product.variants = patch.variants.map((v) => ({
        id: v.id || `var-${randomUUID().slice(0, 8)}`,
        sku: v.sku.trim(),
        color: v.color?.trim() || null,
        size: v.size?.trim() || null,
        stockQuantity: v.stockQuantity ?? 0,
        stockStatus: v.stockStatus ?? "IN_STOCK",
        attributes: v.attributes ?? {},
      }));
      if (patch.stockQuantity === undefined) {
        product.stockQuantity = product.variants.reduce((sum, v) => sum + v.stockQuantity, 0);
      }
    }
    if (patch.stockQuantity !== undefined) product.stockQuantity = patch.stockQuantity;
    product.updatedBy = actor.id;
    product.updatedAt = ts;

    const after = {
      sku: product.sku,
      name: product.name,
      categoryId: product.categoryId,
      additionalCategoryIds: nextAdditionalCategoryIds,
      brandId: product.brandId,
      status: product.status,
      isVisible: product.isVisible,
      stockStatus: product.stockStatus,
      stockQuantity: product.stockQuantity,
    };

    await this.audit(
      actor,
      categoryReassigned ? "catalogue.product.reassigned" : "catalogue.product.updated",
      "CATALOGUE_PRODUCT",
      product.id,
      before,
      after,
    );
    return clone(product);
    });
  }

  async deleteProduct(actor: StaffUser, id: string): Promise<void> {
    return this.withWriteLock(async () => {
    const product = this.state.products.find((p) => p.id === id && !p.deletedAt);
    if (!product) throw new CatalogueError(404, "PRODUCT_NOT_FOUND", "Product not found.");
    const before = { sku: product.sku, name: product.name, categoryId: product.categoryId };
    product.deletedAt = now();
    product.isVisible = false;
    product.status = "ARCHIVED";
    product.updatedBy = actor.id;
    product.updatedAt = product.deletedAt;

    await this.audit(actor, "catalogue.product.deleted", "CATALOGUE_PRODUCT", id, before, { deleted: true });
    });
  }

  /* ----------------------------------------------------- category requests */

  async submitCategoryRequest(
    actor: StaffUser,
    input: {
      requestType: CategoryRequestType;
      targetCategoryId?: string | null;
      requestedName: string;
      parentCategoryId?: string | null;
      description?: string | null;
      suggestedImageUrl?: string | null;
      businessJustification: string;
    },
  ): Promise<CatalogueCategoryRequest> {
    return this.withWriteLock(async () => {
    if (input.requestType === "CATEGORY_IMAGE_CHANGE") {
      if (!input.targetCategoryId) {
        throw new CatalogueError(422, "TARGET_REQUIRED", "Select the category whose image you want to update.");
      }
      const target = this.state.categories.find((c) => c.id === input.targetCategoryId && !c.deletedAt);
      if (!target) throw new CatalogueError(404, "CATEGORY_NOT_FOUND", "Target category was not found.");
      if (!input.suggestedImageUrl) {
        throw new CatalogueError(422, "IMAGE_REQUIRED", "Provide a suggested image URL for the image change request.");
      }
    } else if (input.parentCategoryId) {
      const parent = this.state.categories.find((c) => c.id === input.parentCategoryId && !c.deletedAt);
      if (!parent) throw new CatalogueError(404, "PARENT_NOT_FOUND", "Parent category does not exist.");
      if (parent.depth >= 3) {
        throw new CatalogueError(422, "MAX_DEPTH", "New categories cannot be placed beneath Product Type (depth 3).");
      }
    }

    const request: CatalogueCategoryRequest = {
      id: `req-${randomUUID().slice(0, 10)}`,
      requestType: input.requestType,
      targetCategoryId: input.targetCategoryId || null,
      requestedName: input.requestedName.trim(),
      parentCategoryId: input.parentCategoryId || null,
      description: input.description?.trim() || null,
      suggestedImageUrl: input.suggestedImageUrl?.trim() || null,
      businessJustification: input.businessJustification.trim(),
      status: "PENDING",
      requestedBy: actor.id,
      requestedByName: actor.fullName,
      reviewedBy: null,
      reviewedByName: null,
      reviewComment: null,
      createdCategoryId: null,
      createdAt: now(),
      reviewedAt: null,
    };
    this.state.requests.push(request);

    await this.audit(actor, "catalogue.request.submitted", "CATALOGUE_REQUEST", request.id, undefined, {
      requestType: request.requestType,
      requestedName: request.requestedName,
      parentCategoryId: request.parentCategoryId,
      targetCategoryId: request.targetCategoryId,
    });
    return clone(request);
    });
  }

  async cancelCategoryRequest(actor: StaffUser, id: string): Promise<CatalogueCategoryRequest> {
    return this.withWriteLock(async () => {
    const req = this.state.requests.find((r) => r.id === id);
    if (!req) throw new CatalogueError(404, "REQUEST_NOT_FOUND", "Category request not found.");
    if (req.status !== "PENDING") {
      throw new CatalogueError(409, "REQUEST_ALREADY_RESOLVED", `Cannot cancel a request that is already ${req.status.toLowerCase()}.`);
    }
    if (actor.role !== "MD" && req.requestedBy !== actor.id) {
      throw new CatalogueError(403, "FORBIDDEN", "You can only cancel your own pending category requests.");
    }
    req.status = "CANCELLED";
    req.reviewedAt = now();
    await this.audit(actor, "catalogue.request.cancelled", "CATALOGUE_REQUEST", req.id, { status: "PENDING" }, { status: "CANCELLED" });
    return clone(req);
    });
  }

  async reviewCategoryRequest(
    actor: StaffUser,
    id: string,
    input: { decision: "APPROVED" | "REJECTED"; reviewComment: string },
  ): Promise<{ request: CatalogueCategoryRequest; createdCategory: CatalogueCategory | null }> {
    return this.withWriteLock(async () => {
    const req = this.state.requests.find((r) => r.id === id);
    if (!req) throw new CatalogueError(404, "REQUEST_NOT_FOUND", "Category request not found.");
    if (req.status !== "PENDING") {
      throw new CatalogueError(409, "REQUEST_ALREADY_RESOLVED", `This request has already been ${req.status.toLowerCase()}.`);
    }

    let createdCategory: CatalogueCategory | null = null;

    if (input.decision === "APPROVED") {
      if (req.requestType === "CATEGORY_IMAGE_CHANGE" && req.targetCategoryId) {
        await this.updateCategoryUnlocked(actor, req.targetCategoryId, {
          imageUrl: req.suggestedImageUrl,
          imageAlt: req.description || `${req.requestedName} representative image`,
        });
      } else {
        createdCategory = await this.createCategoryUnlocked(actor, {
          name: req.requestedName,
          parentId: req.parentCategoryId,
          description: req.description,
          imageUrl: req.suggestedImageUrl,
          imageAlt: req.suggestedImageUrl ? `${req.requestedName} category image` : null,
          isVisible: true,
        });
        req.createdCategoryId = createdCategory.id;
      }
    }

    req.status = input.decision;
    req.reviewedBy = actor.id;
    req.reviewedByName = actor.fullName;
    req.reviewComment = input.reviewComment.trim();
    req.reviewedAt = now();

    await this.audit(
      actor,
      input.decision === "APPROVED" ? "catalogue.request.approved" : "catalogue.request.rejected",
      "CATALOGUE_REQUEST",
      req.id,
      { status: "PENDING" },
      {
        status: req.status,
        reviewComment: req.reviewComment,
        createdCategoryId: req.createdCategoryId,
        targetCategoryId: req.targetCategoryId,
      },
    );

    return { request: clone(req), createdCategory };
    });
  }

  /**
   * Transactional bulk product operation executed under the store write lock.
   * Validates every target before mutating so partial updates never occur.
   */
  async bulkUpdateProducts(
    actor: StaffUser,
    input: {
      ids: string[];
      action: "publish" | "draft" | "set_stock" | "reassign_category" | "delete";
      stockStatus?: StockStatus;
      targetCategoryId?: string;
    },
  ): Promise<{ affected: number; ids: string[] }> {
    return this.withWriteLock(async () => {
      const uniqueIds = Array.from(new Set(input.ids.filter(Boolean)));
      if (uniqueIds.length === 0) {
        throw new CatalogueError(400, "EMPTY_SELECTION", "Select at least one product first.");
      }

      const targets = uniqueIds.map((id) => {
        const prod = this.state.products.find((p) => p.id === id && !p.deletedAt);
        if (!prod) throw new CatalogueError(404, "PRODUCT_NOT_FOUND", `Product "${id}" was not found.`);
        return prod;
      });

      if (input.action === "reassign_category") {
        const destId = input.targetCategoryId;
        if (!destId) throw new CatalogueError(400, "MISSING_CATEGORY", "Choose a destination category.");
        const destCat = this.state.categories.find((c) => c.id === destId && !c.deletedAt);
        if (!destCat) throw new CatalogueError(404, "CATEGORY_NOT_FOUND", "Destination category does not exist.");
        if (!destCat.isVisible && actor.role !== "MD") {
          throw new CatalogueError(403, "CATEGORY_HIDDEN", "Admin users can only assign products to active visible categories.");
        }
      }

      const ts = now();
      for (const product of targets) {
        const before = {
          status: product.status,
          isVisible: product.isVisible,
          stockStatus: product.stockStatus,
          categoryId: product.categoryId,
          additionalCategoryIds: productCategoryIds(product).slice(1),
        };

        if (input.action === "publish") {
          product.status = "PUBLISHED";
          product.isVisible = true;
        } else if (input.action === "draft") {
          product.status = "DRAFT";
          product.isVisible = false;
        } else if (input.action === "set_stock") {
          if (!input.stockStatus) throw new CatalogueError(400, "MISSING_STOCK", "Choose a stock status.");
          product.stockStatus = input.stockStatus;
          for (const v of product.variants) v.stockStatus = input.stockStatus;
        } else if (input.action === "reassign_category" && input.targetCategoryId) {
          const remainingAdditional = productCategoryIds(product).filter(
            (categoryId) => categoryId !== product.categoryId && categoryId !== input.targetCategoryId,
          );
          product.categoryId = input.targetCategoryId;
          if (remainingAdditional.length > 0) product.additionalCategoryIds = remainingAdditional;
          else delete product.additionalCategoryIds;
        } else if (input.action === "delete") {
          product.deletedAt = ts;
          product.status = "ARCHIVED";
          product.isVisible = false;
        }

        product.updatedBy = actor.id;
        product.updatedAt = ts;

        await this.audit(
          actor,
          input.action === "delete"
            ? "catalogue.product.deleted"
            : input.action === "reassign_category"
              ? "catalogue.product.reassigned"
              : "catalogue.product.bulk_updated",
          "CATALOGUE_PRODUCT",
          product.id,
          before,
          {
            bulkAction: input.action,
            status: product.status,
            isVisible: product.isVisible,
            stockStatus: product.stockStatus,
            categoryId: product.categoryId,
            additionalCategoryIds: productCategoryIds(product).slice(1),
          },
        );
      }

      return { affected: targets.length, ids: uniqueIds };
    });
  }

  /** Helper for breadcrumb resolution in API responses. */
  categoryBreadcrumb(categoryId: string): string {
    const byId = new Map(this.state.categories.map((c) => [c.id, c]));
    return buildCategoryPath(categoryId, byId)
      .map((c) => c.name)
      .join(" → ");
  }
}

type CatalogueGlobal = typeof globalThis & { __rexylCatalogueStore?: CatalogueStore };

export function getCatalogueStore(): CatalogueStore {
  const g = globalThis as CatalogueGlobal;
  if (!g.__rexylCatalogueStore) {
    g.__rexylCatalogueStore = new CatalogueStore();
  }
  return g.__rexylCatalogueStore;
}

/** Async accessor that waits for PostgreSQL/local durable hydration to settle. */
export async function getCatalogueStoreReady(): Promise<CatalogueStore> {
  const store = getCatalogueStore();
  await store.whenReady();
  return store;
}

/** Test helper to reset the catalogue store to its clean seeded state. */
export function resetCatalogueStore(): void {
  const g = globalThis as CatalogueGlobal;
  delete g.__rexylCatalogueStore;
}
