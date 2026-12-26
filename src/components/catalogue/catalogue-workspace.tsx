"use client";

import { useCallback, useState } from "react";
import type { CategoryRequestType } from "@/domain/catalogue";
import { Badge, Stat } from "@/components/ui";
import { ProductsPanel } from "@/components/catalogue/products-panel";
import { CategoriesPanel } from "@/components/catalogue/categories-panel";
import { AuditPanel, BrandsPanel, FiltersPanel, ReportsPanel, RequestsPanel } from "@/components/catalogue/governance-panels";
import {
  apiRequest,
  type CatalogueCapabilities,
  type CatalogueDataPayload,
  type CatalogueStaffSummary,
} from "@/components/catalogue/types";

type TabId = "products" | "categories" | "brands" | "filters" | "requests" | "reports" | "audit";

export function CatalogueWorkspace({
  initialTab,
  staff,
  capabilities,
  initialData,
}: {
  initialTab?: string;
  staff: CatalogueStaffSummary;
  capabilities: CatalogueCapabilities;
  initialData: CatalogueDataPayload;
}) {
  const isSuperAdmin = staff.role === "MD";

  const availableTabs: Array<{ id: TabId; label: string; count?: number }> = [
    { id: "products", label: "Products & SKUs", count: initialData.products.length },
    { id: "categories", label: isSuperAdmin ? "Categories & Hierarchy" : "Active Categories", count: initialData.categories.length },
    ...(capabilities.canManageBrands ? [{ id: "brands" as const, label: "Brands", count: initialData.brands.length }] : []),
    ...(capabilities.canManageFilters ? [{ id: "filters" as const, label: "Category Filters", count: initialData.filters.length }] : []),
    { id: "requests", label: "Category Requests", count: initialData.requests.filter((r) => r.status === "PENDING").length },
    { id: "reports", label: "Reports" },
    ...(capabilities.canViewAudit ? [{ id: "audit" as const, label: "Audit Logs" }] : []),
  ];

  const defaultTab: TabId =
    initialTab && availableTabs.some((t) => t.id === initialTab)
      ? (initialTab as TabId)
      : isSuperAdmin
        ? "categories"
        : "products";

  const [activeTab, setActiveTab] = useState<TabId>(defaultTab);
  const [data, setData] = useState<CatalogueDataPayload>(initialData);
  const [notice, setNotice] = useState<{ message: string; tone: "ok" | "error" } | null>(null);
  const [requestPreset, setRequestPreset] = useState<{
    requestType: CategoryRequestType;
    parentId?: string;
    targetId?: string;
    targetName?: string;
  } | null>(null);

  const flash = useCallback((message: string, tone: "ok" | "error" = "ok") => {
    setNotice({ message, tone });
  }, []);

  const refreshAll = useCallback(async () => {
    const fresh = await apiRequest<CatalogueDataPayload>("/api/catalogue/overview", "GET");
    setData({
      categories: fresh.categories,
      brands: fresh.brands,
      filters: fresh.filters,
      products: fresh.products,
      requests: fresh.requests,
      report: fresh.report,
      auditLogs: fresh.auditLogs,
    });
  }, []);

  const tabs: Array<{ id: TabId; label: string; count?: number }> = [
    { id: "products", label: "Products & SKUs", count: data.products.length },
    { id: "categories", label: isSuperAdmin ? "Categories & Hierarchy" : "Active Categories", count: data.categories.length },
    ...(capabilities.canManageBrands ? [{ id: "brands" as const, label: "Brands", count: data.brands.length }] : []),
    ...(capabilities.canManageFilters ? [{ id: "filters" as const, label: "Category Filters", count: data.filters.length }] : []),
    { id: "requests", label: "Category Requests", count: data.requests.filter((r) => r.status === "PENDING").length },
    { id: "reports", label: "Reports" },
    ...(capabilities.canViewAudit ? [{ id: "audit" as const, label: "Audit Logs", count: data.auditLogs.length }] : []),
  ];

  return (
    <div className="stack" style={{ gap: 18 }}>
      <div className="desk-head" style={{ marginBottom: 4 }}>
        <div>
          <h1 style={{ marginBottom: 4 }}>Catalogue management</h1>
          <p className="muted" style={{ margin: 0 }}>
            {isSuperAdmin
              ? "Super Admin authority over 3-level taxonomy, brands, category filters, approval workflows, safe deletion and audit history."
              : "Operational product, image, SKU/variant, stock and category-assignment desk. Structural changes route through Super Admin approval."}
          </p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <Badge tone={isSuperAdmin ? "brand" : "info"}>
            {isSuperAdmin ? "Super Admin · Full Governance" : "Admin · Product Operations"}
          </Badge>
        </div>
      </div>

      {notice ? (
        <div
          className={notice.tone === "error" ? "callout callout-danger" : "callout callout-ok"}
          role="status"
          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}
        >
          <p className="small" style={{ margin: 0 }}>{notice.message}</p>
          <button
            type="button"
            aria-label="Dismiss notice"
            onClick={() => setNotice(null)}
            style={{ background: "none", border: 0, cursor: "pointer", fontSize: "1.1rem", color: "inherit", opacity: 0.7 }}
          >
            ×
          </button>
        </div>
      ) : null}

      <div className="stat-grid">
        <Stat label="Taxonomy nodes" value={data.report.totalCategories} hint={`${data.report.activeMainCategories} main · ${data.report.activeSubcategories} sub · ${data.report.activeProductTypes} types`} />
        <Stat label="Products" value={data.report.totalProducts} hint={`${data.report.publishedProducts} published · ${data.report.totalVariants} SKUs`} />
        <Stat
          label="Pending requests"
          value={data.report.pendingRequests}
          hint={isSuperAdmin ? "Awaiting your decision" : "Submitted for MD review"}
          tone={data.report.pendingRequests > 0 ? "warn" : undefined}
        />
        <Stat
          label={isSuperAdmin ? "Brands & filters" : "Stock alerts"}
          value={isSuperAdmin ? `${data.report.totalBrands} / ${data.report.totalFilters}` : data.report.lowOrOutOfStockProducts}
          hint={isSuperAdmin ? "Active brands / active facets" : "Low or out of stock"}
          tone={!isSuperAdmin && data.report.lowOrOutOfStockProducts > 0 ? "warn" : undefined}
        />
      </div>

      {/* Role-scoped tab bar */}
      <div className="cat-tabbar" role="tablist" aria-label="Catalogue sections">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`cat-tab${activeTab === tab.id ? " is-active" : ""}`}
            onClick={() => setActiveTab(tab.id)}
          >
            <span>{tab.label}</span>
            {tab.count !== undefined ? (
              <span className={`cat-tab-count num${tab.id === "requests" && tab.count > 0 ? " is-warn" : ""}`}>
                {tab.count}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {activeTab === "products" ? (
        <ProductsPanel
          products={data.products}
          categories={data.categories}
          brands={data.brands}
          capabilities={capabilities}
          onMutated={refreshAll}
          onFlash={flash}
        />
      ) : null}

      {activeTab === "categories" ? (
        <CategoriesPanel
          categories={data.categories}
          products={data.products}
          capabilities={capabilities}
          onMutated={refreshAll}
          onFlash={flash}
          onOpenRequestForm={(preset) => {
            setRequestPreset(preset);
            setActiveTab("requests");
          }}
        />
      ) : null}

      {activeTab === "brands" && capabilities.canManageBrands ? (
        <BrandsPanel brands={data.brands} products={data.products} onMutated={refreshAll} onFlash={flash} />
      ) : null}

      {activeTab === "filters" && capabilities.canManageFilters ? (
        <FiltersPanel filters={data.filters} categories={data.categories} onMutated={refreshAll} onFlash={flash} />
      ) : null}

      {activeTab === "requests" ? (
        <RequestsPanel
          key={requestPreset ? `${requestPreset.requestType}-${requestPreset.parentId ?? requestPreset.targetId ?? "new"}` : "default"}
          requests={data.requests}
          categories={data.categories}
          staff={staff}
          capabilities={capabilities}
          preset={requestPreset}
          onClearPreset={() => setRequestPreset(null)}
          onMutated={refreshAll}
          onFlash={flash}
        />
      ) : null}

      {activeTab === "reports" ? <ReportsPanel report={data.report} /> : null}

      {activeTab === "audit" && capabilities.canViewAudit ? <AuditPanel logs={data.auditLogs} /> : null}
    </div>
  );
}
