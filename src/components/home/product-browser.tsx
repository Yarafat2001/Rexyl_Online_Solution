"use client";

import { useState } from "react";
import Link from "next/link";
import { homeCategories, matchesHomeCategory } from "@/components/home/home-data";
import { ArrowIcon } from "@/components/home/home-icons";

const experimentEnabled = process.env.NEXT_PUBLIC_EXPERIMENT === "1";

export function ProductBrowser() {
  const [categorySearch, setCategorySearch] = useState("");
  const matchingCategories = homeCategories
    .map((category, index) => ({ category, index }))
    .filter(({ category }) => matchesHomeCategory(category, categorySearch));

  return (
    <>
      {experimentEnabled ? (
        <div className="home-product-search" role="search" aria-label="Search product categories">
          <div className="home-product-search-field">
            <label htmlFor="home-product-search">Find a product category</label>
            <div className="home-product-search-control">
              <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none">
                <circle cx="10.8" cy="10.8" r="6.8" stroke="currentColor" strokeWidth="1.8" />
                <path d="m16 16 4.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
              <input
                id="home-product-search"
                type="search"
                value={categorySearch}
                onChange={(event) => setCategorySearch(event.target.value)}
                placeholder="Try denim, polo, workwear or organic fibre"
                autoComplete="off"
                aria-controls="home-category-results"
              />
              {categorySearch ? (
                <button
                  type="button"
                  className="home-product-search-clear"
                  aria-label="Clear product category search"
                  onClick={() => setCategorySearch("")}
                >
                  <svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16" fill="none">
                    <path d="m5 5 10 10M15 5 5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  </svg>
                </button>
              ) : null}
            </div>
          </div>
          <p className="home-product-search-status" aria-live="polite">
            {categorySearch.trim()
              ? `${matchingCategories.length} of ${homeCategories.length} categories match`
              : `Search ${homeCategories.length} categories by product, fabric or sourcing requirement`}
          </p>
        </div>
      ) : null}

      {matchingCategories.length > 0 ? (
        <div className="pd home-category-grid" id="home-category-results">
          {matchingCategories.map(({ category, index }) => (
            <Link
              key={category.id}
              href={category.href}
              className="pc"
              aria-label={`Explore ${category.name} sourcing`}
            >
              <img src={category.image} alt={category.imageAlt} loading="lazy" />
              <div className="in2">
                <span className="pd-badge">{String(index + 1).padStart(2, "0")} · {category.name}</span>
                <h3>{category.name}</h3>
                <p>{category.examples}</p>
                <span className="home-card-action">Explore category <ArrowIcon /></span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <p className="home-category-empty" id="home-category-results">
          No categories match that search. Try another product term or <Link href="/brief">describe your requirement</Link>.
        </p>
      )}
    </>
  );
}
