"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { PublicCatalogueProduct } from "@/lib/catalogue-public-types";
import { STOCK_PUBLIC_META } from "@/lib/catalogue-public-types";

export function PublicProductCard({
  product,
  compact = false,
}: {
  product: PublicCatalogueProduct;
  compact?: boolean;
}) {
  const [selectedColor, setSelectedColor] = useState<string>(product.colors[0]?.name ?? "");
  const [hovered, setHovered] = useState(false);
  const [manualLock, setManualLock] = useState(false);

  // Dynamic color-variant motion: cycle through colorways smoothly unless hovered or manually selected
  useEffect(() => {
    if (product.colors.length <= 1 || hovered || manualLock) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    // Calm editorial pacing (~5.5s–7.5s) staggered per product so cards glide gently
    const hash = Array.from(product.id).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const delayMs = 5500 + (hash % 5) * 500;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      setSelectedColor((prev) => {
        const idx = product.colors.findIndex((c) => c.name === prev);
        const nextIdx = idx === -1 ? 0 : (idx + 1) % product.colors.length;
        return product.colors[nextIdx]?.name ?? prev;
      });
    }, delayMs);
    return () => window.clearInterval(timer);
  }, [product.id, product.colors, hovered, manualLock]);

  const activeVariant = useMemo(() => {
    if (!selectedColor) return product.variants[0] ?? null;
    return (
      product.variants.find((v) => v.color?.toLowerCase() === selectedColor.toLowerCase()) ??
      product.variants[0] ??
      null
    );
  }, [product.variants, selectedColor]);

  const primaryImage = useMemo(() => {
    if (selectedColor) {
      const lower = selectedColor.toLowerCase();
      const matched = product.images.find(
        (img) =>
          img.imageAlt.toLowerCase().endsWith(`- ${lower}`) ||
          img.imageAlt.toLowerCase() === lower,
      );
      if (matched) return matched;
      const idx = product.colors.findIndex((c) => c.name.toLowerCase() === lower);
      if (idx >= 0 && product.images[idx]) return product.images[idx];
    }
    return product.images.find((img) => img.isPrimary) ?? product.images[0] ?? null;
  }, [product.images, product.colors, selectedColor]);
  const stockMeta = STOCK_PUBLIC_META[activeVariant?.stockStatus ?? product.stockStatus];
  const standard = product.attributes.classification?.[0] ?? null;

  const sizeRangeLabel = useMemo(() => {
    if (product.sizes.length === 0) return null;
    if (product.sizes.length === 1) return product.sizes[0];
    if (product.sizes.length <= 3) return product.sizes.join(" · ");
    return `${product.sizes[0]}–${product.sizes[product.sizes.length - 1]}`;
  }, [product.sizes]);

  const activeColorObj = product.colors.find((c) => c.name === selectedColor) ?? product.colors[0] ?? null;
  const targetCode = activeVariant?.sku ?? activeColorObj?.code;
  const detailHref = targetCode
    ? `/catalogue/${product.slug}#code=${encodeURIComponent(targetCode)}`
    : `/catalogue/${product.slug}`;

  return (
    <article
      className={`pub-card${compact ? " is-compact" : ""}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setHovered(true)}
      onBlurCapture={(e) => {
        if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) {
          setHovered(false);
        }
      }}
    >
      <Link href={detailHref} prefetch={true} className="pub-card-media" aria-label={`Inspect ${product.name}`}>
        {primaryImage ? (
          <img
            key={primaryImage.imageUrl}
            className="pub-card-img-enter"
            src={primaryImage.imageUrl}
            alt={primaryImage.imageAlt}
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className="pub-card-placeholder" aria-hidden="true">
            <span>{product.sku}</span>
          </div>
        )}
        {product.isNewArrival || standard ? (
          <div className="pub-card-tags">
            {product.isNewArrival ? <span className="pub-tag pub-tag-new">New</span> : null}
            {standard ? <span className="pub-tag pub-tag-std">{standard}</span> : null}
          </div>
        ) : null}
      </Link>

      <div className="pub-card-body">
        <div className="pub-card-topline">
          <span className="pub-card-brand">{product.brandName ?? "Rexyl"}</span>
          <span className="pub-card-sku-code num">{activeVariant?.sku ?? product.sku}</span>
        </div>

        <h3 className="pub-card-title">
          <Link href={detailHref} prefetch={true}>{product.name}</Link>
        </h3>

        {/* Clean Scandinavian Color Swatch Strip */}
        {product.colors.length > 0 ? (
          <div className="pub-card-swatches" role="group" aria-label={`Color variations for ${product.name}`}>
            <div className="pub-swatch-dots">
              {product.colors.map((color) => {
                const active = color.name === selectedColor;
                return (
                  <button
                    key={color.name}
                    type="button"
                    className={`pub-swatch${active ? " is-active" : ""}${color.light ? " is-light" : ""}`}
                    style={{ "--swatch": color.hex } as React.CSSProperties}
                    aria-label={`Select color ${color.name}`}
                    aria-pressed={active}
                    title={color.name}
                    onClick={() => {
                      setManualLock(true);
                      setSelectedColor(color.name);
                    }}
                  />
                );
              })}
            </div>
            {activeColorObj ? (
              <span className="pub-swatch-label">{activeColorObj.name}</span>
            ) : null}
          </div>
        ) : null}

        {/* Minimal Footer Strip: Size Range + Availability */}
        <div className="pub-card-foot">
          <span className="pub-card-sizes num">
            {sizeRangeLabel ? `Sizes ${sizeRangeLabel}` : "Custom sizing"}
          </span>
          <span className={`pub-stock-inline tone-${stockMeta.tone}`}>
            <span className="pub-stock-dot" aria-hidden="true" />
            {stockMeta.label}
          </span>
        </div>
      </div>
    </article>
  );
}
