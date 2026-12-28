"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { PublicCatalogueProduct } from "@/lib/catalogue-public-types";
import { findProductImageIndexForColor, STOCK_PUBLIC_META } from "@/lib/catalogue-public-types";
import { PublicProductCard } from "@/components/public-catalogue/product-card";

function splitVariantSizes(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function variantMatchesSize(variantSize: string | null | undefined, selected: string): boolean {
  if (!selected) return true;
  const target = selected.trim().toLowerCase();
  return splitVariantSizes(variantSize).some((s) => s.toLowerCase() === target);
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 10h12m-5-5 5 5-5 5" />
    </svg>
  );
}

function ExpandIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

function ChevronLeftIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m15 6-6 6 6 6" />
    </svg>
  );
}

function ChevronRightIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

function FitIcon({ kind }: { kind: "Men" | "Women" | "Unisex" }) {
  if (kind === "Women") {
    return (
      <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="10" cy="5" r="2.2" />
        <path d="M7.4 13.5 9 8.5h2l1.6 5H7.4ZM8.8 13.5V17M11.2 13.5V17" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="10" cy="5" r="2.2" />
      <path d="M7.5 13V9.2c0-.7.5-1.2 1.2-1.2h2.6c.7 0 1.2.5 1.2 1.2V13M8.8 13v4M11.2 13v4" />
    </svg>
  );
}

function CareIconsRow() {
  return (
    <div className="bg-care-icons" aria-label="Garment care symbols: 60°C wash, do not bleach, low tumble dry, medium iron, do not dry clean">
      <span className="bg-care-icon" title="Machine wash 60°C">
        <svg viewBox="0 0 28 24" width="26" height="22" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M3 6h22l-2.5 13h-17L3 6Z" />
          <path d="M4.5 9.5c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 6 0" />
          <text x="14" y="16.8" textAnchor="middle" fontSize="6.5" fill="currentColor" stroke="none" fontWeight="700">60°</text>
        </svg>
      </span>
      <span className="bg-care-icon" title="Do not bleach">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M12 4 21 19H3L12 4Z" />
          <path d="m6 7 12 12M18 7 6 19" />
        </svg>
      </span>
      <span className="bg-care-icon" title="Tumble dry low">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5">
          <rect x="4" y="4" width="16" height="16" rx="1" />
          <circle cx="12" cy="12" r="5.5" />
          <circle cx="12" cy="12" r="1.2" fill="currentColor" />
        </svg>
      </span>
      <span className="bg-care-icon" title="Medium iron">
        <svg viewBox="0 0 26 24" width="24" height="22" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M5 17h16l-1.5-6H11c-3.5 0-5.5 2-6 6Z" />
          <path d="M9 11V8h9" />
          <circle cx="13" cy="14.2" r="1" fill="currentColor" />
          <circle cx="16.5" cy="14.2" r="1" fill="currentColor" />
        </svg>
      </span>
      <span className="bg-care-icon" title="Do not dry clean">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5">
          <circle cx="12" cy="12" r="7.5" />
          <path d="m6 6 12 12M18 6 6 18" />
        </svg>
      </span>
    </div>
  );
}

const SIZE_GUIDE_ROWS = [
  { size: "XS", chest: "86–91", waist: "74–79", length: "67" },
  { size: "S", chest: "92–97", waist: "80–85", length: "69" },
  { size: "M", chest: "98–103", waist: "86–91", length: "71" },
  { size: "L", chest: "104–110", waist: "92–98", length: "73" },
  { size: "XL", chest: "111–118", waist: "99–106", length: "75" },
  { size: "XXL", chest: "119–126", waist: "107–115", length: "77" },
  { size: "3XL", chest: "127–135", waist: "116–124", length: "79" },
] as const;

type AccordionId = "info" | "attrs" | "sizeTable" | "skuMatrix" | "description";

export function ProductDetailView({
  product,
  combineWith,
  similarProducts,
  briefCategoryCode,
}: {
  product: PublicCatalogueProduct;
  combineWith: PublicCatalogueProduct[];
  similarProducts: PublicCatalogueProduct[];
  briefCategoryCode: string;
}) {
  const [activeImageIdx, setActiveImageIdx] = useState<number>(() =>
    findProductImageIndexForColor(product, product.colors[0]?.name ?? ""),
  );
  const [selectedColor, setSelectedColor] = useState<string>(product.colors[0]?.name ?? "");
  const [selectedSize, setSelectedSize] = useState<string>(() => {
    const firstMatch = product.variants.find((v) => !product.colors[0] || v.color === product.colors[0].name);
    const matchSizes = splitVariantSizes(firstMatch?.size);
    return product.sizes[0] ?? matchSizes[0] ?? "";
  });
  const [selectedFit, setSelectedFit] = useState<"Men" | "Women" | "Unisex">(
    (product.attributes.user?.[0] as "Men" | "Women" | "Unisex") ?? "Unisex",
  );
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [openAccordions, setOpenAccordions] = useState<Record<AccordionId, boolean>>({
    info: true,
    attrs: false,
    sizeTable: false,
    skuMatrix: false,
    description: false,
  });
  const [carouselPage, setCarouselPage] = useState(0);

  const activeImage = product.images[activeImageIdx] ?? product.images[0] ?? null;
  const activeColorObj = product.colors.find((c) => c.name === selectedColor) ?? product.colors[0] ?? null;

  const activeVariant = useMemo(() => {
    if (product.variants.length === 0) return null;
    const exact = product.variants.find(
      (v) =>
        (!selectedColor || (v.color ?? "").toLowerCase() === selectedColor.toLowerCase()) &&
        (!selectedSize || variantMatchesSize(v.size, selectedSize)),
    );
    if (exact) return exact;
    const byColor = product.variants.find((v) => selectedColor && (v.color ?? "").toLowerCase() === selectedColor.toLowerCase());
    return byColor ?? product.variants[0];
  }, [product.variants, selectedColor, selectedSize]);

  const [hashHydrated, setHashHydrated] = useState(false);

  // Hydrate initial colorway/size from URL hash `#code=<SKU|ColorCode>` on mount
  useEffect(() => {
    if (typeof window === "undefined") return;
    const rawHash = window.location.hash;
    const match = /^#code=(.+)$/i.exec(rawHash);
    if (match?.[1]) {
      const requested = decodeURIComponent(match[1]).trim().toLowerCase();
      const bySku = product.variants.find((v) => v.sku.toLowerCase() === requested);
      if (bySku) {
        if (bySku.color) {
          setSelectedColor(bySku.color);
          setActiveImageIdx(findProductImageIndexForColor(product, bySku.color));
        }
        const skuSizes = splitVariantSizes(bySku.size);
        if (skuSizes.length === 1) {
          setSelectedSize(skuSizes[0]!);
        } else if (skuSizes.length > 1) {
          setSelectedSize((prev) =>
            prev && skuSizes.some((s) => s.toLowerCase() === prev.toLowerCase()) ? prev : skuSizes[0]!,
          );
        }
      } else {
        const byColorCode = product.colors.find(
          (c) => c.code.toLowerCase() === requested || c.name.toLowerCase() === requested,
        );
        if (byColorCode) {
          setSelectedColor(byColorCode.name);
          setActiveImageIdx(findProductImageIndexForColor(product, byColorCode.name));
          const firstForColor = product.variants.find(
            (v) => (v.color ?? "").toLowerCase() === byColorCode.name.toLowerCase(),
          );
          const colorSizes = splitVariantSizes(firstForColor?.size);
          if (colorSizes.length === 1) {
            setSelectedSize(colorSizes[0]!);
          } else if (colorSizes.length > 1) {
            setSelectedSize((prev) =>
              prev && colorSizes.some((s) => s.toLowerCase() === prev.toLowerCase()) ? prev : colorSizes[0]!,
            );
          }
        }
      }
    }
    setHashHydrated(true);
  }, [product]);

  // Sync URL hash `#code=<SKU>` cleanly like bastadgruppen.com/#code=...
  useEffect(() => {
    if (!hashHydrated || typeof window === "undefined") return;
    const code = activeVariant?.sku ?? product.sku;
    const nextHash = `#code=${encodeURIComponent(code)}`;
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, "", nextHash);
    }
  }, [hashHydrated, activeVariant?.sku, product.sku]);

  // Keyboard navigation inside fullscreen lightbox
  useEffect(() => {
    if (!lightboxOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setLightboxOpen(false);
      else if (e.key === "ArrowRight" && product.images.length > 1) {
        setActiveImageIdx((i) => (i + 1) % product.images.length);
      } else if (e.key === "ArrowLeft" && product.images.length > 1) {
        setActiveImageIdx((i) => (i - 1 + product.images.length) % product.images.length);
      }
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [lightboxOpen, product.images.length]);

  const variantBySizeForColor = useMemo(() => {
    const map = new Map<string, PublicCatalogueProduct["variants"][number]>();
    for (const v of product.variants) {
      if (!selectedColor || (v.color ?? "").toLowerCase() === selectedColor.toLowerCase()) {
        for (const token of splitVariantSizes(v.size)) {
          map.set(token, v);
        }
      }
    }
    return map;
  }, [product.variants, selectedColor]);

  const stockMeta = STOCK_PUBLIC_META[activeVariant?.stockStatus ?? product.stockStatus];

  const dynamicBriefHref = useMemo(() => {
    const fabric =
      product.technicalSpecs["Fabric weight"] ??
      product.technicalSpecs["Main fabric"] ??
      product.technicalSpecs["Fabric"] ??
      product.technicalSpecs["Composition"] ??
      "";
    const bits = [
      `Art nr ${activeVariant?.sku ?? product.sku}`,
      selectedColor ? `Color: ${selectedColor} (${activeColorObj?.code ?? "001"})` : null,
      selectedSize ? `Size: ${selectedSize}` : null,
      `Fit: ${selectedFit}`,
    ].filter(Boolean);
    const notes = `Catalogue style inquiry: ${product.name} (${bits.join(", ")}). Please share written quotation, MOQ, sampling plan and lead time.`;
    const params = new URLSearchParams({ category: briefCategoryCode, notes });
    if (fabric) params.set("fabric", fabric);
    return `/brief?${params.toString()}`;
  }, [product, activeVariant, selectedColor, activeColorObj, selectedSize, selectedFit, briefCategoryCode]);

  const classifications = product.attributes.classification ?? [];
  const certifications = product.attributes.certified_materials ?? [];
  const fitOptions: Array<"Men" | "Women" | "Unisex"> =
    product.attributes.user?.includes("Men") && !product.attributes.user?.includes("Unisex")
      ? ["Men", "Women"]
      : ["Unisex", "Men", "Women"];

  function toggleAccordion(id: AccordionId) {
    setOpenAccordions((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function selectColor(colorName: string) {
    setSelectedColor(colorName);
    setActiveImageIdx(findProductImageIndexForColor(product, colorName));
    const match = product.variants.find((v) => (v.color ?? "").toLowerCase() === colorName.toLowerCase());
    const matchSizes = splitVariantSizes(match?.size);
    if (matchSizes.length === 1) {
      setSelectedSize(matchSizes[0]!);
    } else if (matchSizes.length > 1) {
      setSelectedSize((prev) =>
        prev && matchSizes.some((s) => s.toLowerCase() === prev.toLowerCase()) ? prev : matchSizes[0]!,
      );
    }
  }

  const materialSpec =
    product.technicalSpecs["Composition"] ??
    product.technicalSpecs["Main fabric"] ??
    product.technicalSpecs["Fabric"] ??
    "Confirmed per buyer specification";
  const weightSpec =
    product.technicalSpecs["Fabric weight"] ??
    product.technicalSpecs["Weight"] ??
    product.technicalSpecs["Gauge"] ??
    "Standard programme weight";

  const carouselPerPage = 4;
  const maxCarouselPage = Math.max(0, Math.ceil(combineWith.length / carouselPerPage) - 1);
  const visibleCombine = combineWith.slice(
    carouselPage * carouselPerPage,
    carouselPage * carouselPerPage + carouselPerPage,
  );

  return (
    <div className="bg-pdp">
      <div className="container">
        {/* Breadcrumb */}
        <nav className="category-breadcrumb" aria-label="Breadcrumb">
          <Link href="/">Home</Link>
          <span aria-hidden="true">/</span>
          <Link href="/catalogue">Products</Link>
          {product.categoryPath.map((node) => (
            <span key={node.id} className="pub-crumb-seg">
              <span aria-hidden="true">/</span>
              <Link href={`/catalogue?category=${encodeURIComponent(node.id)}`}>{node.name}</Link>
            </span>
          ))}
        </nav>

        {/* Top Split: Left Vertical Thumbs + Animated Stage + Colorway Bar | Right Clean Spec Card */}
        <div className="bg-pdp-top">
          {/* Left Showcase Column */}
          <div className="bg-showcase">
            <div className="bg-stage-wrap">
              {/* Vertical Thumbnail Rail (Båstadgruppen layout) */}
              {product.images.length > 0 ? (
                <div className="bg-thumb-rail" role="list" aria-label="Product angles">
                  {product.images.map((img, idx) => (
                    <button
                      key={img.id}
                      type="button"
                      className={`bg-rail-thumb${idx === activeImageIdx ? " is-active" : ""}`}
                      aria-label={`View angle ${idx + 1}: ${img.imageAlt}`}
                      aria-pressed={idx === activeImageIdx}
                      onClick={() => setActiveImageIdx(idx)}
                    >
                      <img src={img.imageUrl} alt="" />
                    </button>
                  ))}
                </div>
              ) : null}

              {/* Animated Main Studio Stage */}
              <div className="bg-main-stage">
                <div className="bg-stage-top-badges">
                  {product.isNewArrival ? <span className="pub-tag pub-tag-new">New style</span> : null}
                  {classifications[0] ? <span className="pub-tag pub-tag-std">{classifications[0]}</span> : null}
                </div>

                {activeImage ? (
                  <img
                    key={`${activeImage.id}-${selectedColor}`}
                    src={activeImage.imageUrl}
                    alt={activeImage.imageAlt}
                    className="bg-stage-img"
                    onClick={() => setLightboxOpen(true)}
                  />
                ) : (
                  <div className="pub-card-placeholder">
                    <span>{product.sku}</span>
                  </div>
                )}

                {/* Active Color Subtle Indicator Chip on Stage */}
                {activeColorObj ? (
                  <span className="bg-stage-color-badge">
                    <span
                      className={`pub-swatch-mini${activeColorObj.light ? " is-light" : ""}`}
                      style={{ "--swatch": activeColorObj.hex } as React.CSSProperties}
                      aria-hidden="true"
                    />
                    <span>{activeColorObj.name} ({activeColorObj.code})</span>
                  </span>
                ) : null}

                {/* Fullscreen Lightbox Trigger [ ⛶ ] */}
                {activeImage ? (
                  <button
                    type="button"
                    className="bg-zoom-trigger"
                    aria-label="Open fullscreen product gallery"
                    title="Zoom / Fullscreen gallery"
                    onClick={() => setLightboxOpen(true)}
                  >
                    <ExpandIcon />
                  </button>
                ) : null}
              </div>
            </div>

            {/* Båstadgruppen-style Visual Colorway Switcher Bar with 3-Digit Codes & Animated Underline */}
            {product.colors.length > 0 ? (
              <div className="bg-colorway-bar" role="radiogroup" aria-label="Color variations">
                {product.colors.map((c) => {
                  const active = c.name === selectedColor;
                  return (
                    <button
                      key={c.name}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      className={`bg-colorway-item${active ? " is-active" : ""}`}
                      onClick={() => selectColor(c.name)}
                    >
                      <span className={`bg-colorway-preview${c.light ? " is-light" : ""}`} style={{ "--swatch": c.hex } as React.CSSProperties}>
                        <span className="bg-colorway-swatch-chip" />
                      </span>
                      <span className="bg-colorway-name">{c.name}</span>
                      <span className="bg-colorway-code num">{c.code}</span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>

          {/* Right Clean Editorial Spec Card (Båstadgruppen style) */}
          <aside className="bg-spec-card">
            <div className="bg-spec-card-head">
              <div>
                <h1 className="bg-pdp-title">{product.name}</h1>
                <p className="bg-pdp-color-sub">
                  {activeColorObj ? `${activeColorObj.name} (${activeColorObj.code})` : "Standard colorway"}
                </p>
              </div>
              {product.brandName ? (
                <Link href={`/catalogue?brand=${encodeURIComponent(product.brandId ?? "")}`} className="bg-brand-mark">
                  {product.brandName}
                </Link>
              ) : null}
            </div>

            <div className="bg-art-row num">
              <span>Art nr: <strong>{activeVariant?.sku ?? product.sku}</strong></span>
              <span className={`pub-stock-inline tone-${stockMeta.tone}`}>
                <span className="pub-stock-dot" aria-hidden="true" />
                {stockMeta.label}
                {activeVariant && activeVariant.stockQuantity > 0 ? ` · ${activeVariant.stockQuantity.toLocaleString()} units` : ""}
              </span>
            </div>

            {/* Fit / User Pill Switcher (Men / Women / Unisex) */}
            <div className="bg-fit-pills" role="radiogroup" aria-label="Garment fit">
              {fitOptions.map((fit) => (
                <button
                  key={fit}
                  type="button"
                  role="radio"
                  aria-checked={selectedFit === fit}
                  className={`bg-fit-pill${selectedFit === fit ? " is-active" : ""}`}
                  onClick={() => setSelectedFit(fit)}
                >
                  <FitIcon kind={fit} />
                  <span>{fit}</span>
                </button>
              ))}
            </div>

            {/* Clean Size Matrix */}
            {product.sizes.length > 0 ? (
              <div className="bg-size-section">
                <div className="pub-config-head">
                  <span className="pub-config-label">Select size</span>
                  <strong className="pub-config-val num">{selectedSize}</strong>
                </div>
                <div className="pub-size-grid" role="radiogroup" aria-label="Choose size">
                  {product.sizes.map((size) => {
                    const active = size === selectedSize;
                    const variant = variantBySizeForColor.get(size);
                    const inStock = variant && variant.stockStatus === "IN_STOCK";
                    const lowStock = variant && variant.stockStatus === "LOW_STOCK";
                    return (
                      <button
                        key={size}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={`pub-size-tile num${active ? " is-active" : ""}`}
                        onClick={() => setSelectedSize(size)}
                      >
                        <span>{size}</span>
                        <span
                          className={`pub-size-dot ${inStock ? "is-ok" : lowStock ? "is-warn" : "is-mto"}`}
                          aria-hidden="true"
                        />
                      </button>
                    );
                  })}
                </div>
                <div className="pub-size-legend">
                  <span><i className="pub-size-dot is-ok" /> Stocked</span>
                  <span><i className="pub-size-dot is-warn" /> Low stock</span>
                  <span><i className="pub-size-dot is-mto" /> Made to order</span>
                </div>
              </div>
            ) : null}

            <p className="bg-pdp-desc">{product.description}</p>

            {/* Primary B2B Action */}
            <div className="bg-pdp-actions">
              <Link href={dynamicBriefHref} className="btn btn-primary">
                Request quotation / sample <ArrowIcon />
              </Link>
              <Link href="/catalogue" className="btn">
                Back to products
              </Link>
            </div>
            <p className="hint" style={{ margin: 0 }}>
              Prices, MOQs &amp; custom private-label trims are confirmed in writing by your named Rexyl coordinator.
            </p>
          </aside>
        </div>

        {/* Båstadgruppen-style Expandable Specification Accordions */}
        <section className="bg-accordions" aria-label="Product specifications and documentation">
          {/* 1. Information */}
          <div className={`bg-acc-item${openAccordions.info ? " is-open" : ""}`}>
            <button type="button" className="bg-acc-trigger" aria-expanded={openAccordions.info} onClick={() => toggleAccordion("info")}>
              <span>Information</span>
              <span className="bg-acc-sign" aria-hidden="true">{openAccordions.info ? "−" : "+"}</span>
            </button>
            {openAccordions.info ? (
              <div className="bg-acc-panel">
                <dl className="bg-info-grid">
                  <div>
                    <dt>Material</dt>
                    <dd>{materialSpec}</dd>
                  </div>
                  <div>
                    <dt>Weight</dt>
                    <dd>{weightSpec}</dd>
                  </div>
                  <div>
                    <dt>Sizes</dt>
                    <dd className="num">{product.sizes.join(", ")}</dd>
                  </div>
                  <div>
                    <dt>Care instructions</dt>
                    <dd><CareIconsRow /></dd>
                  </div>
                </dl>

                {certifications.length > 0 || classifications.length > 0 ? (
                  <div className="bg-cert-row">
                    {classifications.map((c) => (
                      <span key={c} className="pub-attr-chip is-std">{c}</span>
                    ))}
                    {certifications.map((c) => (
                      <span key={c} className="pub-attr-chip is-cert">{c}</span>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* 2. Attributes */}
          <div className={`bg-acc-item${openAccordions.attrs ? " is-open" : ""}`}>
            <button type="button" className="bg-acc-trigger" aria-expanded={openAccordions.attrs} onClick={() => toggleAccordion("attrs")}>
              <span>Attributes &amp; technical details</span>
              <span className="bg-acc-sign" aria-hidden="true">{openAccordions.attrs ? "−" : "+"}</span>
            </button>
            {openAccordions.attrs ? (
              <div className="bg-acc-panel">
                <dl className="bg-info-grid">
                  <div>
                    <dt>Category path</dt>
                    <dd>{product.categoryPath.map((n) => n.name).join(" → ")}</dd>
                  </div>
                  {Object.entries(product.technicalSpecs).map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                  <div>
                    <dt>Available colors</dt>
                    <dd>{product.colors.map((c) => `${c.name} (${c.code})`).join(", ")}</dd>
                  </div>
                </dl>
              </div>
            ) : null}
          </div>

          {/* 3. Size Table */}
          <div className={`bg-acc-item${openAccordions.sizeTable ? " is-open" : ""}`}>
            <button type="button" className="bg-acc-trigger" aria-expanded={openAccordions.sizeTable} onClick={() => toggleAccordion("sizeTable")}>
              <span>Size table</span>
              <span className="bg-acc-sign" aria-hidden="true">{openAccordions.sizeTable ? "−" : "+"}</span>
            </button>
            {openAccordions.sizeTable ? (
              <div className="bg-acc-panel">
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th scope="col">Size</th>
                        <th scope="col">Chest (cm)</th>
                        <th scope="col">Waist (cm)</th>
                        <th scope="col">Center back length (cm)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {SIZE_GUIDE_ROWS.map((row) => (
                        <tr key={row.size} className={row.size === selectedSize ? "pub-sku-row-active" : undefined}>
                          <td><strong>{row.size}</strong></td>
                          <td className="num">{row.chest}</td>
                          <td className="num">{row.waist}</td>
                          <td className="num">{row.length}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="hint" style={{ margin: "8px 0 0" }}>
                  Standard European B2B grading block. Custom buyer measurement charts &amp; fit samples confirmed before bulk production.
                </p>
              </div>
            ) : null}
          </div>

          {/* 4. SKU & Stock Matrix */}
          <div className={`bg-acc-item${openAccordions.skuMatrix ? " is-open" : ""}`}>
            <button type="button" className="bg-acc-trigger" aria-expanded={openAccordions.skuMatrix} onClick={() => toggleAccordion("skuMatrix")}>
              <span>SKU &amp; stock variations ({product.variants.length})</span>
              <span className="bg-acc-sign" aria-hidden="true">{openAccordions.skuMatrix ? "−" : "+"}</span>
            </button>
            {openAccordions.skuMatrix ? (
              <div className="bg-acc-panel">
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th scope="col">Article SKU</th>
                        <th scope="col">Color</th>
                        <th scope="col">Size</th>
                        <th scope="col">Availability</th>
                      </tr>
                    </thead>
                    <tbody>
                      {product.variants.map((variant) => {
                        const meta = STOCK_PUBLIC_META[variant.stockStatus];
                        const isSelected = activeVariant?.id === variant.id;
                        return (
                          <tr key={variant.id} className={isSelected ? "pub-sku-row-active" : undefined}>
                            <td className="num"><code>{variant.sku}</code></td>
                            <td className="small">{variant.color ?? "—"}</td>
                            <td className="small num">{variant.size ?? "—"}</td>
                            <td className="small">
                              <span className={`pub-stock-inline tone-${meta.tone}`}>
                                <span className="pub-stock-dot" aria-hidden="true" />
                                {meta.label}
                                {variant.stockQuantity > 0 ? ` (${variant.stockQuantity})` : ""}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
          </div>

          {/* 5. Description */}
          <div className={`bg-acc-item${openAccordions.description ? " is-open" : ""}`}>
            <button type="button" className="bg-acc-trigger" aria-expanded={openAccordions.description} onClick={() => toggleAccordion("description")}>
              <span>Description &amp; sourcing route</span>
              <span className="bg-acc-sign" aria-hidden="true">{openAccordions.description ? "−" : "+"}</span>
            </button>
            {openAccordions.description ? (
              <div className="bg-acc-panel">
                <p style={{ margin: "0 0 8px", maxWidth: "70ch" }}>{product.description}</p>
                <p className="small muted" style={{ margin: 0, maxWidth: "70ch" }}>
                  Sourced through Rexyl Textile Ltd., Dhaka. Lab-dips, embroidery/print placement, private-label packaging and full compliance documentation are confirmed in writing prior to sampling.
                </p>
              </div>
            ) : null}
          </div>
        </section>

        {/* Combine with these (Interactive Carousel) */}
        {combineWith.length > 0 ? (
          <section className="bg-carousel-section" aria-labelledby="combine-heading">
            <div className="between" style={{ marginBottom: 16, gap: 12, flexWrap: "wrap" }}>
              <h2 id="combine-heading" style={{ fontSize: "1.35rem", margin: 0 }}>Combine with these</h2>
              {maxCarouselPage > 0 ? (
                <div className="bg-carousel-controls">
                  <button
                    type="button"
                    className="bg-carousel-arrow"
                    aria-label="Previous styles"
                    disabled={carouselPage === 0}
                    onClick={() => setCarouselPage((p) => Math.max(0, p - 1))}
                  >
                    <ChevronLeftIcon />
                  </button>
                  <button
                    type="button"
                    className="bg-carousel-arrow"
                    aria-label="Next styles"
                    disabled={carouselPage >= maxCarouselPage}
                    onClick={() => setCarouselPage((p) => Math.min(maxCarouselPage, p + 1))}
                  >
                    <ChevronRightIcon />
                  </button>
                </div>
              ) : null}
            </div>
            <div className="pub-product-grid pub-product-grid-4">
              {visibleCombine.map((item) => (
                <PublicProductCard key={item.id} product={item} compact />
              ))}
            </div>
            {maxCarouselPage > 0 ? (
              <div className="bg-carousel-dots" role="tablist" aria-label="Carousel pages">
                {Array.from({ length: maxCarouselPage + 1 }).map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    role="tab"
                    aria-selected={carouselPage === idx}
                    aria-label={`Page ${idx + 1}`}
                    className={`bg-carousel-dot${carouselPage === idx ? " is-active" : ""}`}
                    onClick={() => setCarouselPage(idx)}
                  />
                ))}
              </div>
            ) : null}
          </section>
        ) : null}

        {/* Similar Products */}
        {similarProducts.length > 0 ? (
          <section className="bg-carousel-section" aria-labelledby="similar-heading">
            <div className="between" style={{ marginBottom: 16, flexWrap: "wrap", gap: 10 }}>
              <h2 id="similar-heading" style={{ fontSize: "1.35rem", margin: 0 }}>
                Similar products in {product.rootCategoryName}
              </h2>
              <Link href={`/catalogue?category=${encodeURIComponent(product.rootCategoryId)}`} className="btn btn-sm">
                View all {product.rootCategoryName}
              </Link>
            </div>
            <div className="pub-product-grid pub-product-grid-4">
              {similarProducts.map((item) => (
                <PublicProductCard key={item.id} product={item} compact />
              ))}
            </div>
          </section>
        ) : null}
      </div>

      {/* Fullscreen Interactive Dark Lightbox (Båstadgruppen-style) */}
      {lightboxOpen && activeImage ? (
        <div className="bg-lightbox" role="dialog" aria-modal="true" aria-label="Fullscreen product gallery">
          <button
            type="button"
            className="bg-lightbox-close"
            aria-label="Close fullscreen gallery"
            onClick={() => setLightboxOpen(false)}
          >
            <CloseIcon />
          </button>

          {product.images.length > 1 ? (
            <button
              type="button"
              className="bg-lightbox-nav is-prev"
              aria-label="Previous image"
              onClick={() => setActiveImageIdx((i) => (i - 1 + product.images.length) % product.images.length)}
            >
              <ChevronLeftIcon />
            </button>
          ) : null}

          <div className="bg-lightbox-stage">
            <img
              key={`lb-${activeImage.id}`}
              src={activeImage.imageUrl}
              alt={activeImage.imageAlt}
              className="bg-lightbox-img"
            />
          </div>

          {product.images.length > 1 ? (
            <button
              type="button"
              className="bg-lightbox-nav is-next"
              aria-label="Next image"
              onClick={() => setActiveImageIdx((i) => (i + 1) % product.images.length)}
            >
              <ChevronRightIcon />
            </button>
          ) : null}

          {product.images.length > 1 ? (
            <div className="bg-lightbox-thumbs">
              {product.images.map((img, idx) => (
                <button
                  key={img.id}
                  type="button"
                  className={`bg-lightbox-thumb${idx === activeImageIdx ? " is-active" : ""}`}
                  aria-label={`View image ${idx + 1}`}
                  onClick={() => setActiveImageIdx(idx)}
                >
                  <img src={img.imageUrl} alt="" />
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
