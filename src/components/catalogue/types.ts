import type {
  CatalogueBrand,
  CatalogueCategory,
  CatalogueCategoryRequest,
  CatalogueFilter,
  CatalogueProduct,
  CatalogueReport,
} from "@/domain/catalogue";
import type { StaffRole } from "@/domain/permissions";
import type { AuditLogEntry } from "@/lib/types";

export type CatalogueCapabilities = {
  canManageCategories: boolean;
  canDeleteCategories: boolean;
  canManageBrands: boolean;
  canManageFilters: boolean;
  canReviewRequests: boolean;
  canSubmitRequests: boolean;
  canManageProducts: boolean;
  canDeleteProducts: boolean;
  canViewAudit: boolean;
};

export type CatalogueStaffSummary = {
  id: string;
  fullName: string;
  role: StaffRole;
};

export type CatalogueDataPayload = {
  categories: CatalogueCategory[];
  brands: CatalogueBrand[];
  filters: CatalogueFilter[];
  products: CatalogueProduct[];
  requests: CatalogueCategoryRequest[];
  report: CatalogueReport;
  auditLogs: AuditLogEntry[];
};

export type ApiErrorShape = {
  error?: { code?: string; message?: string; details?: Record<string, unknown> };
};

export async function apiRequest<T>(
  path: string,
  method: "GET" | "POST" | "PATCH" | "DELETE",
  body?: unknown,
): Promise<T> {
  const response = await fetch(path, {
    method,
    credentials: "same-origin",
    headers: body !== undefined ? { "content-type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = (await response.json().catch(() => ({}))) as T & ApiErrorShape;
  if (!response.ok) {
    throw new Error(data.error?.message ?? `Request failed (${response.status}).`);
  }
  return data;
}
