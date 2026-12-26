"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  buildCategoryPath,
  FILTER_INPUT_TYPES,
  type CatalogueBrand,
  type CatalogueCategory,
  type CatalogueCategoryRequest,
  type CatalogueFilter,
  type CatalogueProduct,
  type CatalogueReport,
  type CategoryRequestType,
  type FilterInputType,
} from "@/domain/catalogue";
import type { AuditLogEntry } from "@/lib/types";
import { Badge, EmptyState, Progress, Stat } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { apiRequest, type CatalogueCapabilities, type CatalogueStaffSummary } from "@/components/catalogue/types";
import { ImageAssetPicker } from "@/components/catalogue/image-asset-picker";

/* ------------------------------------------------------------------ BRANDS */

export function BrandsPanel({
  brands,
  products,
  onMutated,
  onFlash,
}: {
  brands: CatalogueBrand[];
  products: CatalogueProduct[];
  onMutated: () => Promise<void>;
  onFlash: (message: string, tone?: "ok" | "error") => void;
}) {
  const [name, setName] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [website, setWebsite] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);

  const countByBrand = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of products) if (p.brandId) map.set(p.brandId, (map.get(p.brandId) ?? 0) + 1);
    return map;
  }, [products]);

  async function addBrand(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await apiRequest("/api/catalogue/brands", "POST", {
        name: name.trim(),
        logoUrl: logoUrl.trim() || null,
        website: website.trim() || null,
        description: description.trim() || null,
      });
      setName("");
      setLogoUrl("");
      setWebsite("");
      setDescription("");
      onFlash(`Brand "${name.trim()}" created.`);
      await onMutated();
    } catch (error) {
      onFlash(error instanceof Error ? error.message : "Could not create brand.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function toggleBrand(brand: CatalogueBrand) {
    setBusy(true);
    try {
      await apiRequest(`/api/catalogue/brands/${brand.id}`, "PATCH", { isActive: !brand.isActive });
      onFlash(`Brand "${brand.name}" ${!brand.isActive ? "activated" : "deactivated"}.`);
      await onMutated();
    } catch (error) {
      onFlash(error instanceof Error ? error.message : "Could not update brand.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function removeBrand(brand: CatalogueBrand) {
    setBusy(true);
    try {
      await apiRequest(`/api/catalogue/brands/${brand.id}`, "DELETE");
      onFlash(`Brand "${brand.name}" deleted and detached from products.`);
      await onMutated();
    } catch (error) {
      onFlash(error instanceof Error ? error.message : "Could not delete brand.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="desk-grid">
      <div className="stack">
        <div>
          <h2 style={{ fontSize: "1.12rem", marginBottom: 2 }}>Brand management</h2>
          <p className="small muted" style={{ margin: 0 }}>
            Brands are independent entities linked to products — never category nodes. Super Admin (MD/CEO) only.
          </p>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Brand</th>
                <th scope="col">Products</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {brands.map((brand) => (
                <tr key={brand.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{brand.name}</div>
                    <div className="small muted">{brand.description ?? brand.slug}</div>
                  </td>
                  <td className="small num">{countByBrand.get(brand.id) ?? 0}</td>
                  <td className="small">
                    <Badge tone={brand.isActive ? "ok" : "neutral"}>{brand.isActive ? "Active" : "Inactive"}</Badge>
                  </td>
                  <td className="small">
                    <div className="row" style={{ gap: 6 }}>
                      <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void toggleBrand(brand)}>
                        {brand.isActive ? "Disable" : "Enable"}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ color: "var(--danger)" }}
                        disabled={busy}
                        onClick={() => void removeBrand(brand)}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <aside>
        <section className="card">
          <h3 style={{ fontSize: "1.05rem" }}>Add brand</h3>
          <form onSubmit={addBrand} className="stack" style={{ gap: 10 }}>
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="label" htmlFor="brand-name">Brand name</label>
              <input id="brand-name" className="input" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
            </div>
            <ImageAssetPicker
              id="brand-logo"
              label="Brand logo (optional — upload or URL/path)"
              value={logoUrl}
              onChange={setLogoUrl}
              compact
            />
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="label" htmlFor="brand-web">Website (optional)</label>
              <input id="brand-web" className="input" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://..." />
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="label" htmlFor="brand-desc">Description</label>
              <textarea id="brand-desc" className="textarea" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
              {busy ? "Creating…" : "Create brand"}
            </button>
          </form>
        </section>
      </aside>
    </div>
  );
}

/* ----------------------------------------------------------------- FILTERS */

export function FiltersPanel({
  filters,
  categories,
  onMutated,
  onFlash,
}: {
  filters: CatalogueFilter[];
  categories: CatalogueCategory[];
  onMutated: () => Promise<void>;
  onFlash: (message: string, tone?: "ok" | "error") => void;
}) {
  const [code, setCode] = useState("");
  const [label, setLabel] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [inputType, setInputType] = useState<FilterInputType>("multi_select");
  const [optionsText, setOptionsText] = useState("");
  const [busy, setBusy] = useState(false);

  const rootCats = useMemo(() => categories.filter((c) => c.depth === 1), [categories]);
  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  async function addFilter(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const options = optionsText
        .split(",")
        .map((o) => o.trim())
        .filter(Boolean);
      await apiRequest("/api/catalogue/filters", "POST", {
        code: code.trim().toLowerCase(),
        label: label.trim(),
        categoryId: categoryId || null,
        inputType,
        options,
      });
      setCode("");
      setLabel("");
      setCategoryId("");
      setOptionsText("");
      onFlash(`Filter "${label.trim()}" configured.`);
      await onMutated();
    } catch (error) {
      onFlash(error instanceof Error ? error.message : "Could not create filter.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function toggleFilter(filter: CatalogueFilter) {
    setBusy(true);
    try {
      await apiRequest(`/api/catalogue/filters/${filter.id}`, "PATCH", { isActive: !filter.isActive });
      onFlash(`Filter "${filter.label}" ${!filter.isActive ? "enabled" : "disabled"}.`);
      await onMutated();
    } catch (error) {
      onFlash(error instanceof Error ? error.message : "Could not update filter.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function deleteFilter(filter: CatalogueFilter) {
    setBusy(true);
    try {
      await apiRequest(`/api/catalogue/filters/${filter.id}`, "DELETE");
      onFlash(`Filter "${filter.label}" removed.`);
      await onMutated();
    } catch (error) {
      onFlash(error instanceof Error ? error.message : "Could not delete filter.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="desk-grid">
      <div className="stack">
        <div>
          <h2 style={{ fontSize: "1.12rem", marginBottom: 2 }}>Category filters &amp; product attributes</h2>
          <p className="small muted" style={{ margin: 0 }}>
            Common global facets (brand, colors, size, new arrival) and category-specific attributes (classification, EN standards, certified materials). Super Admin (MD/CEO) only.
          </p>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Facet / code</th>
                <th scope="col">Scope</th>
                <th scope="col">Options</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filters.map((flt) => (
                <tr key={flt.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{flt.label}</div>
                    <div className="hint"><code>{flt.code}</code> · {flt.inputType}</div>
                  </td>
                  <td className="small">
                    {flt.categoryId ? (
                      <Badge tone="info">{catById.get(flt.categoryId)?.name ?? flt.categoryId}</Badge>
                    ) : (
                      <Badge tone="brand">Global common</Badge>
                    )}
                  </td>
                  <td className="small muted" style={{ maxWidth: 280 }}>
                    {flt.options.slice(0, 5).join(", ")}{flt.options.length > 5 ? ` +${flt.options.length - 5}` : ""}
                  </td>
                  <td className="small">
                    <Badge tone={flt.isActive ? "ok" : "neutral"}>{flt.isActive ? "Active" : "Disabled"}</Badge>
                  </td>
                  <td className="small">
                    <div className="row" style={{ gap: 6 }}>
                      <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void toggleFilter(flt)}>
                        {flt.isActive ? "Disable" : "Enable"}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ color: "var(--danger)" }}
                        disabled={busy}
                        onClick={() => void deleteFilter(flt)}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <aside>
        <section className="card">
          <h3 style={{ fontSize: "1.05rem" }}>Create filter / attribute</h3>
          <form onSubmit={addFilter} className="stack" style={{ gap: 10 }}>
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="label" htmlFor="flt-code">Attribute code</label>
              <input id="flt-code" className="input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. waterproof_rating" required />
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="label" htmlFor="flt-label">Display label</label>
              <input id="flt-label" className="input" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Waterproof Rating" required />
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="label" htmlFor="flt-scope">Category scope</label>
              <select id="flt-scope" className="select" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">Global (all categories)</option>
                {rootCats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="label" htmlFor="flt-type">Input type</label>
              <select id="flt-type" className="select" value={inputType} onChange={(e) => setInputType(e.target.value as FilterInputType)}>
                {FILTER_INPUT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="label" htmlFor="flt-opts">Allowed values (comma-separated)</label>
              <textarea id="flt-opts" className="textarea" rows={2} value={optionsText} onChange={(e) => setOptionsText(e.target.value)} placeholder="EN 343 Class 3, EN 343 Class 4, Water Repellent" />
            </div>
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
              {busy ? "Saving…" : "Create filter"}
            </button>
          </form>
        </section>
      </aside>
    </div>
  );
}

/* ---------------------------------------------------------------- REQUESTS */

export function RequestsPanel({
  requests,
  categories,
  staff,
  capabilities,
  preset,
  onClearPreset,
  onMutated,
  onFlash,
}: {
  requests: CatalogueCategoryRequest[];
  categories: CatalogueCategory[];
  staff: CatalogueStaffSummary;
  capabilities: CatalogueCapabilities;
  preset: { requestType: CategoryRequestType; parentId?: string; targetId?: string; targetName?: string } | null;
  onClearPreset: () => void;
  onMutated: () => Promise<void>;
  onFlash: (message: string, tone?: "ok" | "error") => void;
}) {
  const [requestType, setRequestType] = useState<CategoryRequestType>(preset?.requestType ?? "NEW_CATEGORY");
  const [targetCategoryId, setTargetCategoryId] = useState(preset?.targetId ?? "");
  const [requestedName, setRequestedName] = useState(preset?.targetName ?? "");
  const [parentCategoryId, setParentCategoryId] = useState(preset?.parentId ?? "");
  const [description, setDescription] = useState("");
  const [suggestedImageUrl, setSuggestedImageUrl] = useState("");
  const [justification, setJustification] = useState("");
  const [reviewComments, setReviewComments] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const byId = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const parentOptions = useMemo(
    () =>
      categories
        .filter((c) => c.depth < 3)
        .map((c) => ({
          id: c.id,
          label: buildCategoryPath(c.id, byId).map((n) => n.name).join(" → "),
        }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [categories, byId],
  );

  async function submitRequest(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await apiRequest("/api/catalogue/requests", "POST", {
        requestType,
        targetCategoryId: requestType === "CATEGORY_IMAGE_CHANGE" ? targetCategoryId : null,
        requestedName: requestedName.trim() || byId.get(targetCategoryId)?.name || "Category update",
        parentCategoryId: requestType === "NEW_CATEGORY" ? (parentCategoryId || null) : null,
        description: description.trim() || null,
        suggestedImageUrl: suggestedImageUrl.trim() || null,
        businessJustification: justification.trim(),
      });
      setRequestedName("");
      setDescription("");
      setSuggestedImageUrl("");
      setJustification("");
      onClearPreset();
      onFlash("Category request submitted for Super Admin (MD/CEO) approval.");
      await onMutated();
    } catch (error) {
      onFlash(error instanceof Error ? error.message : "Could not submit request.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function review(req: CatalogueCategoryRequest, decision: "APPROVED" | "REJECTED") {
    const comment = (reviewComments[req.id] ?? "").trim();
    if (comment.length < 3) {
      onFlash("Enter a review comment (at least 3 characters) before approving or rejecting.", "error");
      return;
    }
    setBusy(true);
    try {
      const result = await apiRequest<{ request: CatalogueCategoryRequest; createdCategory: CatalogueCategory | null }>(
        `/api/catalogue/requests/${req.id}/review`,
        "POST",
        { decision, reviewComment: comment },
      );
      if (decision === "APPROVED") {
        onFlash(
          result.createdCategory
            ? `Approved "${req.requestedName}" — automatically added to hierarchy (${result.createdCategory.id}).`
            : `Approved image change for "${req.requestedName}".`,
        );
      } else {
        onFlash(`Rejected "${req.requestedName}". Review history preserved.`);
      }
      await onMutated();
    } catch (error) {
      onFlash(error instanceof Error ? error.message : "Could not record review decision.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function cancelRequest(req: CatalogueCategoryRequest) {
    setBusy(true);
    try {
      await apiRequest(`/api/catalogue/requests/${req.id}/cancel`, "POST");
      onFlash(`Cancelled request "${req.requestedName}".`);
      await onMutated();
    } catch (error) {
      onFlash(error instanceof Error ? error.message : "Could not cancel request.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="desk-grid">
      <div className="stack">
        <div>
          <h2 style={{ fontSize: "1.12rem", marginBottom: 2 }}>Category request approval queue</h2>
          <p className="small muted" style={{ margin: 0 }}>
            {capabilities.canReviewRequests
              ? "Approve requests to automatically add categories into the hierarchy, or reject with comments. Full review history is preserved."
              : "Track your category creation and category image change requests submitted to Super Admin (MD/CEO)."}
          </p>
        </div>

        {requests.length === 0 ? (
          <EmptyState title="No category requests yet." body="Admin users can submit new category or image change requests on the right." />
        ) : (
          <div className="stack" style={{ gap: 12 }}>
            {requests.map((req) => {
              const parentLabel = req.parentCategoryId
                ? buildCategoryPath(req.parentCategoryId, byId).map((c) => c.name).join(" → ")
                : "Main Category (Root)";
              const canCancel = req.status === "PENDING" && (capabilities.canReviewRequests || req.requestedBy === staff.id);
              return (
                <article key={req.id} className="card" style={{ padding: 16 }}>
                  <div className="between" style={{ alignItems: "flex-start", gap: 10, marginBottom: 8 }}>
                    <div>
                      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                        <strong style={{ fontSize: "1rem" }}>{req.requestedName}</strong>
                        <Badge tone={req.requestType === "CATEGORY_IMAGE_CHANGE" ? "info" : "brand"}>
                          {req.requestType === "CATEGORY_IMAGE_CHANGE" ? "Image Change" : "New Category"}
                        </Badge>
                        <Badge
                          tone={
                            req.status === "APPROVED"
                              ? "ok"
                              : req.status === "REJECTED"
                                ? "danger"
                                : req.status === "PENDING"
                                  ? "warn"
                                  : "neutral"
                          }
                          dot
                        >
                          {req.status}
                        </Badge>
                      </div>
                      <p className="small muted" style={{ margin: "4px 0 0" }}>
                        {req.requestType === "NEW_CATEGORY" ? `Target parent: ${parentLabel}` : `Target category: ${byId.get(req.targetCategoryId ?? "")?.name ?? req.targetCategoryId}`}
                        {" · "}Requested by <strong>{req.requestedByName}</strong> · {formatDateTime(req.createdAt)}
                      </p>
                    </div>
                    {canCancel ? (
                      <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void cancelRequest(req)}>
                        Cancel request
                      </button>
                    ) : null}
                  </div>

                  {req.description ? <p className="small" style={{ margin: "0 0 6px" }}>{req.description}</p> : null}
                  <p className="small muted" style={{ margin: "0 0 6px" }}>
                    <strong>Business justification:</strong> {req.businessJustification}
                  </p>
                  {req.suggestedImageUrl ? (
                    <p className="hint" style={{ margin: "0 0 8px" }}>
                      Suggested image: <code>{req.suggestedImageUrl}</code>
                    </p>
                  ) : null}

                  {req.reviewedAt ? (
                    <div className="card card-flat" style={{ padding: 10, marginTop: 8 }}>
                      <p className="small" style={{ margin: 0 }}>
                        <strong>{req.status === "APPROVED" ? "Approved" : req.status === "REJECTED" ? "Rejected" : "Closed"}</strong>
                        {req.reviewedByName ? ` by ${req.reviewedByName}` : ""} · {formatDateTime(req.reviewedAt)}
                      </p>
                      {req.reviewComment ? <p className="small muted" style={{ margin: "3px 0 0" }}>{req.reviewComment}</p> : null}
                      {req.createdCategoryId ? (
                        <p className="hint" style={{ margin: "4px 0 0" }}>
                          Created taxonomy node: <code>{req.createdCategoryId}</code>
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  {req.status === "PENDING" && capabilities.canReviewRequests ? (
                    <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid var(--line)" }}>
                      <div className="field" style={{ marginBottom: 8 }}>
                        <label className="label" htmlFor={`review-${req.id}`}>Super Admin review comment</label>
                        <input
                          id={`review-${req.id}`}
                          className="input"
                          placeholder="Reason for approval or rejection…"
                          value={reviewComments[req.id] ?? ""}
                          onChange={(e) => setReviewComments((prev) => ({ ...prev, [req.id]: e.target.value }))}
                        />
                      </div>
                      <div className="row" style={{ gap: 8 }}>
                        <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => void review(req, "APPROVED")}>
                          Approve &amp; apply
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{ color: "var(--danger)" }}
                          disabled={busy}
                          onClick={() => void review(req, "REJECTED")}
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {capabilities.canSubmitRequests ? (
        <aside>
          <section className="card">
            <h3 style={{ fontSize: "1.05rem" }}>Submit category request</h3>
            <p className="small muted">
              Admin staff submit hierarchy additions or category image updates for Super Admin (MD/CEO) review.
            </p>
            <form onSubmit={submitRequest} className="stack" style={{ gap: 10 }}>
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="req-type">Request type</label>
                <select
                  id="req-type"
                  className="select"
                  value={requestType}
                  onChange={(e) => setRequestType(e.target.value as CategoryRequestType)}
                >
                  <option value="NEW_CATEGORY">New category / subcategory / product type</option>
                  <option value="CATEGORY_IMAGE_CHANGE">Category image change</option>
                </select>
              </div>

              {requestType === "CATEGORY_IMAGE_CHANGE" ? (
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="req-target">Target category</label>
                  <select
                    id="req-target"
                    className="select"
                    value={targetCategoryId}
                    onChange={(e) => {
                      setTargetCategoryId(e.target.value);
                      const target = byId.get(e.target.value);
                      if (target) setRequestedName(target.name);
                    }}
                    required
                  >
                    <option value="" disabled>Choose category…</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {buildCategoryPath(c.id, byId).map((n) => n.name).join(" → ")}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label className="label" htmlFor="req-name">Requested category name</label>
                    <input
                      id="req-name"
                      className="input"
                      value={requestedName}
                      onChange={(e) => setRequestedName(e.target.value)}
                      placeholder="e.g. Arc-Flash Bib Overalls"
                      required
                      minLength={2}
                    />
                  </div>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label className="label" htmlFor="req-parent">Parent category</label>
                    <select id="req-parent" className="select" value={parentCategoryId} onChange={(e) => setParentCategoryId(e.target.value)}>
                      <option value="">Main Category (Root · Depth 1)</option>
                      {parentOptions.map((opt) => (
                        <option key={opt.id} value={opt.id}>{opt.label}</option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="req-desc">Description</label>
                <textarea id="req-desc" className="textarea" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Scope of products or image notes" />
              </div>

              <ImageAssetPicker
                id="req-img"
                label={`Suggested image ${requestType === "CATEGORY_IMAGE_CHANGE" ? "(required — upload or URL/path)" : "(optional — upload or URL/path)"}`}
                value={suggestedImageUrl}
                onChange={setSuggestedImageUrl}
                required={requestType === "CATEGORY_IMAGE_CHANGE"}
                compact
              />

              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="req-just">Business justification</label>
                <textarea
                  id="req-just"
                  className="textarea"
                  rows={3}
                  value={justification}
                  onChange={(e) => setJustification(e.target.value)}
                  placeholder="Buyer demand, tender requirements, or merchandising gap..."
                  required
                  minLength={10}
                />
              </div>

              <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                {busy ? "Submitting…" : "Submit for Super Admin approval"}
              </button>
            </form>
          </section>
        </aside>
      ) : null}
    </div>
  );
}

/* ----------------------------------------------------------------- REPORTS */

export function ReportsPanel({ report }: { report: CatalogueReport }) {
  const maxCount = Math.max(1, ...report.productsByRootCategory.map((r) => r.count));
  return (
    <div className="stack" style={{ gap: 18 }}>
      <div className="stat-grid">
        <Stat label="Active main categories" value={report.activeMainCategories} hint={`${report.activeSubcategories} sub · ${report.activeProductTypes} types`} />
        <Stat label="Total products" value={report.totalProducts} hint={`${report.publishedProducts} published · ${report.draftProducts} draft`} tone="ok" />
        <Stat label="SKU variants" value={report.totalVariants} hint={`${report.productsWithoutImages} product(s) missing images`} />
        <Stat label="Stock alerts" value={report.lowOrOutOfStockProducts} hint="Low or out of stock" tone={report.lowOrOutOfStockProducts > 0 ? "warn" : undefined} />
      </div>

      <div className="grid grid-2">
        <section className="card">
          <h3 style={{ fontSize: "1.05rem" }}>Products by main category</h3>
          <div className="stack" style={{ gap: 10, marginTop: 10 }}>
            {report.productsByRootCategory.map((row) => (
              <div key={row.categoryId}>
                <div className="between small" style={{ marginBottom: 2 }}>
                  <span>{row.name}</span>
                  <span className="num muted">{row.count} product{row.count === 1 ? "" : "s"}</span>
                </div>
                <Progress value={(row.count / maxCount) * 100} label={row.name} />
              </div>
            ))}
          </div>
        </section>

        <section className="card">
          <h3 style={{ fontSize: "1.05rem" }}>Stock &amp; workflow health</h3>
          <ul className="stack" style={{ listStyle: "none", padding: 0, margin: "10px 0 0", gap: 8 }}>
            <li className="between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 6 }}>
              <span className="small">In stock</span>
              <Badge tone="ok">{report.stockBreakdown.IN_STOCK}</Badge>
            </li>
            <li className="between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 6 }}>
              <span className="small">Low stock</span>
              <Badge tone="warn">{report.stockBreakdown.LOW_STOCK}</Badge>
            </li>
            <li className="between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 6 }}>
              <span className="small">Out of stock</span>
              <Badge tone="danger">{report.stockBreakdown.OUT_OF_STOCK}</Badge>
            </li>
            <li className="between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 6 }}>
              <span className="small">Made to order</span>
              <Badge tone="info">{report.stockBreakdown.MADE_TO_ORDER}</Badge>
            </li>
            <li className="between">
              <span className="small">Category requests (Pending / Approved / Rejected)</span>
              <span className="small num">
                <strong>{report.pendingRequests}</strong> / {report.approvedRequests} / {report.rejectedRequests}
              </span>
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------- AUDIT */

export function AuditPanel({ logs }: { logs: AuditLogEntry[] }) {
  return (
    <section className="card">
      <div className="between" style={{ marginBottom: 12 }}>
        <div>
          <h2 style={{ fontSize: "1.1rem", marginBottom: 2 }}>Catalogue audit logs &amp; change history</h2>
          <p className="small muted" style={{ margin: 0 }}>
            Every category mutation, hierarchy move, deletion, product reassignment, brand/filter update, approval, and denied access attempt is logged.
          </p>
        </div>
        <Badge tone="ok">{logs.length} records</Badge>
      </div>
      {logs.length === 0 ? (
        <EmptyState title="No catalogue audit entries yet." body="Actions performed in the catalogue appear here immediately with before/after snapshots." />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col">Actor</th>
                <th scope="col">Action</th>
                <th scope="col">Entity</th>
                <th scope="col">Before / After</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className="small muted num" style={{ whiteSpace: "nowrap" }}>{formatDateTime(log.createdAt)}</td>
                  <td className="small"><strong>{log.actorName ?? log.actorType}</strong></td>
                  <td className="small"><code>{log.action}</code></td>
                  <td className="small">
                    <Badge tone="neutral">{log.entityType}</Badge>
                    {log.entityId ? <div className="hint">{log.entityId}</div> : null}
                  </td>
                  <td className="small" style={{ maxWidth: 380 }}>
                    {log.before ? <div className="hint">Before: {JSON.stringify(log.before)}</div> : null}
                    {log.after ? <div>After: {JSON.stringify(log.after)}</div> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
