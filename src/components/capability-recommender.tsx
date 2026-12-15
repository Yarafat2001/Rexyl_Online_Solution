"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { site } from "@/content/site";
import { trackEvent } from "@/components/analytics-ping";

type CategoryCard = (typeof site.capabilities.cards)[number];

const SUGGESTIONS = [
  "Cotton piqué polos",
  "Poplin shirts",
  "Stonewash denim jeans",
  "Lambswool sweaters",
  "Workwear uniforms",
];

function findCategory(query: string): CategoryCard | undefined {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return undefined;
  return site.capabilities.cards.find((card) =>
    [card.name, ...card.keywords].some((keyword) => normalized.includes(keyword.toLowerCase())),
  );
}

export function CapabilityRecommender() {
  const router = useRouter();
  const [query, setQuery] = useState("");

  return (
    <form
      className="capability-search"
      role="search"
      aria-label="Find a sourcing category"
      onSubmit={(event) => {
        event.preventDefault();
        const value = query.trim();
        const category = findCategory(value);
        const params = new URLSearchParams();
        if (category) {
          params.set("category", category.code);
          trackEvent("product_category_view", { category: category.code, source: "homepage_search" });
        }
        if (value) params.set("notes", value);
        router.push(`/brief${params.size ? `?${params.toString()}` : ""}`);
      }}
    >
      <label className="sr-only" htmlFor="cap-search">Describe a garment or sourcing programme</label>
      <input
        id="cap-search"
        className="input"
        list="category-suggestions"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Try cotton polos, denim jeans or workwear"
        autoComplete="off"
      />
      <datalist id="category-suggestions">
        {SUGGESTIONS.map((suggestion) => <option key={suggestion} value={suggestion} />)}
      </datalist>
      <button className="btn btn-primary" type="submit">Start a brief</button>
      <p className="capability-search-note">Simple category suggestions. Your words are carried into the brief for a coordinator to review.</p>
    </form>
  );
}
