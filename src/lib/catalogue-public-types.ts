import type { CatalogueFilter, StockStatus } from "@/domain/catalogue";

export const COLOR_SWATCH_MAP: Record<string, { hex: string; code: string; light?: boolean }> = {
  "black": { hex: "#1b1d1f", code: "001" },
  "white": { hex: "#f8f7f4", code: "101", light: true },
  "sand": { hex: "#d6cab8", code: "140", light: true },
  "heather grey": { hex: "#9ca3af", code: "180", light: true },
  "slate grey": { hex: "#6f7782", code: "190" },
  "charcoal": { hex: "#43474d", code: "195" },
  "hivis yellow": { hex: "#e5e819", code: "210", light: true },
  "hivis orange": { hex: "#ff5c1a", code: "240" },
  "red": { hex: "#c81e28", code: "310" },
  "burgundy": { hex: "#6b2330", code: "350" },
  "navy": { hex: "#1d2c44", code: "410" },
  "indigo denim": { hex: "#283c5e", code: "430" },
  "royal blue": { hex: "#1f53a6", code: "450" },
  "forest green": { hex: "#214734", code: "620" },
  "olive": { hex: "#555d3b", code: "640" },
};

export function resolveColorSwatch(colorName: string): { hex: string; code: string; light: boolean } {
  const key = colorName.trim().toLowerCase();
  const exact = COLOR_SWATCH_MAP[key];
  if (exact) return { hex: exact.hex, code: exact.code, light: Boolean(exact.light) };
  if (key.includes("yellow")) return { hex: "#e5e819", code: "210", light: true };
  if (key.includes("orange")) return { hex: "#ff5c1a", code: "240", light: false };
  if (key.includes("navy") || key.includes("indigo")) return { hex: "#1d2c44", code: "410", light: false };
  if (key.includes("blue")) return { hex: "#25589b", code: "450", light: false };
  if (key.includes("green") || key.includes("olive")) return { hex: "#274c37", code: "620", light: false };
  if (key.includes("white") || key.includes("cream") || key.includes("ivory")) return { hex: "#f8f7f4", code: "101", light: true };
  if (key.includes("sand") || key.includes("beige") || key.includes("khaki")) return { hex: "#d6cab8", code: "140", light: true };
  if (key.includes("red") || key.includes("crimson")) return { hex: "#c81e28", code: "310", light: false };
  if (key.includes("grey") || key.includes("gray") || key.includes("charcoal")) return { hex: "#525861", code: "195", light: false };
  return { hex: "#2b2f33", code: "099", light: false };
}

export const STOCK_PUBLIC_META: Record<StockStatus, { label: string; tone: "ok" | "warn" | "danger" | "info" }> = {
  IN_STOCK: { label: "In stock", tone: "ok" },
  LOW_STOCK: { label: "Low stock", tone: "warn" },
  OUT_OF_STOCK: { label: "Restocking", tone: "danger" },
  MADE_TO_ORDER: { label: "Made to order", tone: "info" },
};

export type PublicCatalogueProduct = {
  id: string;
  sku: string;
  name: string;
  slug: string;
  categoryId: string;
  /** Every visible category the product belongs to (primary first). */
  categoryIds: string[];
  categoryPath: Array<{ id: string; name: string; slug: string; depth: 1 | 2 | 3 }>;
  rootCategoryId: string;
  rootCategoryName: string;
  brandId: string | null;
  brandName: string | null;
  description: string;
  technicalSpecs: Record<string, string>;
  attributes: Record<string, string[]>;
  colors: Array<{ name: string; hex: string; code: string; light: boolean }>;
  sizes: string[];
  stockStatus: StockStatus;
  stockQuantity: number;
  isNewArrival: boolean;
  images: Array<{ id: string; imageUrl: string; imageAlt: string; isPrimary: boolean }>;
  variants: Array<{
    id: string;
    sku: string;
    color: string | null;
    size: string | null;
    stockQuantity: number;
    stockStatus: StockStatus;
  }>;
  briefHref: string;
};

export type PublicCatalogueSnapshot = {
  categories: Array<{
    id: string;
    parentId: string | null;
    name: string;
    slug: string;
    depth: 1 | 2 | 3;
    description: string | null;
    imageUrl: string | null;
    imageAlt: string | null;
    productCount: number;
  }>;
  brands: Array<{ id: string; name: string; slug: string; description: string | null; productCount: number }>;
  filters: Array<{
    id: string;
    code: string;
    label: string;
    categoryId: string | null;
    inputType: CatalogueFilter["inputType"];
    options: string[];
  }>;
  products: PublicCatalogueProduct[];
  facets: {
    colors: Array<{ name: string; hex: string; light: boolean; count: number }>;
    sizes: Array<{ value: string; count: number }>;
    users: Array<{ value: string; count: number }>;
    classifications: Array<{ value: string; count: number }>;
    certifications: Array<{ value: string; count: number }>;
  };
};
