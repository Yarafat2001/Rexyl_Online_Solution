"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { PublicCatalogueProduct } from "@/lib/catalogue-public-types";
import { findProductImageIndexForColor, STOCK_PUBLIC_META } from "@/lib/catalogue-public-types";

export function PublicProductCard({
  product,
  compact = false,
}: {
  product: PublicCatalogueProduct;
  compact?: boolean;
}) {
  const [selectedColor, setSelectedColor] = useState<string>(product.colors[0]?.name ?? "");

  const activeVariant = useMemo(() => {
    if (!selectedColor) return product.variants[0] ?? null;
    return (
      product.variants.find((v) => v.color?.toLowerCase() === selectedColor.toLowerCase()) ??
      product.variants[0] ??
      null
    );
  }, [product.variants, selectedColor]);

  const primaryImage = useMemo(() => {
    if (product.images.length === 0) return null;
    const idx = findProductImageIndexForColor(product, selectedColor);
    return product.images[idx] ?? product.images.find((img) => img.isPrimary) ?? product.images[0] ?? null;
  }, [product, selectedColor]);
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
    <article className={`pub-card${compact ? " is-compact" : ""}`}>
      <Link href={detailHref} prefetch={true} className="pub-card-media" aria-label={`Inspect ${product.name}`}>
        {primaryImage ? (
          <img src={primaryImage.imageUrl} alt={primaryImage.imageAlt} loading="lazy" decoding="async" />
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
                    onClick={() => setSelectedColor(color.name)}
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
