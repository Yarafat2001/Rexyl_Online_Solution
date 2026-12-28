"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  buildCategoryPath,
  descendantIds,
  PRODUCT_STATUSES,
  STOCK_STATUSES,
  type CatalogueBrand,
  type CatalogueCategory,
  type CatalogueProduct,
  type ProductStatus,
  type StockStatus,
} from "@/domain/catalogue";
import { COLOR_SWATCH_MAP, resolveColorSwatch } from "@/lib/catalogue-public-types";
import { Badge, EmptyState } from "@/components/ui";
import { apiRequest, type CatalogueCapabilities } from "@/components/catalogue/types";
import { ImageAssetPicker } from "@/components/catalogue/image-asset-picker";

type ImageDraft = { imageUrl: string; imageAlt: string; isPrimary: boolean };
type VariantDraft = { sku: string; color: string; size: string; stockQuantity: number; stockStatus: StockStatus };

const STOCK_LABEL: Record<StockStatus, string> = {
  IN_STOCK: "In stock",
  LOW_STOCK: "Low stock",
  OUT_OF_STOCK: "Out of stock",
  MADE_TO_ORDER: "Made to order",
};

const STOCK_TONE: Record<StockStatus, "ok" | "warn" | "danger" | "info"> = {
  IN_STOCK: "ok",
  LOW_STOCK: "warn",
  OUT_OF_STOCK: "danger",
  MADE_TO_ORDER: "info",
};

const QUICK_COLORS = [
  "Black 001",
  "White 101",
  "Dark navy 401",
  "Navy 403",
  "Cobolt blue 436",
  "Royal 406",
  "Red 607",
  "Fluorescent yellow 712",
  "Green 307",
  "Olive 305",
  "Graphite 025",
  "Sand 259",
] as const;

const QUICK_SIZES = ["XS", "S", "M", "L", "XL", "2XL", "3XL", "XXL", "One Size"] as const;

function specsToText(specs: Record<string, string>): string {
  return Object.entries(specs)
    .map(([k, v]) => `${k}: ${v}`)
    .join("\n");
}

function parseSpecsText(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const idx = line.indexOf(":");
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();
    if (key && value) out[key] = value;
  }
  return out;
}

export function ProductsPanel({
  products,
  categories,
  brands,
  capabilities,
  onMutated,
  onFlash,
}: {
  products: CatalogueProduct[];
  categories: CatalogueCategory[];
  brands: CatalogueBrand[];
  capabilities: CatalogueCapabilities;
  onMutated: () => Promise<void>;
  onFlash: (message: string, tone?: "ok" | "error") => void;
}) {
  const [search, setSearch] = useState("");
  const [filterCategoryId, setFilterCategoryId] = useState("");
  const [filterBrandId, setFilterBrandId] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterStock, setFilterStock] = useState("");

  const [editingId, setEditingId] = useState<string | "new" | null>(null);
  const [saving, setSaving] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkCategoryId, setBulkCategoryId] = useState("");

  // Form fields
  const [sku, setSku] = useState("");
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [brandId, setBrandId] = useState("");
  const [description, setDescription] = useState("");
  const [specsText, setSpecsText] = useState("");
  const [status, setStatus] = useState<ProductStatus>("PUBLISHED");
  const [isVisible, setIsVisible] = useState(true);
  const [stockStatus, setStockStatus] = useState<StockStatus>("IN_STOCK");
  const [stockQuantity, setStockQuantity] = useState(100);
  const [images, setImages] = useState<ImageDraft[]>([]);
  const [variants, setVariants] = useState<VariantDraft[]>([]);
  const [genColors, setGenColors] = useState<string[]>(["Black", "Navy"]);
  const [genSizes, setGenSizes] = useState<string[]>(["S", "M", "L", "XL"]);

  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const brandById = useMemo(() => new Map(brands.map((b) => [b.id, b])), [brands]);

  const categoryOptions = useMemo(() => {
    const visible = categories.filter((c) => capabilities.canManageCategories || c.isVisible);
    return visible
      .map((cat) => ({
        id: cat.id,
        label: buildCategoryPath(cat.id, categoryById).map((n) => n.name).join(" → "),
        depth: cat.depth,
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [categories, categoryById, capabilities.canManageCategories]);

  const filteredProducts = useMemo(() => {
    const needle = search.trim().toLowerCase();
    let allowedCatIds: Set<string> | null = null;
    if (filterCategoryId) {
      allowedCatIds = descendantIds(filterCategoryId, categories);
      allowedCatIds.add(filterCategoryId);
    }
    return products.filter((p) => {
      if (allowedCatIds && !allowedCatIds.has(p.categoryId)) return false;
      if (filterBrandId && p.brandId !== filterBrandId) return false;
      if (filterStatus && p.status !== filterStatus) return false;
      if (filterStock && p.stockStatus !== filterStock) return false;
      if (!needle) return true;
      return [p.name, p.sku, p.description, ...p.variants.map((v) => v.sku)].some((v) =>
        v.toLowerCase().includes(needle),
      );
    });
  }, [products, search, filterCategoryId, filterBrandId, filterStatus, filterStock, categories]);

  function openNew() {
    setEditingId("new");
    setSku("");
    setName("");
    setCategoryId(categoryOptions[0]?.id ?? "");
    setBrandId(brands[0]?.id ?? "");
    setDescription("");
    setSpecsText("Fabric weight: 220 GSM\nComposition: 100% Combed Cotton");
    setStatus("PUBLISHED");
    setIsVisible(true);
    setStockStatus("IN_STOCK");
    setStockQuantity(100);
    setImages([{ imageUrl: "", imageAlt: "", isPrimary: true }]);
    setVariants([{ sku: "", color: "Black", size: "L", stockQuantity: 100, stockStatus: "IN_STOCK" }]);
  }

  function openEdit(product: CatalogueProduct) {
    setEditingId(product.id);
    setSku(product.sku);
    setName(product.name);
    setCategoryId(product.categoryId);
    setBrandId(product.brandId ?? "");
    setDescription(product.description);
    setSpecsText(specsToText(product.technicalSpecs));
    setStatus(product.status);
    setIsVisible(product.isVisible);
    setStockStatus(product.stockStatus);
    setStockQuantity(product.stockQuantity);
    setImages(
      product.images.length > 0
        ? product.images.map((img) => ({
            imageUrl: img.imageUrl,
            imageAlt: img.imageAlt,
            isPrimary: img.isPrimary,
          }))
        : [{ imageUrl: "", imageAlt: "", isPrimary: true }],
    );
    setVariants(
      product.variants.map((v) => ({
        sku: v.sku,
        color: v.color ?? "",
        size: v.size ?? "",
        stockQuantity: v.stockQuantity,
        stockStatus: v.stockStatus,
      })),
    );
  }

  function generateVariantMatrix() {
    const baseSku = (sku.trim() || "RX-STYLE").toUpperCase();
    const colors = genColors.length > 0 ? genColors : ["Black"];
    const sizes = genSizes.length > 0 ? genSizes : ["One Size"];
    const next = [...variants.filter((v) => v.sku.trim().length > 0)];
    const existingKeys = new Set(next.map((v) => `${v.color.toLowerCase()}|${v.size.toLowerCase()}`));

    for (const color of colors) {
      const colorCode = color.replace(/[^a-zA-Z0-9]/g, "").slice(0, 3).toUpperCase();
      for (const size of sizes) {
        const key = `${color.toLowerCase()}|${size.toLowerCase()}`;
        if (existingKeys.has(key)) continue;
        existingKeys.add(key);
        const sizeCode = size.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
        next.push({
          sku: `${baseSku}-${colorCode}-${sizeCode}`,
          color,
          size,
          stockQuantity: 100,
          stockStatus: "IN_STOCK",
        });
      }
    }
    setVariants(next);
  }

  async function saveProduct(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      const cleanImages = images
        .filter((img) => img.imageUrl.trim().length > 0)
        .map((img, idx) => ({
          imageUrl: img.imageUrl.trim(),
          imageAlt: img.imageAlt.trim() || `${name} image ${idx + 1}`,
          sortOrder: idx,
          isPrimary: img.isPrimary,
        }));
      const cleanVariants = variants
        .filter((v) => v.sku.trim().length >= 2)
        .map((v) => ({
          sku: v.sku.trim(),
          color: v.color.trim() || null,
          size: v.size.trim() || null,
          stockQuantity: Number(v.stockQuantity) || 0,
          stockStatus: v.stockStatus,
        }));

      const uniqueColors = Array.from(new Set(cleanVariants.map((v) => v.color).filter((v): v is string => Boolean(v))));
      const uniqueSizes = Array.from(
        new Set(
          cleanVariants
            .flatMap((v) => (v.size ? v.size.split(",").map((s) => s.trim()).filter(Boolean) : [])),
        ),
      );
      const existingProduct = editingId && editingId !== "new" ? products.find((p) => p.id === editingId) : null;
      const preservedAttributes = Object.fromEntries(
        Object.entries(existingProduct?.attributes ?? {}).filter(([k]) => k !== "colors" && k !== "size"),
      );

      const payload = {
        sku: sku.trim(),
        name: name.trim(),
        categoryId,
        brandId: brandId || null,
        description: description.trim(),
        technicalSpecs: parseSpecsText(specsText),
        attributes: {
          ...preservedAttributes,
          ...(uniqueColors.length > 0 ? { colors: uniqueColors } : {}),
          ...(uniqueSizes.length > 0 ? { size: uniqueSizes } : {}),
        },
        status,
        isVisible,
        stockStatus,
        stockQuantity: cleanVariants.length > 0
          ? cleanVariants.reduce((sum, v) => sum + v.stockQuantity, 0)
          : Number(stockQuantity) || 0,
        images: cleanImages,
        variants: cleanVariants,
      };

      if (editingId === "new") {
        await apiRequest("/api/catalogue/products", "POST", payload);
        onFlash(`Product "${payload.name}" (${payload.sku}) created.`);
      } else if (editingId) {
        await apiRequest(`/api/catalogue/products/${editingId}`, "PATCH", payload);
        onFlash(`Product "${payload.name}" updated.`);
      }
      setEditingId(null);
      await onMutated();
    } catch (error) {
      onFlash(error instanceof Error ? error.message : "Could not save product.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function deleteProduct(product: CatalogueProduct) {
    setSaving(true);
    try {
      await apiRequest(`/api/catalogue/products/${product.id}`, "DELETE");
      setSelectedIds((prev) => prev.filter((id) => id !== product.id));
      onFlash(`Product "${product.name}" archived and removed from active catalogue.`);
      await onMutated();
    } catch (error) {
      onFlash(error instanceof Error ? error.message : "Could not delete product.", "error");
    } finally {
      setSaving(false);
    }
  }

  const visibleIds = useMemo(() => filteredProducts.map((p) => p.id), [filteredProducts]);
  const selectedVisibleCount = useMemo(
    () => selectedIds.filter((id) => visibleIds.includes(id)).length,
    [selectedIds, visibleIds],
  );
  const allVisibleSelected = visibleIds.length > 0 && selectedVisibleCount === visibleIds.length;

  function toggleSelectAllVisible() {
    if (allVisibleSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  }

  function toggleRowSelect(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function runBulkAction(
    action: "publish" | "draft" | "set_stock" | "reassign_category" | "delete",
    extra?: { stockStatus?: StockStatus; targetCategoryId?: string },
  ) {
    if (selectedIds.length === 0) return;
    setSaving(true);
    try {
      const res = await apiRequest<{ affected: number }>("/api/catalogue/products/bulk", "POST", {
        ids: selectedIds,
        action,
        ...extra,
      });
      setSelectedIds([]);
      setBulkCategoryId("");
      const labels: Record<typeof action, string> = {
        publish: "published",
        draft: "moved to draft",
        set_stock: `updated to ${STOCK_LABEL[extra?.stockStatus ?? "IN_STOCK"]}`,
        reassign_category: "reassigned to the new category",
        delete: "archived and removed",
      };
      onFlash(`${res.affected} product${res.affected === 1 ? "" : "s"} ${labels[action]}.`);
      await onMutated();
    } catch (error) {
      onFlash(error instanceof Error ? error.message : "Bulk operation failed.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="between" style={{ flexWrap: "wrap", gap: 10 }}>
        <div>
          <h2 style={{ fontSize: "1.12rem", marginBottom: 2 }}>Products, photography &amp; SKU variations</h2>
          <p className="small muted" style={{ margin: 0 }}>
            Upload or link studio images, generate color × size SKU matrices, update stock and assign styles directly to the 4-parent taxonomy.
          </p>
        </div>
        {capabilities.canManageProducts ? (
          <button type="button" className="btn btn-primary btn-sm" onClick={openNew}>
            + Add product
          </button>
        ) : null}
      </div>

      {/* Filter Toolbar */}
      <div className="card card-flat" style={{ padding: 14 }}>
        <div className="cat-filter-bar">
          <input
            type="search"
            className="input"
            placeholder="Search SKU, name or variant…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search products"
          />
          <select className="select" value={filterCategoryId} onChange={(e) => setFilterCategoryId(e.target.value)} aria-label="Filter by category">
            <option value="">All divisions</option>
            {categories.filter((c) => c.depth <= 2).map((c) => (
              <option key={c.id} value={c.id}>{c.depth === 2 ? `↳ ${c.name}` : c.name}</option>
            ))}
          </select>
          <select className="select" value={filterBrandId} onChange={(e) => setFilterBrandId(e.target.value)} aria-label="Filter by brand">
            <option value="">All lines</option>
            {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <select className="select" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} aria-label="Filter by status">
            <option value="">All statuses</option>
            {PRODUCT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <select className="select" value={filterStock} onChange={(e) => setFilterStock(e.target.value)} aria-label="Filter by stock">
            <option value="">All stock</option>
            {STOCK_STATUSES.map((s) => <option key={s} value={s}>{STOCK_LABEL[s]}</option>)}
          </select>
        </div>
      </div>

      {/* Dynamic Contextual Bulk-Selection Action Bar */}
      {capabilities.canManageProducts && selectedIds.length > 0 ? (
        <div className="adm-bulk-bar" role="region" aria-label="Bulk product actions">
          <div className="adm-bulk-left">
            <strong className="num">{selectedIds.length} selected</strong>
            <button type="button" className="adm-bulk-clear" onClick={() => setSelectedIds([])}>
              Clear
            </button>
          </div>
          <div className="adm-bulk-actions">
            <button type="button" className="btn btn-sm" disabled={saving} onClick={() => void runBulkAction("publish")}>
              Publish
            </button>
            <button type="button" className="btn btn-sm" disabled={saving} onClick={() => void runBulkAction("draft")}>
              Move to draft
            </button>
            <button type="button" className="btn btn-sm" disabled={saving} onClick={() => void runBulkAction("set_stock", { stockStatus: "IN_STOCK" })}>
              In stock
            </button>
            <button type="button" className="btn btn-sm" disabled={saving} onClick={() => void runBulkAction("set_stock", { stockStatus: "LOW_STOCK" })}>
              Low stock
            </button>
            <div className="adm-bulk-move">
              <select
                className="select"
                aria-label="Bulk reassign category"
                value={bulkCategoryId}
                onChange={(e) => setBulkCategoryId(e.target.value)}
              >
                <option value="">Move to category…</option>
                {categoryOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>{opt.label}</option>
                ))}
              </select>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={saving || !bulkCategoryId}
                onClick={() => void runBulkAction("reassign_category", { targetCategoryId: bulkCategoryId })}
              >
                Move
              </button>
            </div>
            {capabilities.canDeleteProducts ? (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={saving}
                onClick={() => void runBulkAction("delete")}
              >
                Delete ({selectedIds.length})
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Product Table */}
      {filteredProducts.length === 0 ? (
        <EmptyState
          title="No products match your filter."
          body="Adjust the search or add a new product to the catalogue."
          action={capabilities.canManageProducts ? <button type="button" className="btn btn-primary btn-sm" onClick={openNew}>Add product</button> : undefined}
        />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                {capabilities.canManageProducts ? (
                  <th scope="col" className="adm-check-col">
                    <input
                      type="checkbox"
                      className="adm-row-check"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAllVisible}
                      aria-label="Select all visible products"
                    />
                  </th>
                ) : null}
                <th scope="col">Product / SKU</th>
                <th scope="col">Category hierarchy</th>
                <th scope="col">Colors &amp; line</th>
                <th scope="col">Stock &amp; variants</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredProducts.map((product) => {
                const pathLabel = buildCategoryPath(product.categoryId, categoryById).map((c) => c.name).join(" → ");
                const brand = product.brandId ? brandById.get(product.brandId) : null;
                const primaryImg = product.images.find((i) => i.isPrimary) ?? product.images[0] ?? null;
                const isChecked = selectedIds.includes(product.id);
                const colors = Array.from(
                  new Set([
                    ...(product.attributes.colors ?? []),
                    ...product.variants.map((v) => v.color).filter((v): v is string => Boolean(v)),
                  ]),
                );
                return (
                  <tr key={product.id} className={isChecked ? "adm-row-selected" : undefined}>
                    {capabilities.canManageProducts ? (
                      <td className="adm-check-col">
                        <input
                          type="checkbox"
                          className="adm-row-check"
                          checked={isChecked}
                          onChange={() => toggleRowSelect(product.id)}
                          aria-label={`Select ${product.name}`}
                        />
                      </td>
                    ) : null}
                    <td>
                      <div className="row" style={{ gap: 10, alignItems: "center", flexWrap: "nowrap" }}>
                        <div className="admin-prod-thumb">
                          {primaryImg ? <img src={primaryImg.imageUrl} alt="" /> : <span>—</span>}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 600 }}>{product.name}</div>
                          <div className="small muted num">
                            {product.sku} · {product.images.length} img{product.images.length === 1 ? "" : "s"}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="small">{pathLabel || product.categoryId}</td>
                    <td className="small">
                      <div>{brand?.name ?? <span className="muted">—</span>}</div>
                      {colors.length > 0 ? (
                        <div className="row" style={{ gap: 4, marginTop: 4 }}>
                          {colors.slice(0, 5).map((c) => {
                            const sw = resolveColorSwatch(c);
                            return (
                              <span
                                key={c}
                                title={c}
                                className={`admin-swatch-dot${sw.light ? " is-light" : ""}`}
                                style={{ background: sw.hex }}
                              />
                            );
                          })}
                          {colors.length > 5 ? <span className="hint num">+{colors.length - 5}</span> : null}
                        </div>
                      ) : null}
                    </td>
                    <td className="small">
                      <Badge tone={STOCK_TONE[product.stockStatus]} dot>{STOCK_LABEL[product.stockStatus]}</Badge>
                      <div className="hint num" style={{ marginTop: 2 }}>
                        {product.stockQuantity} units · {product.variants.length} SKU{product.variants.length === 1 ? "" : "s"}
                      </div>
                    </td>
                    <td className="small">
                      <Badge tone={product.status === "PUBLISHED" ? "ok" : product.status === "ARCHIVED" ? "neutral" : "warn"}>
                        {product.status}
                      </Badge>
                      {!product.isVisible ? <div className="hint">Hidden</div> : null}
                    </td>
                    <td className="small">
                      <div className="row" style={{ gap: 6 }}>
                        {capabilities.canManageProducts ? (
                          <button type="button" className="btn btn-sm" onClick={() => openEdit(product)}>
                            Edit
                          </button>
                        ) : null}
                        {capabilities.canDeleteProducts ? (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ color: "var(--danger)" }}
                            disabled={saving}
                            onClick={() => void deleteProduct(product)}
                          >
                            Delete
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Slide-Over Product Editor Drawer */}
      {editingId ? (
        <div className="admin-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="prod-editor-title">
          <div className="admin-drawer admin-drawer-wide">
            <div className="admin-drawer-head">
              <div>
                <h3 id="prod-editor-title" style={{ fontSize: "1.12rem", margin: 0 }}>
                  {editingId === "new" ? "Add catalogue product" : `Edit product · ${sku}`}
                </h3>
                <p className="hint" style={{ margin: "2px 0 0" }}>
                  Supports file uploads + image URLs and automatic Color × Size variant generation.
                </p>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingId(null)}>
                Close
              </button>
            </div>

            <form onSubmit={saveProduct} className="admin-drawer-body stack" style={{ gap: 16 }}>
              <div className="grid grid-3" style={{ gap: 12 }}>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="prod-sku">Master SKU</label>
                  <input id="prod-sku" className="input" value={sku} onChange={(e) => setSku(e.target.value)} placeholder="RX-WP-450" required minLength={2} />
                </div>
                <div className="field" style={{ marginBottom: 0, gridColumn: "span 2" }}>
                  <label className="label" htmlFor="prod-name">Product name</label>
                  <input id="prod-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Insulated Hi-Vis Winter Parka" required minLength={2} />
                </div>
              </div>

              <div className="grid grid-2" style={{ gap: 12 }}>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="prod-cat">Category / Subcategory / Product Type</label>
                  <select id="prod-cat" className="select" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} required>
                    <option value="" disabled>Select an active category</option>
                    {categoryOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>{opt.label}</option>
                    ))}
                  </select>
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="prod-brand">Programme / Brand</label>
                  <select id="prod-brand" className="select" value={brandId} onChange={(e) => setBrandId(e.target.value)}>
                    <option value="">No brand assigned</option>
                    {brands.map((brand) => (
                      <option key={brand.id} value={brand.id}>{brand.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-3" style={{ gap: 12 }}>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="prod-status">Publishing status</label>
                  <select id="prod-status" className="select" value={status} onChange={(e) => setStatus(e.target.value as ProductStatus)}>
                    {PRODUCT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="prod-stock-status">Stock availability</label>
                  <select id="prod-stock-status" className="select" value={stockStatus} onChange={(e) => setStockStatus(e.target.value as StockStatus)}>
                    {STOCK_STATUSES.map((s) => <option key={s} value={s}>{STOCK_LABEL[s]}</option>)}
                  </select>
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="prod-stock-qty">Fallback stock qty</label>
                  <input id="prod-stock-qty" type="number" min={0} className="input" value={stockQuantity} onChange={(e) => setStockQuantity(Number(e.target.value))} />
                </div>
              </div>

              <div className="admin-toggle-row">
                <div>
                  <strong className="small">Visible on public catalogue</strong>
                  <p className="hint" style={{ margin: 0 }}>Published + visible products render live at /catalogue.</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isVisible}
                  className={`admin-switch${isVisible ? " is-on" : ""}`}
                  onClick={() => setIsVisible((v) => !v)}
                >
                  <span className="admin-switch-knob" />
                  <span>{isVisible ? "Visible" : "Hidden"}</span>
                </button>
              </div>

              <div className="grid grid-2" style={{ gap: 12 }}>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="prod-desc">Description</label>
                  <textarea id="prod-desc" className="textarea" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="prod-specs">Technical specifications (Key: Value per line)</label>
                  <textarea id="prod-specs" className="textarea" rows={3} value={specsText} onChange={(e) => setSpecsText(e.target.value)} />
                </div>
              </div>

              {/* Dual-Mode Product Images (Upload OR URL/Path) */}
              <div className="admin-section-box">
                <div className="between" style={{ marginBottom: 10 }}>
                  <div>
                    <strong className="small">Product photography (upload file or paste URL/path)</strong>
                    <p className="hint" style={{ margin: 0 }}>Mark one image as Primary for public showroom cards.</p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setImages((prev) => [...prev, { imageUrl: "", imageAlt: "", isPrimary: prev.length === 0 }])}
                  >
                    + Add image slot
                  </button>
                </div>

                <div className="stack" style={{ gap: 10 }}>
                  {images.map((img, idx) => (
                    <div key={idx} className="admin-img-slot">
                      <ImageAssetPicker
                        id={`prod-img-${idx}`}
                        value={img.imageUrl}
                        onChange={(nextUrl) =>
                          setImages((prev) => prev.map((it, i) => (i === idx ? { ...it, imageUrl: nextUrl } : it)))
                        }
                        compact
                      />
                      <div className="row" style={{ gap: 8, marginTop: 6, flexWrap: "wrap" }}>
                        <input
                          className="input"
                          style={{ flex: "1 1 200px" }}
                          placeholder="Image alt description (e.g. Front studio shot)"
                          value={img.imageAlt}
                          onChange={(e) =>
                            setImages((prev) => prev.map((it, i) => (i === idx ? { ...it, imageAlt: e.target.value } : it)))
                          }
                          aria-label={`Image ${idx + 1} alt text`}
                        />
                        <button
                          type="button"
                          className={`cat-vis-pill${img.isPrimary ? " is-on" : ""}`}
                          onClick={() => setImages((prev) => prev.map((it, i) => ({ ...it, isPrimary: i === idx })))}
                        >
                          {img.isPrimary ? "Primary image" : "Set primary"}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ color: "var(--danger)" }}
                          onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Dynamic Color × Size Matrix Generator + Variant Rows */}
              <div className="admin-section-box">
                <div className="between" style={{ marginBottom: 10, flexWrap: "wrap", gap: 8 }}>
                  <div>
                    <strong className="small">Color × Size SKU Variant Matrix</strong>
                    <p className="hint" style={{ margin: 0 }}>Pick colors and sizes to auto-generate SKUs, or add/edit rows manually.</p>
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <button type="button" className="btn btn-sm" onClick={generateVariantMatrix}>
                      Generate SKUs
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() =>
                        setVariants((prev) => [
                          ...prev,
                          { sku: sku ? `${sku}-${prev.length + 1}` : "", color: "", size: "", stockQuantity: 0, stockStatus: "IN_STOCK" },
                        ])
                      }
                    >
                      + Single row
                    </button>
                  </div>
                </div>

                {/* Quick Color & Size Picker Chips */}
                <div className="stack" style={{ gap: 8, marginBottom: 12 }}>
                  <div className="row" style={{ gap: 5, flexWrap: "wrap" }}>
                    {QUICK_COLORS.map((color) => {
                      const active = genColors.includes(color);
                      const sw = resolveColorSwatch(color);
                      return (
                        <button
                          key={color}
                          type="button"
                          className={`admin-chip-pick${active ? " is-active" : ""}`}
                          onClick={() =>
                            setGenColors((prev) => (prev.includes(color) ? prev.filter((c) => c !== color) : [...prev, color]))
                          }
                        >
                          <span className={`admin-swatch-dot${sw.light ? " is-light" : ""}`} style={{ background: sw.hex }} />
                          <span>{color}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="row" style={{ gap: 5, flexWrap: "wrap" }}>
                    {QUICK_SIZES.map((sz) => {
                      const active = genSizes.includes(sz);
                      return (
                        <button
                          key={sz}
                          type="button"
                          className={`admin-chip-pick num${active ? " is-active" : ""}`}
                          onClick={() =>
                            setGenSizes((prev) => (prev.includes(sz) ? prev.filter((s) => s !== sz) : [...prev, sz]))
                          }
                        >
                          {sz}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {variants.length === 0 ? (
                  <p className="small muted" style={{ margin: 0 }}>No variants added yet.</p>
                ) : (
                  <div className="stack" style={{ gap: 8 }}>
                    {variants.map((variant, idx) => (
                      <div key={idx} className="cat-variant-row">
                        <input
                          className="input"
                          placeholder="Variant SKU"
                          value={variant.sku}
                          onChange={(e) => setVariants((prev) => prev.map((v, i) => (i === idx ? { ...v, sku: e.target.value } : v)))}
                          aria-label={`Variant ${idx + 1} SKU`}
                        />
                        <input
                          className="input"
                          placeholder="Color"
                          value={variant.color}
                          onChange={(e) => setVariants((prev) => prev.map((v, i) => (i === idx ? { ...v, color: e.target.value } : v)))}
                          aria-label={`Variant ${idx + 1} color`}
                        />
                        <input
                          className="input"
                          placeholder="Size"
                          value={variant.size}
                          onChange={(e) => setVariants((prev) => prev.map((v, i) => (i === idx ? { ...v, size: e.target.value } : v)))}
                          aria-label={`Variant ${idx + 1} size`}
                        />
                        <input
                          type="number"
                          min={0}
                          className="input"
                          placeholder="Qty"
                          value={variant.stockQuantity}
                          onChange={(e) => setVariants((prev) => prev.map((v, i) => (i === idx ? { ...v, stockQuantity: Number(e.target.value) } : v)))}
                          aria-label={`Variant ${idx + 1} stock`}
                        />
                        <select
                          className="select"
                          value={variant.stockStatus}
                          onChange={(e) => setVariants((prev) => prev.map((v, i) => (i === idx ? { ...v, stockStatus: e.target.value as StockStatus } : v)))}
                          aria-label={`Variant ${idx + 1} status`}
                        >
                          {STOCK_STATUSES.map((s) => <option key={s} value={s}>{STOCK_LABEL[s]}</option>)}
                        </select>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setVariants((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="admin-drawer-foot">
                <button type="button" className="btn btn-sm" onClick={() => setEditingId(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                  {saving ? "Saving…" : editingId === "new" ? "Create product" : "Save product changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
