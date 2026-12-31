"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { PublicCatalogueSnapshot } from "@/lib/catalogue-public-types";
import { PublicProductCard } from "@/components/public-catalogue/product-card";

type SortMode = "featured" | "name_asc" | "variants_desc" | "stock_first";

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" />
    </svg>
  );
}

function FilterIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 6h16M7 12h10M10 18h4" />
    </svg>
  );
}

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 20 20"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ transform: open ? "rotate(90deg)" : "rotate(0deg)", transition: "transform 160ms ease" }}
    >
      <path d="m7.5 5 5 5-5 5" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="m5 5 10 10M15 5 5 15" />
    </svg>
  );
}

export function CatalogueBrowser({
  snapshot,
  initialCategory = "",
  initialQuery = "",
  initialBrand = "",
}: {
  snapshot: PublicCatalogueSnapshot;
  initialCategory?: string;
  initialQuery?: string;
  initialBrand?: string;
}) {
  const catById = useMemo(() => new Map(snapshot.categories.map((c) => [c.id, c])), [snapshot.categories]);
  const catBySlug = useMemo(() => new Map(snapshot.categories.map((c) => [c.slug, c])), [snapshot.categories]);

  const resolvedInitialCat = useMemo(() => {
    if (!initialCategory) return "";
    if (catById.has(initialCategory)) return initialCategory;
    return catBySlug.get(initialCategory.toLowerCase())?.id ?? "";
  }, [initialCategory, catById, catBySlug]);

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(resolvedInitialCat);
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = { "cat-knits": true, "cat-workwear": true };
    if (resolvedInitialCat) {
      let cur = catById.get(resolvedInitialCat);
      while (cur) {
        init[cur.id] = true;
        cur = cur.parentId ? catById.get(cur.parentId) : undefined;
      }
    }
    return init;
  });

  const [search, setSearch] = useState(initialQuery);
  const [selectedBrands, setSelectedBrands] = useState<string[]>(initialBrand ? [initialBrand] : []);
  const [selectedColors, setSelectedColors] = useState<string[]>([]);
  const [selectedSizes, setSelectedSizes] = useState<string[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [selectedClassifications, setSelectedClassifications] = useState<string[]>([]);
  const [selectedCertifications, setSelectedCertifications] = useState<string[]>([]);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [newArrivalsOnly, setNewArrivalsOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortMode>("featured");
  const [sidebarVisible, setSidebarVisible] = useState(true);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Close mobile filter drawer on Escape and lock body scroll while open
  useEffect(() => {
    if (!mobileFiltersOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMobileFiltersOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileFiltersOpen]);

  const rootCategories = useMemo(
    () => snapshot.categories.filter((c) => c.depth === 1),
    [snapshot.categories],
  );

  const childrenByParent = useMemo(() => {
    const map = new Map<string | null, PublicCatalogueSnapshot["categories"]>();
    for (const cat of snapshot.categories) {
      const list = map.get(cat.parentId) ?? [];
      list.push(cat);
      map.set(cat.parentId, list);
    }
    return map;
  }, [snapshot.categories]);

  const selectedCategoryPath = useMemo(() => {
    if (!selectedCategoryId) return [];
    const trail: PublicCatalogueSnapshot["categories"] = [];
    let cur = catById.get(selectedCategoryId);
    while (cur) {
      trail.unshift(cur);
      cur = cur.parentId ? catById.get(cur.parentId) : undefined;
    }
    return trail;
  }, [selectedCategoryId, catById]);

  const allowedCategoryIds = useMemo(() => {
    if (!selectedCategoryId) return null;
    const allowed = new Set<string>([selectedCategoryId]);
    const queue = [selectedCategoryId];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const child of childrenByParent.get(cur) ?? []) {
        if (!allowed.has(child.id)) {
          allowed.add(child.id);
          queue.push(child.id);
        }
      }
    }
    return allowed;
  }, [selectedCategoryId, childrenByParent]);

  function toggleValue(list: string[], value: string, setter: (next: string[]) => void) {
    setter(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
  }

  function selectCategory(id: string) {
    setSelectedCategoryId(id);
    if (id) {
      const updates: Record<string, boolean> = {};
      let cur = catById.get(id);
      while (cur) {
        updates[cur.id] = true;
        cur = cur.parentId ? catById.get(cur.parentId) : undefined;
      }
      setExpandedNodes((prev) => ({ ...prev, ...updates }));
    }
  }

  function clearAllFilters() {
    setSelectedCategoryId("");
    setSearch("");
    setSelectedBrands([]);
    setSelectedColors([]);
    setSelectedSizes([]);
    setSelectedUsers([]);
    setSelectedClassifications([]);
    setSelectedCertifications([]);
    setInStockOnly(false);
    setNewArrivalsOnly(false);
  }

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = snapshot.products.filter((product) => {
      if (allowedCategoryIds && !(product.categoryIds ?? [product.categoryId]).some((categoryId) => allowedCategoryIds.has(categoryId))) {
        return false;
      }
      if (selectedBrands.length > 0 && (!product.brandId || !selectedBrands.includes(product.brandId))) return false;
      if (selectedColors.length > 0 && !product.colors.some((c) => selectedColors.includes(c.name))) return false;
      if (selectedSizes.length > 0 && !product.sizes.some((s) => selectedSizes.includes(s))) return false;
      if (selectedUsers.length > 0 && !(product.attributes.user ?? []).some((u) => selectedUsers.includes(u))) return false;
      if (
        selectedClassifications.length > 0 &&
        !(product.attributes.classification ?? []).some((cl) => selectedClassifications.includes(cl))
      ) {
        return false;
      }
      if (
        selectedCertifications.length > 0 &&
        !(product.attributes.certified_materials ?? []).some((cert) => selectedCertifications.includes(cert))
      ) {
        return false;
      }
      if (inStockOnly && product.stockStatus !== "IN_STOCK") return false;
      if (newArrivalsOnly && !product.isNewArrival) return false;

      if (q) {
        const hay = [
          product.name,
          product.sku,
          product.description,
          product.brandName ?? "",
          ...product.categoryPath.map((n) => n.name),
          ...product.colors.map((c) => c.name),
          ...product.variants.map((v) => v.sku),
          ...Object.values(product.technicalSpecs),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === "name_asc") sorted.sort((a, b) => a.name.localeCompare(b.name));
    else if (sortBy === "variants_desc") sorted.sort((a, b) => b.variants.length - a.variants.length || a.name.localeCompare(b.name));
    else if (sortBy === "stock_first") {
      const rank = { IN_STOCK: 0, LOW_STOCK: 1, MADE_TO_ORDER: 2, OUT_OF_STOCK: 3 };
      sorted.sort((a, b) => rank[a.stockStatus] - rank[b.stockStatus] || b.stockQuantity - a.stockQuantity);
    } else {
      sorted.sort((a, b) => Number(b.isNewArrival) - Number(a.isNewArrival) || b.variants.length - a.variants.length);
    }
    return sorted;
  }, [
    snapshot.products,
    allowedCategoryIds,
    selectedBrands,
    selectedColors,
    selectedSizes,
    selectedUsers,
    selectedClassifications,
    selectedCertifications,
    inStockOnly,
    newArrivalsOnly,
    search,
    sortBy,
  ]);

  const activeFilterChips: Array<{ key: string; label: string; onRemove: () => void }> = [
    ...(selectedCategoryId
      ? [{
          key: `cat-${selectedCategoryId}`,
          label: `Category: ${selectedCategoryPath.map((n) => n.name).join(" → ")}`,
          onRemove: () => setSelectedCategoryId(""),
        }]
      : []),
    ...selectedBrands.map((id) => ({
      key: `brand-${id}`,
      label: `Brand: ${snapshot.brands.find((b) => b.id === id)?.name ?? id}`,
      onRemove: () => setSelectedBrands((prev) => prev.filter((b) => b !== id)),
    })),
    ...selectedColors.map((c) => ({
      key: `color-${c}`,
      label: `Color: ${c}`,
      onRemove: () => setSelectedColors((prev) => prev.filter((x) => x !== c)),
    })),
    ...selectedSizes.map((s) => ({
      key: `size-${s}`,
      label: `Size: ${s}`,
      onRemove: () => setSelectedSizes((prev) => prev.filter((x) => x !== s)),
    })),
    ...selectedUsers.map((u) => ({
      key: `user-${u}`,
      label: `Fit: ${u}`,
      onRemove: () => setSelectedUsers((prev) => prev.filter((x) => x !== u)),
    })),
    ...selectedClassifications.map((cl) => ({
      key: `cls-${cl}`,
      label: cl,
      onRemove: () => setSelectedClassifications((prev) => prev.filter((x) => x !== cl)),
    })),
    ...selectedCertifications.map((cert) => ({
      key: `cert-${cert}`,
      label: cert,
      onRemove: () => setSelectedCertifications((prev) => prev.filter((x) => x !== cert)),
    })),
    ...(inStockOnly ? [{ key: "instock", label: "In stock only", onRemove: () => setInStockOnly(false) }] : []),
    ...(newArrivalsOnly ? [{ key: "new", label: "New arrivals", onRemove: () => setNewArrivalsOnly(false) }] : []),
  ];

  function renderTreeBranch(parentId: string | null) {
    const nodes = childrenByParent.get(parentId) ?? [];
    if (nodes.length === 0) return null;
    return (
      <ul className={parentId === null ? "pub-tree-root" : "pub-tree-sub"}>
        {nodes.map((node) => {
          const kids = childrenByParent.get(node.id) ?? [];
          const hasKids = kids.length > 0;
          const isOpen = Boolean(expandedNodes[node.id]);
          const isSelected = selectedCategoryId === node.id;

          return (
            <li key={node.id} className="pub-tree-li">
              <div className={`pub-tree-item${isSelected ? " is-selected" : ""}`}>
                {hasKids ? (
                  <button
                    type="button"
                    className="pub-tree-chevron"
                    aria-expanded={isOpen}
                    aria-label={isOpen ? `Collapse ${node.name}` : `Expand ${node.name}`}
                    onClick={() => setExpandedNodes((prev) => ({ ...prev, [node.id]: !prev[node.id] }))}
                  >
                    <ChevronIcon open={isOpen} />
                  </button>
                ) : (
                  <span className="pub-tree-dot" aria-hidden="true" />
                )}
                <button
                  type="button"
                  className="pub-tree-btn"
                  onClick={() => selectCategory(isSelected ? "" : node.id)}
                >
                  <span>{node.name}</span>
                  {node.productCount > 0 ? <span className="pub-tree-count num">{node.productCount}</span> : null}
                </button>
              </div>
              {hasKids && isOpen ? renderTreeBranch(node.id) : null}
            </li>
          );
        })}
      </ul>
    );
  }

  const filterSidebarContent = (
    <div className="pub-filter-stack">
      {/* 1. 3-Level Category Hierarchy */}
      <div className="pub-facet-group">
        <div className="pub-facet-head">
          <h2>Categories</h2>
          {selectedCategoryId ? (
            <button type="button" className="pub-facet-reset" onClick={() => setSelectedCategoryId("")}>
              All
            </button>
          ) : null}
        </div>
        <div className="pub-tree-scroll">{renderTreeBranch(null)}</div>
      </div>

      {/* 2. Quick Switches */}
      <div className="pub-facet-group">
        <h2>Availability</h2>
        <label className="pub-check-row">
          <input type="checkbox" checked={inStockOnly} onChange={(e) => setInStockOnly(e.target.checked)} />
          <span>In stock ready to ship</span>
        </label>
        <label className="pub-check-row">
          <input type="checkbox" checked={newArrivalsOnly} onChange={(e) => setNewArrivalsOnly(e.target.checked)} />
          <span>New arrivals</span>
        </label>
      </div>

      {/* 3. Color Swatch Facet (Clean Scandinavian swatch grid) */}
      {snapshot.facets.colors.length > 0 ? (
        <div className="pub-facet-group">
          <div className="pub-facet-head">
            <h2>Color</h2>
            {selectedColors.length > 0 ? (
              <button type="button" className="pub-facet-reset" onClick={() => setSelectedColors([])}>Clear</button>
            ) : null}
          </div>
          <div className="pub-facet-color-grid">
            {snapshot.facets.colors.map((c) => {
              const active = selectedColors.includes(c.name);
              return (
                <button
                  key={c.name}
                  type="button"
                  className={`pub-facet-color-dot${active ? " is-active" : ""}${c.light ? " is-light" : ""}`}
                  style={{ "--swatch": c.hex } as React.CSSProperties}
                  aria-label={`${c.name} (${c.count})`}
                  aria-pressed={active}
                  title={`${c.name} (${c.count})`}
                  onClick={() => toggleValue(selectedColors, c.name, setSelectedColors)}
                />
              );
            })}
          </div>
        </div>
      ) : null}

      {/* 4. Size Facet */}
      {snapshot.facets.sizes.length > 0 ? (
        <div className="pub-facet-group">
          <div className="pub-facet-head">
            <h2>Size</h2>
            {selectedSizes.length > 0 ? (
              <button type="button" className="pub-facet-reset" onClick={() => setSelectedSizes([])}>Clear</button>
            ) : null}
          </div>
          <div className="pub-size-pills">
            {snapshot.facets.sizes.map((s) => {
              const active = selectedSizes.includes(s.value);
              return (
                <button
                  key={s.value}
                  type="button"
                  className={`pub-size-pill${active ? " is-active" : ""}`}
                  aria-pressed={active}
                  onClick={() => toggleValue(selectedSizes, s.value, setSelectedSizes)}
                >
                  {s.value}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* 5. Brand Facet */}
      <div className="pub-facet-group">
        <div className="pub-facet-head">
          <h2>Brand</h2>
          {selectedBrands.length > 0 ? (
            <button type="button" className="pub-facet-reset" onClick={() => setSelectedBrands([])}>Clear</button>
          ) : null}
        </div>
        <div className="pub-check-list">
          {snapshot.brands.filter((b) => b.productCount > 0).map((brand) => (
            <label key={brand.id} className="pub-check-row">
              <input
                type="checkbox"
                checked={selectedBrands.includes(brand.id)}
                onChange={() => toggleValue(selectedBrands, brand.id, setSelectedBrands)}
              />
              <span>{brand.name}</span>
              <span className="pub-facet-cnt num">{brand.productCount}</span>
            </label>
          ))}
        </div>
      </div>

      {/* 6. Classification / EN Standards */}
      {snapshot.facets.classifications.length > 0 ? (
        <div className="pub-facet-group">
          <h2>Classification &amp; Standards</h2>
          <div className="pub-check-list">
            {snapshot.facets.classifications.map((cl) => (
              <label key={cl.value} className="pub-check-row">
                <input
                  type="checkbox"
                  checked={selectedClassifications.includes(cl.value)}
                  onChange={() => toggleValue(selectedClassifications, cl.value, setSelectedClassifications)}
                />
                <span>{cl.value}</span>
                <span className="pub-facet-cnt num">{cl.count}</span>
              </label>
            ))}
          </div>
        </div>
      ) : null}

      {/* 7. Certified Materials */}
      {snapshot.facets.certifications.length > 0 ? (
        <div className="pub-facet-group">
          <h2>Certified Materials</h2>
          <div className="pub-check-list">
            {snapshot.facets.certifications.map((cert) => (
              <label key={cert.value} className="pub-check-row">
                <input
                  type="checkbox"
                  checked={selectedCertifications.includes(cert.value)}
                  onChange={() => toggleValue(selectedCertifications, cert.value, setSelectedCertifications)}
                />
                <span>{cert.value}</span>
                <span className="pub-facet-cnt num">{cert.count}</span>
              </label>
            ))}
          </div>
        </div>
      ) : null}

      {/* 8. User / Fit */}
      {snapshot.facets.users.length > 0 ? (
        <div className="pub-facet-group">
          <h2>User / Fit</h2>
          <div className="pub-size-pills">
            {snapshot.facets.users.map((u) => {
              const active = selectedUsers.includes(u.value);
              return (
                <button
                  key={u.value}
                  type="button"
                  className={`pub-size-pill${active ? " is-active" : ""}`}
                  aria-pressed={active}
                  onClick={() => toggleValue(selectedUsers, u.value, setSelectedUsers)}
                >
                  {u.value} ({u.count})
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );

  return (
    <div className="pub-catalogue">
      {/* 6-Parent Balanced Division Strip */}
      <section className="pub-root-strip-wrap" aria-label="Six main product divisions">
        <div className="container">
          <div className="pub-root-grid-6">
            {rootCategories.map((root) => {
              const active = selectedCategoryPath[0]?.id === root.id;
              return (
                <button
                  key={root.id}
                  type="button"
                  className={`pub-root-tile${active ? " is-active" : ""}`}
                  onClick={() => selectCategory(active && selectedCategoryId === root.id ? "" : root.id)}
                >
                  <div className="pub-root-tile-img">
                    {root.imageUrl ? (
                      <img src={root.imageUrl} alt={root.imageAlt ?? root.name} loading="lazy" />
                    ) : (
                      <span className="pub-root-tile-monogram" aria-hidden="true">{root.name.slice(0, 2).toUpperCase()}</span>
                    )}
                  </div>
                  <div className="pub-root-tile-copy">
                    <strong>{root.name}</strong>
                    <span className="num">
                      {root.productCount} {root.productCount === 1 ? "style" : "styles"}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Faceted Showroom Layout */}
      <section className="pub-showroom-section">
        <div className="container">
          {/* Subcategory quick pills when a Main Category is selected */}
          {selectedCategoryPath[0] ? (() => {
            const rootNode = selectedCategoryPath[0];
            const subs = childrenByParent.get(rootNode.id) ?? [];
            if (subs.length === 0) return null;
            return (
              <div className="pub-sub-bar" aria-label={`${rootNode.name} subcategories`}>
                <button
                  type="button"
                  className={`pub-sub-pill${selectedCategoryId === rootNode.id ? " is-active" : ""}`}
                  onClick={() => selectCategory(rootNode.id)}
                >
                  All {rootNode.name}
                </button>
                {subs.map((sub) => {
                  const isActive = selectedCategoryId === sub.id || selectedCategoryPath[1]?.id === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      className={`pub-sub-pill${isActive ? " is-active" : ""}`}
                      onClick={() => selectCategory(sub.id)}
                    >
                      <span>{sub.name}</span>
                      {sub.productCount > 0 ? <span className="num">({sub.productCount})</span> : null}
                    </button>
                  );
                })}
              </div>
            );
          })() : null}

          <div className={`pub-showroom-layout${sidebarVisible ? "" : " is-sidebar-hidden"}`}>
            {/* Desktop Sticky Filter Rail (single source of truth on desktop > 1024px) */}
            {sidebarVisible ? (
              <aside className="pub-sidebar" aria-label="Catalogue filters">
                <div className="pub-sidebar-head">
                  <span className="pub-sidebar-title">
                    <FilterIcon />
                    <span>Filters</span>
                    {activeFilterChips.length > 0 ? (
                      <span className="pub-sidebar-badge num">{activeFilterChips.length}</span>
                    ) : null}
                  </span>
                  {activeFilterChips.length > 0 ? (
                    <button type="button" className="pub-facet-reset" onClick={clearAllFilters}>
                      Clear all
                    </button>
                  ) : null}
                </div>
                {filterSidebarContent}
              </aside>
            ) : null}

            {/* Product Results Area */}
            <div className="pub-results-col">
              {/* Toolbar: Search + Single Adaptive Filter Control + Result Count + Sort */}
              <div className="pub-toolbar">
                <div className="pub-search-box">
                  <SearchIcon />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search style, SKU, fabric, EN standard or color…"
                    aria-label="Search public catalogue"
                  />
                </div>

                <div className="pub-toolbar-right">
                  {/* Desktop-only sidebar show/hide toggle (no duplicate drawer!) */}
                  <button
                    type="button"
                    className="btn btn-sm pub-desktop-filter-toggle"
                    aria-pressed={sidebarVisible}
                    onClick={() => setSidebarVisible((prev) => !prev)}
                  >
                    <FilterIcon />
                    <span>{sidebarVisible ? "Hide filters" : `Show filters${activeFilterChips.length > 0 ? ` (${activeFilterChips.length})` : ""}`}</span>
                  </button>

                  {/* Tablet/Mobile-only drawer trigger (visible only when sidebar is hidden <= 1024px) */}
                  <button
                    type="button"
                    className="btn btn-sm pub-mobile-filter-btn"
                    onClick={() => setMobileFiltersOpen(true)}
                  >
                    <FilterIcon />
                    <span>Filters{activeFilterChips.length > 0 ? ` (${activeFilterChips.length})` : ""}</span>
                  </button>

                  <span className="pub-result-count num" role="status">
                    <strong>{filteredProducts.length}</strong>{" "}
                    {filteredProducts.length === 1 ? "style" : "styles"}
                  </span>

                  <label className="pub-sort-wrap">
                    <span className="sr-only">Sort products</span>
                    <select
                      className="select pub-sort-select"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as SortMode)}
                    >
                      <option value="featured">Sort: Featured</option>
                      <option value="stock_first">Sort: Availability</option>
                      <option value="variants_desc">Sort: Most variations</option>
                      <option value="name_asc">Sort: Name A–Z</option>
                    </select>
                  </label>
                </div>
              </div>

              {/* Active Filter Chips */}
              {activeFilterChips.length > 0 ? (
                <div className="pub-chips-bar" aria-label="Active filters">
                  {activeFilterChips.map((chip) => (
                    <button key={chip.key} type="button" className="pub-chip" onClick={chip.onRemove}>
                      <span>{chip.label}</span>
                      <CloseIcon />
                    </button>
                  ))}
                  <button type="button" className="pub-chip-clear" onClick={clearAllFilters}>
                    Clear all
                  </button>
                </div>
              ) : null}

              {/* Product Grid */}
              {filteredProducts.length === 0 ? (
                <div className="pub-empty">
                  <h3>No catalogue styles match those filters.</h3>
                  <p>
                    Try broadening your color, size or standard selection — or send us an open sourcing brief and our Dhaka merchandising team will develop custom specs to order.
                  </p>
                  <div className="row" style={{ gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
                    <button type="button" className="btn btn-sm" onClick={clearAllFilters}>
                      Reset all filters
                    </button>
                    <Link href="/brief" className="btn btn-primary btn-sm">
                      Start custom sourcing brief
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="pub-product-grid">
                  {filteredProducts.map((product) => (
                    <PublicProductCard key={product.id} product={product} />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Tablet / Mobile Slide-Over Filter Drawer (only active when <= 1024px) */}
      {mobileFiltersOpen ? (
        <div
          className="pub-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Filter catalogue"
          onClick={() => setMobileFiltersOpen(false)}
        >
          <div className="pub-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="pub-drawer-head">
              <strong>Filter &amp; categorize</strong>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMobileFiltersOpen(false)}>
                Close
              </button>
            </div>
            <div className="pub-drawer-body">{filterSidebarContent}</div>
            <div className="pub-drawer-foot">
              <button type="button" className="btn btn-sm" onClick={clearAllFilters}>
                Clear all
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setMobileFiltersOpen(false)}>
                Show {filteredProducts.length} styles
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
