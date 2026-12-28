"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowIcon } from "@/components/home/home-icons";
import type { PublicCatalogueProduct } from "@/lib/catalogue-public-types";
import { PublicProductCard } from "@/components/public-catalogue/product-card";

export type HomeDivisionItem = {
  id: string;
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  imageAlt: string;
  productCount: number;
  subcategories: string[];
  href: string;
};

export function ProductBrowser({
  divisions,
  featuredProducts,
}: {
  divisions: HomeDivisionItem[];
  featuredProducts: PublicCatalogueProduct[];
}) {
  const [query, setQuery] = useState("");
  const terms = query
    .trim()
    .toLowerCase()
    .replace(/[-/]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  const matchingDivisions = divisions.filter((div) => {
    if (terms.length === 0) return true;
    const hay = `${div.name} ${div.description} ${div.subcategories.join(" ")}`.toLowerCase();
    return terms.every((t) => hay.includes(t));
  });

  return (
    <div className="home-cat-unified">
      {/* Compact Instant Division Search */}
      <div className="home-product-search" role="search" aria-label="Search product divisions">
        <div className="home-product-search-field">
          <label htmlFor="home-product-search">Filter {divisions.length} core divisions</label>
          <div className="home-product-search-control">
            <svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none">
              <circle cx="10.8" cy="10.8" r="6.8" stroke="currentColor" strokeWidth="1.8" />
              <path d="m16 16 4.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            <input
              id="home-product-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search knit, woven, workwear, towels, jackets, trousers, polo or tees…"
              autoComplete="off"
              aria-controls="home-category-results"
            />
            {query ? (
              <button
                type="button"
                className="home-product-search-clear"
                aria-label="Clear product division search"
                onClick={() => setQuery("")}
              >
                <svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16" fill="none">
                  <path d="m5 5 10 10M15 5 5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </button>
            ) : null}
          </div>
        </div>
        <p className="home-product-search-status" aria-live="polite">
          {query.trim()
            ? `${matchingDivisions.length} of ${divisions.length} divisions match`
            : `${divisions.length} parent divisions · synced live with the product catalogue`}
        </p>
      </div>

      {/* Balanced 3×2 Six-Parent Visual Division Grid */}
      {matchingDivisions.length > 0 ? (
        <div className="home-div-grid-6" id="home-category-results">
          {matchingDivisions.map((div, index) => (
            <Link
              key={div.id}
              href={div.href}
              className="home-div-card"
              aria-label={`Browse ${div.name} in catalogue`}
            >
              <div className="home-div-media">
                <img src={div.imageUrl} alt={div.imageAlt} loading="lazy" />
                <span className="home-div-index num">{String(index + 1).padStart(2, "0")}</span>
                <span className="home-div-count num">
                  {div.productCount} {div.productCount === 1 ? "style" : "styles"}
                </span>
              </div>
              <div className="home-div-body">
                <h3>{div.name}</h3>
                <p className="home-div-desc">{div.description}</p>
                {div.subcategories.length > 0 ? (
                  <div className="home-div-subs">
                    {div.subcategories.slice(0, 3).map((sub) => (
                      <span key={sub} className="home-div-sub-chip">{sub}</span>
                    ))}
                  </div>
                ) : null}
                <span className="home-div-cta">
                  Browse division <ArrowIcon />
                </span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <p className="home-category-empty" id="home-category-results">
          No divisions match that search. Open the <Link href="/catalogue">full product catalogue</Link> or{" "}
          <Link href="/brief">start an open sourcing brief</Link>.
        </p>
      )}

      {/* Live Featured Styles Strip (Interactive Color Swatches & Direct PDP Links) */}
      {featuredProducts.length > 0 ? (
        <div className="home-featured-styles">
          <div className="between" style={{ marginBottom: 16, flexWrap: "wrap", gap: 10 }}>
            <div>
              <h3 style={{ fontSize: "1.32rem", margin: "0 0 3px" }}>Featured styles ready to inspect</h3>
              <p className="small muted" style={{ margin: 0 }}>
                Switch color swatches on any style to preview SKUs, or open full specifications and size runs.
              </p>
            </div>
            <Link href="/catalogue" className="btn btn-primary btn-sm">
              View all styles <ArrowIcon />
            </Link>
          </div>
          <div className="pub-product-grid pub-product-grid-4">
            {featuredProducts.slice(0, 4).map((product) => (
              <PublicProductCard key={product.id} product={product} compact />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
