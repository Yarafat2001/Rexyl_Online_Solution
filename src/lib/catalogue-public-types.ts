import type { CatalogueFilter, StockStatus } from "@/domain/catalogue";

export const COLOR_SWATCH_MAP: Record<string, { hex: string; code: string; light?: boolean }> = {
  "black": { hex: "#1b1d1f", code: "001" },
  "black 001": { hex: "#1b1d1f", code: "001" },
  "black/white 903": { hex: "#1b1d1f", code: "903" },
  "white": { hex: "#f8f7f4", code: "101", light: true },
  "white 101": { hex: "#f8f7f4", code: "101", light: true },
  "sand": { hex: "#d6cab8", code: "259", light: true },
  "sand 259": { hex: "#d6cab8", code: "259", light: true },
  "light sand 260": { hex: "#e0d6c5", code: "260", light: true },
  "heather grey": { hex: "#9ca3af", code: "041", light: true },
  "grey melange 041": { hex: "#9ca3af", code: "041", light: true },
  "medium greymelange 037": { hex: "#7d8590", code: "037" },
  "slate grey": { hex: "#6f7782", code: "021" },
  "dark grey 021": { hex: "#3d4248", code: "021" },
  "graphite 025": { hex: "#43474d", code: "025" },
  "charcoal": { hex: "#43474d", code: "025" },
  "hivis yellow": { hex: "#e5e819", code: "712", light: true },
  "fluorescent yellow 712": { hex: "#e5e819", code: "712", light: true },
  "hivis orange": { hex: "#ff5c1a", code: "240" },
  "red": { hex: "#c81e28", code: "607" },
  "red 607": { hex: "#c81e28", code: "607" },
  "burgundy": { hex: "#6b2330", code: "350" },
  "dark navy 401": { hex: "#152238", code: "401" },
  "navy": { hex: "#1d2c44", code: "403" },
  "navy 403": { hex: "#1d2c44", code: "403" },
  "indigo denim": { hex: "#283c5e", code: "430" },
  "royal blue": { hex: "#1f53a6", code: "406" },
  "royal 406": { hex: "#1f53a6", code: "406" },
  "cobolt blue 436": { hex: "#1b4d9e", code: "436" },
  "blue melange 421": { hex: "#5b7999", code: "421" },
  "ocean blue 427": { hex: "#1d6b8f", code: "427" },
  "forest green": { hex: "#214734", code: "308" },
  "army green 308": { hex: "#3d4935", code: "308" },
  "green 307": { hex: "#1f6a45", code: "307" },
  "emerald": { hex: "#107c55", code: "309" },
  "olive": { hex: "#555d3b", code: "305" },
  "olive 305": { hex: "#555d3b", code: "305" },
  "see in 3d": { hex: "#3b434d", code: "3D" },
};

export function resolveColorSwatch(colorName: string): { hex: string; code: string; light: boolean } {
  const trimmed = colorName.trim();
  const key = trimmed.toLowerCase();
  const codeMatch = /\b(\d{3})\s*$/.exec(trimmed);
  const extractedCode = codeMatch?.[1];
  const exact = COLOR_SWATCH_MAP[key];
  if (exact) return { hex: exact.hex, code: extractedCode ?? exact.code, light: Boolean(exact.light) };
  if (key.includes("see in 3d")) return { hex: "#3b434d", code: "3D", light: false };
  if (key.includes("yellow")) return { hex: "#e5e819", code: extractedCode ?? "712", light: true };
  if (key.includes("orange")) return { hex: "#ff5c1a", code: extractedCode ?? "240", light: false };
  if (key.includes("navy") || key.includes("indigo")) return { hex: "#1d2c44", code: extractedCode ?? "403", light: false };
  if (key.includes("royal") || key.includes("cobolt") || key.includes("cobalt") || key.includes("blue")) {
    return { hex: "#1f53a6", code: extractedCode ?? "406", light: false };
  }
  if (key.includes("emerald") || key.includes("green") || key.includes("olive")) {
    return { hex: key.includes("emerald") ? "#107c55" : "#274c37", code: extractedCode ?? "307", light: false };
  }
  if (key.includes("black")) return { hex: "#1b1d1f", code: extractedCode ?? "001", light: false };
  if (key.includes("white") || key.includes("cream") || key.includes("ivory")) return { hex: "#f8f7f4", code: extractedCode ?? "101", light: true };
  if (key.includes("sand") || key.includes("beige") || key.includes("khaki")) return { hex: "#d6cab8", code: extractedCode ?? "259", light: true };
  if (key.includes("red") || key.includes("crimson")) return { hex: "#c81e28", code: extractedCode ?? "607", light: false };
  if (key.includes("grey") || key.includes("gray") || key.includes("graphite") || key.includes("charcoal")) {
    return { hex: "#525861", code: extractedCode ?? "025", light: false };
  }
  return { hex: "#2b2f33", code: extractedCode ?? "099", light: false };
}

function slugColorKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function findProductImageIndexForColor(
  product: Pick<PublicCatalogueProduct, "images" | "colors">,
  colorName: string,
): number {
  if (product.images.length === 0) return 0;
  const fallbackIdx = Math.max(0, product.images.findIndex((img) => img.isPrimary));
  const raw = colorName.trim();
  if (!raw) return fallbackIdx;

  const lower = raw.toLowerCase();
  const slug = slugColorKey(raw);

  const byAlt = product.images.findIndex((img) => {
    const alt = (img.imageAlt ?? "").trim().toLowerCase();
    return alt.endsWith(`— ${lower}`) || alt.endsWith(`- ${lower}`) || alt === lower;
  });
  if (byAlt !== -1) return byAlt;

  if (slug) {
    const byUrlStem = product.images.findIndex((img) => {
      const cleanUrl = img.imageUrl.split("?")[0]?.split("#")[0] ?? "";
      const filename = cleanUrl.split("/").pop() ?? "";
      const stem = filename.replace(/\.[^.]+$/, "").toLowerCase();
      return stem === slug || stem.endsWith(`-${slug}`);
    });
    if (byUrlStem !== -1) return byUrlStem;
  }

  const colorIdx = product.colors.findIndex((c) => c.name.toLowerCase() === lower);
  if (colorIdx !== -1 && product.images.length === product.colors.length && product.images[colorIdx]) {
    return colorIdx;
  }

  return fallbackIdx;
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
