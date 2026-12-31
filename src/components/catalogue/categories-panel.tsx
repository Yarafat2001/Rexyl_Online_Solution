"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  buildCategoryPath,
  descendantIds,
  productCategoryIds,
  type CatalogueCategory,
  type CatalogueCategoryImpact,
  type CatalogueProduct,
} from "@/domain/catalogue";
import { Badge, Callout } from "@/components/ui";
import { apiRequest, type CatalogueCapabilities } from "@/components/catalogue/types";
import { ImageAssetPicker } from "@/components/catalogue/image-asset-picker";

const DEPTH_LABELS: Record<1 | 2 | 3, string> = {
  1: "Parent",
  2: "Subcategory",
  3: "Product type",
};

export function CategoriesPanel({
  categories,
  products,
  capabilities,
  onMutated,
  onFlash,
  onOpenRequestForm,
}: {
  categories: CatalogueCategory[];
  products: CatalogueProduct[];
  capabilities: CatalogueCapabilities;
  onMutated: () => Promise<void>;
  onFlash: (message: string, tone?: "ok" | "error") => void;
  onOpenRequestForm: (preset: { requestType: "NEW_CATEGORY" | "CATEGORY_IMAGE_CHANGE"; parentId?: string; targetId?: string; targetName?: string }) => void;
}) {
  const [search, setSearch] = useState("");
  const [selectedRootId, setSelectedRootId] = useState<string>("");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({
    "cat-knits": true,
    "cat-workwear": true,
  });
  const [busy, setBusy] = useState(false);

  // Slide-over Create / Edit Category Drawer (Super Admin only)
  const [formMode, setFormMode] = useState<"create" | "edit" | null>(null);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catName, setCatName] = useState("");
  const [catParentId, setCatParentId] = useState<string>("");
  const [catDescription, setCatDescription] = useState("");
  const [catSortOrder, setCatSortOrder] = useState(10);
  const [catVisible, setCatVisible] = useState(true);
  const [catImageUrl, setCatImageUrl] = useState("");
  const [catBannerUrl, setCatBannerUrl] = useState("");

  // Guided Safe Deletion Modal (Super Admin only — zero raw checkboxes!)
  const [deleteImpact, setDeleteImpact] = useState<CatalogueCategoryImpact | null>(null);
  const [reassignProductsTo, setReassignProductsTo] = useState("");
  const [reassignChildrenTo, setReassignChildrenTo] = useState("__root__");
  const [deleteReason, setDeleteReason] = useState("");

  const byId = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const rootCategories = useMemo(
    () => categories.filter((c) => c.depth === 1).sort((a, b) => a.sortOrder - b.sortOrder),
    [categories],
  );

  const directProductsCount = useMemo(() => {
    const map = new Map<string, number>();
    for (const product of products) {
      for (const categoryId of productCategoryIds(product)) {
        map.set(categoryId, (map.get(categoryId) ?? 0) + 1);
      }
    }
    return map;
  }, [products]);

  const branchProductsCount = useMemo(() => {
    const map = new Map<string, number>();
    for (const cat of categories) {
      const desc = descendantIds(cat.id, categories);
      desc.add(cat.id);
      let count = 0;
      for (const p of products) {
        if (productCategoryIds(p).some((categoryId) => desc.has(categoryId))) count += 1;
      }
      map.set(cat.id, count);
    }
    return map;
  }, [categories, products]);

  const childrenByParent = useMemo(() => {
    const map = new Map<string | null, CatalogueCategory[]>();
    for (const cat of categories) {
      const list = map.get(cat.parentId) ?? [];
      list.push(cat);
      map.set(cat.parentId, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
    }
    return map;
  }, [categories]);

  const validParentOptions = useMemo(() => {
    const excluded = editingCatId ? descendantIds(editingCatId, categories) : new Set<string>();
    if (editingCatId) excluded.add(editingCatId);
    return categories
      .filter((c) => c.depth < 3 && !excluded.has(c.id))
      .map((c) => ({
        id: c.id,
        label: `${buildCategoryPath(c.id, byId).map((n) => n.name).join(" → ")} (${DEPTH_LABELS[c.depth]})`,
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [categories, byId, editingCatId]);

  const reassignProductOptions = useMemo(() => {
    if (!deleteImpact) return [];
    const blocked = descendantIds(deleteImpact.categoryId, categories);
    blocked.add(deleteImpact.categoryId);
    return categories
      .filter((c) => !blocked.has(c.id))
      .map((c) => ({
        id: c.id,
        label: buildCategoryPath(c.id, byId).map((n) => n.name).join(" → "),
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [deleteImpact, categories, byId]);

  function openCreate(parentId = "") {
    setDeleteImpact(null);
    setFormMode("create");
    setEditingCatId(null);
    setCatName("");
    setCatParentId(parentId);
    setCatDescription("");
    setCatSortOrder(100);
    setCatVisible(true);
    setCatImageUrl("");
    setCatBannerUrl("");
  }

  function openEdit(cat: CatalogueCategory) {
    setDeleteImpact(null);
    setFormMode("edit");
    setEditingCatId(cat.id);
    setCatName(cat.name);
    setCatParentId(cat.parentId ?? "");
    setCatDescription(cat.description ?? "");
    setCatSortOrder(cat.sortOrder);
    setCatVisible(cat.isVisible);
    setCatImageUrl(cat.imageUrl ?? "");
    setCatBannerUrl(cat.bannerUrl ?? "");
  }

  async function saveCategory(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const payload = {
        name: catName.trim(),
        parentId: catParentId || null,
        description: catDescription.trim() || null,
        sortOrder: Number(catSortOrder) || 10,
        isVisible: catVisible,
        imageUrl: catImageUrl.trim() || null,
        bannerUrl: catBannerUrl.trim() || null,
      };
      if (formMode === "create") {
        await apiRequest("/api/catalogue/categories", "POST", payload);
        onFlash(`Category "${payload.name}" created and logged in audit trail.`);
      } else if (editingCatId) {
        await apiRequest(`/api/catalogue/categories/${editingCatId}`, "PATCH", payload);
        onFlash(`Category "${payload.name}" updated.`);
      }
      setFormMode(null);
      await onMutated();
    } catch (error) {
      onFlash(error instanceof Error ? error.message : "Could not save category.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function toggleVisibility(cat: CatalogueCategory) {
    setBusy(true);
    try {
      await apiRequest(`/api/catalogue/categories/${cat.id}`, "PATCH", { isVisible: !cat.isVisible });
      onFlash(`"${cat.name}" is now ${!cat.isVisible ? "visible" : "hidden"}.`);
      await onMutated();
    } catch (error) {
      onFlash(error instanceof Error ? error.message : "Could not toggle visibility.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function nudgeOrder(cat: CatalogueCategory, direction: -1 | 1) {
    setBusy(true);
    try {
      const nextSort = Math.max(0, cat.sortOrder + direction * 10);
      await apiRequest(`/api/catalogue/categories/${cat.id}`, "PATCH", { sortOrder: nextSort });
      onFlash(`Reordered "${cat.name}" (sort ${nextSort}).`);
      await onMutated();
    } catch (error) {
      onFlash(error instanceof Error ? error.message : "Could not reorder category.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function openSafeDelete(cat: CatalogueCategory) {
    setFormMode(null);
    setBusy(true);
    try {
      const data = await apiRequest<{ impact: CatalogueCategoryImpact }>(`/api/catalogue/categories/${cat.id}/impact`, "GET");
      setDeleteImpact(data.impact);
      setReassignProductsTo("");
      setReassignChildrenTo("__root__");
      setDeleteReason("");
    } catch (error) {
      onFlash(error instanceof Error ? error.message : "Could not inspect deletion impact.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function confirmSafeDelete(event: FormEvent) {
    event.preventDefault();
    if (!deleteImpact) return;
    if (deleteImpact.requiresProductReassignment && !reassignProductsTo) {
      onFlash("Select a destination category for associated products first.", "error");
      return;
    }
    setBusy(true);
    try {
      const payload = {
        confirm: true,
        reassignProductsToCategoryId: deleteImpact.requiresProductReassignment ? reassignProductsTo || null : null,
        reassignChildrenToCategoryId: deleteImpact.requiresChildReassignment
          ? (reassignChildrenTo === "__root__" ? null : reassignChildrenTo)
          : undefined,
        reason: deleteReason.trim() || "Super Admin confirmed safe deletion",
      };
      const result = await apiRequest<{ mode: string; reassignedProducts: number; reassignedChildren: number }>(
        `/api/catalogue/categories/${deleteImpact.categoryId}`,
        "DELETE",
        payload,
      );
      onFlash(
        `Category "${deleteImpact.categoryName}" safely ${result.mode}-deleted (${result.reassignedProducts} products reassigned, ${result.reassignedChildren} children reparented).`,
      );
      setDeleteImpact(null);
      await onMutated();
    } catch (error) {
      onFlash(error instanceof Error ? error.message : "Safe deletion blocked.", "error");
    } finally {
      setBusy(false);
    }
  }

  const needle = search.trim().toLowerCase();

  function matchesTree(cat: CatalogueCategory): boolean {
    if (!needle) return true;
    if (cat.name.toLowerCase().includes(needle) || cat.slug.includes(needle)) return true;
    const kids = childrenByParent.get(cat.id) ?? [];
    return kids.some(matchesTree);
  }

  function renderNodes(parentId: string | null): React.ReactNode {
    const rawList = (childrenByParent.get(parentId) ?? []).filter(matchesTree);
    const list =
      parentId === null && selectedRootId
        ? rawList.filter((c) => c.id === selectedRootId)
        : rawList;
    if (list.length === 0) return null;

    return (
      <ul className={parentId === null ? "cat-tree-root" : "cat-tree-children"}>
        {list.map((cat) => {
          const kids = childrenByParent.get(cat.id) ?? [];
          const hasKids = kids.length > 0;
          const isOpen = needle.length > 0 || Boolean(selectedRootId) || Boolean(expandedIds[cat.id]);
          const directCount = directProductsCount.get(cat.id) ?? 0;

          return (
            <li key={cat.id} className="cat-tree-item">
              <div className={`cat-tree-row depth-${cat.depth}`}>
                <div className="cat-tree-left">
                  {hasKids ? (
                    <button
                      type="button"
                      className="cat-tree-toggle"
                      aria-expanded={isOpen}
                      aria-label={isOpen ? `Collapse ${cat.name}` : `Expand ${cat.name}`}
                      onClick={() => setExpandedIds((prev) => ({ ...prev, [cat.id]: !prev[cat.id] }))}
                    >
                      {isOpen ? "▾" : "▸"}
                    </button>
                  ) : (
                    <span className="cat-tree-spacer" aria-hidden="true">•</span>
                  )}
                  {cat.imageUrl ? (
                    <img src={cat.imageUrl} alt="" className="cat-tree-thumb" />
                  ) : null}
                  <div style={{ minWidth: 0 }}>
                    <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                      <strong style={{ fontSize: cat.depth === 1 ? "0.95rem" : "0.87rem" }}>{cat.name}</strong>
                      <Badge tone={cat.depth === 1 ? "brand" : cat.depth === 2 ? "info" : "neutral"}>
                        {DEPTH_LABELS[cat.depth]}
                      </Badge>
                      {!cat.isVisible ? <Badge tone="warn">Hidden</Badge> : null}
                      {directCount > 0 ? <Badge tone="ok">{directCount} style{directCount === 1 ? "" : "s"}</Badge> : null}
                      {hasKids ? <span className="small muted num">{kids.length} child{kids.length === 1 ? "" : "ren"}</span> : null}
                    </div>
                    <div className="hint num" style={{ margin: 0 }}>
                      <code>{cat.id}</code> · sort {cat.sortOrder}
                    </div>
                  </div>
                </div>

                <div className="row" style={{ gap: 5, flexWrap: "wrap", justifyContent: "flex-end" }}>
                  {capabilities.canManageCategories ? (
                    <>
                      {cat.depth < 3 ? (
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => openCreate(cat.id)}>
                          + Child
                        </button>
                      ) : null}
                      <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void nudgeOrder(cat, -1)} title="Move up">↑</button>
                      <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void nudgeOrder(cat, 1)} title="Move down">↓</button>
                      <button type="button" className="btn btn-sm" onClick={() => openEdit(cat)}>Edit</button>
                      <button
                        type="button"
                        className={`cat-vis-pill${cat.isVisible ? " is-on" : ""}`}
                        disabled={busy}
                        onClick={() => void toggleVisibility(cat)}
                        title={cat.isVisible ? "Visible publicly — click to hide" : "Hidden — click to show"}
                      >
                        {cat.isVisible ? "Visible" : "Hidden"}
                      </button>
                      {capabilities.canDeleteCategories ? (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ color: "var(--danger)" }}
                          disabled={busy}
                          onClick={() => void openSafeDelete(cat)}
                        >
                          Delete
                        </button>
                      ) : null}
                    </>
                  ) : capabilities.canSubmitRequests ? (
                    <>
                      {cat.depth < 3 ? (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => onOpenRequestForm({ requestType: "NEW_CATEGORY", parentId: cat.id })}
                        >
                          Request child
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => onOpenRequestForm({ requestType: "CATEGORY_IMAGE_CHANGE", targetId: cat.id, targetName: cat.name })}
                      >
                        Request image change
                      </button>
                    </>
                  ) : null}
                </div>
              </div>
              {hasKids && isOpen ? renderNodes(cat.id) : null}
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="between" style={{ flexWrap: "wrap", gap: 10 }}>
        <div>
          <h2 style={{ fontSize: "1.12rem", marginBottom: 2 }}>
            {capabilities.canManageCategories ? "6-Parent Category & Child Hierarchy" : "Active Catalogue Categories"}
          </h2>
          <p className="small muted" style={{ margin: 0 }}>
            {capabilities.canManageCategories
              ? "Six core apparel & textile parent divisions with nested subcategories and product types. Upload or link images and manage visibility cleanly."
              : "Read-only taxonomy synced to the public catalogue. Submit a category or image change request to Super Admin (MD/CEO) for updates."}
          </p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          {capabilities.canManageCategories ? (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => openCreate(selectedRootId)}>
              {selectedRootId ? "+ Add child category" : "+ New category"}
            </button>
          ) : capabilities.canSubmitRequests ? (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onOpenRequestForm({ requestType: "NEW_CATEGORY" })}
            >
              Request new category
            </button>
          ) : null}
        </div>
      </div>

      {/* 6-Parent Visual Quick Selector */}
      <div className="admin-root-grid" role="group" aria-label="Filter by parent division">
        <button
          type="button"
          className={`admin-root-card${selectedRootId === "" ? " is-active" : ""}`}
          onClick={() => setSelectedRootId("")}
        >
          <span className="admin-root-badge num">{rootCategories.length}</span>
          <div>
            <strong>All Parent Divisions</strong>
            <span className="hint num" style={{ display: "block", margin: 0 }}>{categories.length} total nodes</span>
          </div>
        </button>
        {rootCategories.map((root) => (
          <button
            key={root.id}
            type="button"
            className={`admin-root-card${selectedRootId === root.id ? " is-active" : ""}`}
            onClick={() => setSelectedRootId(selectedRootId === root.id ? "" : root.id)}
          >
            {root.imageUrl ? (
              <img src={root.imageUrl} alt="" className="admin-root-thumb" />
            ) : (
              <span className="admin-root-badge">{root.name.slice(0, 2).toUpperCase()}</span>
            )}
            <div style={{ minWidth: 0 }}>
              <strong style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{root.name}</strong>
              <span className="hint num" style={{ display: "block", margin: 0 }}>
                {(childrenByParent.get(root.id) ?? []).length} sub · {branchProductsCount.get(root.id) ?? 0} styles
              </span>
            </div>
          </button>
        ))}
      </div>

      {/* Tree Search */}
      <div className="between" style={{ gap: 10, flexWrap: "wrap" }}>
        <input
          type="search"
          className="input"
          style={{ maxWidth: 360 }}
          placeholder="Search categories, subcategories or product types…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search categories"
        />
        <span className="small muted num">{categories.length} taxonomy nodes loaded</span>
      </div>

      <div className="card" style={{ padding: 14 }}>
        {renderNodes(null)}
      </div>

      {/* Slide-Over Create / Edit Category Drawer (Super Admin only) */}
      {formMode && capabilities.canManageCategories ? (
        <div className="admin-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="cat-editor-title">
          <div className="admin-drawer">
            <div className="admin-drawer-head">
              <div>
                <h3 id="cat-editor-title" style={{ fontSize: "1.1rem", margin: 0 }}>
                  {formMode === "create" ? "Create category node" : `Edit · ${catName}`}
                </h3>
                <p className="hint" style={{ margin: "2px 0 0" }}>Changes publish directly to the live public catalogue.</p>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFormMode(null)}>Close</button>
            </div>
            <form onSubmit={saveCategory} className="admin-drawer-body stack" style={{ gap: 14 }}>
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="cat-name">Category name</label>
                <input id="cat-name" className="input" value={catName} onChange={(e) => setCatName(e.target.value)} required minLength={2} />
              </div>

              <div className="grid grid-2" style={{ gap: 12 }}>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="cat-parent">Parent category</label>
                  <select id="cat-parent" className="select" value={catParentId} onChange={(e) => setCatParentId(e.target.value)}>
                    <option value="">None (Parent Division · Depth 1)</option>
                    {validParentOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>{opt.label}</option>
                    ))}
                  </select>
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="cat-sort">Sort order</label>
                  <input id="cat-sort" type="number" min={0} className="input" value={catSortOrder} onChange={(e) => setCatSortOrder(Number(e.target.value))} />
                </div>
              </div>

              <ImageAssetPicker
                id="cat-img"
                label="Category thumbnail (upload file or paste URL/path)"
                value={catImageUrl}
                onChange={setCatImageUrl}
              />

              <ImageAssetPicker
                id="cat-banner"
                label="Category banner (optional — upload or URL/path)"
                value={catBannerUrl}
                onChange={setCatBannerUrl}
              />

              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="cat-desc">Description</label>
                <textarea id="cat-desc" className="textarea" rows={3} value={catDescription} onChange={(e) => setCatDescription(e.target.value)} />
              </div>

              <div className="admin-toggle-row">
                <div>
                  <strong className="small">Public catalogue visibility</strong>
                  <p className="hint" style={{ margin: 0 }}>Controls whether buyers and Admin users see this category.</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={catVisible}
                  className={`admin-switch${catVisible ? " is-on" : ""}`}
                  onClick={() => setCatVisible((v) => !v)}
                >
                  <span className="admin-switch-knob" />
                  <span>{catVisible ? "Visible" : "Hidden"}</span>
                </button>
              </div>

              <div className="admin-drawer-foot">
                <button type="button" className="btn btn-sm" onClick={() => setFormMode(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                  {busy ? "Saving…" : formMode === "create" ? "Create category" : "Save changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Guided Safe Category Deletion Modal (Super Admin only — no checkboxes!) */}
      {deleteImpact && capabilities.canDeleteCategories ? (
        <div className="admin-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="safe-delete-title">
          <div className="admin-modal">
            <div className="admin-drawer-head">
              <div>
                <h3 id="safe-delete-title" style={{ fontSize: "1.1rem", color: "var(--danger)", margin: 0 }}>
                  Safe delete · {deleteImpact.categoryName}
                </h3>
                <p className="hint" style={{ margin: "2px 0 0" }}>
                  Soft-deletes this node while preserving products, child nodes and audit history.
                </p>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDeleteImpact(null)}>Close</button>
            </div>

            <form onSubmit={confirmSafeDelete} className="admin-drawer-body stack" style={{ gap: 14 }}>
              <div className="admin-impact-grid">
                <div className="admin-impact-tile">
                  <span className="num">{deleteImpact.directProductCount}</span>
                  <span>Direct products</span>
                </div>
                <div className="admin-impact-tile">
                  <span className="num">{deleteImpact.directChildCount}</span>
                  <span>Child categories</span>
                </div>
                <div className="admin-impact-tile">
                  <span className="num">{deleteImpact.attachedFilterCount}</span>
                  <span>Attached filters</span>
                </div>
                <div className="admin-impact-tile">
                  <span className="num">{deleteImpact.historicalRequestCount}</span>
                  <span>Past requests</span>
                </div>
              </div>

              <Callout tone={deleteImpact.canDeleteDirectly ? "warn" : "danger"} title={deleteImpact.canDeleteDirectly ? "Ready for safe soft-delete" : "Reassignment required before deletion"}>
                {deleteImpact.canDeleteDirectly
                  ? "No active products or child categories are blocked on this node. Confirming below soft-deletes it cleanly."
                  : "Products and/or child categories exist under this node. Choose their destination below so zero data is lost."}
              </Callout>

              {deleteImpact.requiresProductReassignment ? (
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="reassign-prods">
                    Move {deleteImpact.directProductCount} product(s) to category (required)
                  </label>
                  <select
                    id="reassign-prods"
                    className="select"
                    value={reassignProductsTo}
                    onChange={(e) => setReassignProductsTo(e.target.value)}
                    required
                  >
                    <option value="" disabled>Select destination category…</option>
                    {reassignProductOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>{opt.label}</option>
                    ))}
                  </select>
                </div>
              ) : null}

              {deleteImpact.requiresChildReassignment ? (
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="reassign-kids">
                    Move {deleteImpact.directChildCount} child categor{deleteImpact.directChildCount === 1 ? "y" : "ies"} to
                  </label>
                  <select
                    id="reassign-kids"
                    className="select"
                    value={reassignChildrenTo}
                    onChange={(e) => setReassignChildrenTo(e.target.value)}
                  >
                    <option value="__root__">Promote to Parent Division (Depth 1)</option>
                    {reassignProductOptions
                      .filter((opt) => (byId.get(opt.id)?.depth ?? 3) < 3)
                      .map((opt) => (
                        <option key={opt.id} value={opt.id}>{opt.label}</option>
                      ))}
                  </select>
                </div>
              ) : null}

              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="delete-reason">Audit reason (recorded in change log)</label>
                <input
                  id="delete-reason"
                  className="input"
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  placeholder="e.g. Consolidated into parent workwear line"
                  minLength={3}
                  required
                />
              </div>

              <div className="admin-drawer-foot">
                <button type="button" className="btn btn-sm" onClick={() => setDeleteImpact(null)}>Cancel</button>
                <button
                  type="submit"
                  className="btn btn-danger btn-sm"
                  disabled={busy || (deleteImpact.requiresProductReassignment && !reassignProductsTo) || deleteReason.trim().length < 3}
                >
                  {busy
                    ? "Processing…"
                    : deleteImpact.requiresProductReassignment || deleteImpact.requiresChildReassignment
                      ? "Reassign & safe delete"
                      : "Confirm safe deletion"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
