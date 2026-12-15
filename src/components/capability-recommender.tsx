"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { site } from "@/content/site";
import { FABRIC_SOURCING, FABRIC_LABELS } from "@/domain/brief";
import { trackEvent } from "@/components/analytics-ping";

type CategoryCard = (typeof site.capabilities.cards)[number];

const QUICK_SEARCHES = [
  "Cotton piqué polos",
  "Poplin shirts & chinos",
  "Stonewash denim jeans",
  "12gg lambswool sweaters",
  "Workwear uniforms",
] as const;

const OTHER_KEYWORDS = ["workwear", "uniform", "uniforms", "medical", "scrub", "apron", "capsule", "mixed", "protective", "hi-vis"];

type Recommendation =
  | {
      code: CategoryCard["code"];
      name: string;
      reason: string;
      notes: string;
      matchedKeywords: string[];
    }
  | {
      code: "OTHER";
      name: "Other / Mixed programme";
      reason: string;
      notes: string;
      matchedKeywords: string[];
    };

function matchCapability(query: string): Recommendation | null {
  const normalized = query.trim().toLowerCase();
  if (normalized.length < 2) return null;

  const tokens = normalized.split(/[^a-z0-9-]+/).filter((t) => t.length >= 2);
  let best: { card: CategoryCard; score: number; matched: string[] } | null = null;

  for (const card of site.capabilities.cards) {
    const matched: string[] = [];
    let score = 0;
    for (const kw of card.keywords) {
      if (normalized.includes(kw)) {
        score += kw.includes(" ") ? 3 : 2;
        matched.push(kw);
      } else if (tokens.some((t) => kw.startsWith(t) && t.length >= 4)) {
        score += 1;
        matched.push(kw);
      }
    }
    if (score > 0 && (!best || score > best.score)) {
      best = { card, score, matched: Array.from(new Set(matched)).slice(0, 4) };
    }
  }

  const otherMatched = OTHER_KEYWORDS.filter((kw) => normalized.includes(kw));
  if (best && (otherMatched.length === 0 || best.score >= otherMatched.length * 2)) {
    return {
      code: best.card.code,
      name: best.card.name,
      reason: `Matched ${best.matched.join(", ")} against our ${best.card.name} sourcing desk.`,
      notes: best.card.assessmentNotes,
      matchedKeywords: best.matched,
    };
  }

  return {
    code: "OTHER",
    name: "Other / Mixed programme",
    reason: otherMatched.length
      ? `Matched ${otherMatched.join(", ")}. Specialised or multi-category capsules are assessed under Other / not sure.`
      : "No single core category keyword matched cleanly — we route custom programmes through Other / not sure for coordinator review.",
    notes: "Describe garment type, fabric expectations and target market in the brief; a coordinator confirms partner fit in writing.",
    matchedKeywords: otherMatched,
  };
}

export function CapabilityRecommender() {
  const [query, setQuery] = useState("");
  const [fabric, setFabric] = useState<string>("");
  const [lastTracked, setLastTracked] = useState<string>("");

  const recommendation = useMemo(() => matchCapability(query), [query]);

  function selectQuery(next: string) {
    setQuery(next);
    const rec = matchCapability(next);
    if (rec && rec.code !== lastTracked) {
      setLastTracked(rec.code);
      trackEvent("product_category_view", { category: rec.code, source: "capability_search" });
    }
  }

  const briefHref = useMemo(() => {
    const params = new URLSearchParams();
    if (recommendation) params.set("category", recommendation.code);
    if (query.trim().length >= 3) params.set("notes", query.trim());
    if (fabric) params.set("fabric", fabric);
    const qs = params.toString();
    return qs ? `/brief?${qs}` : "/brief";
  }, [recommendation, query, fabric]);

  return (
    <div>
      <div className="card card-accent" style={{ marginBottom: 26 }}>
        <div className="grid" style={{ gridTemplateColumns: "minmax(0, 1.5fr) minmax(0, 0.8fr)", gap: 16, alignItems: "end" }}>
          <div className="field" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="cap-search">Search by garment, fabric or programme</label>
            <input
              id="cap-search"
              className="input"
              value={query}
              onChange={(e) => selectQuery(e.target.value)}
              placeholder="e.g. heavy cotton hoodies, indigo denim jeans, workwear trousers..."
              autoComplete="off"
            />
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="cap-fabric">Fabric route (optional)</label>
            <select id="cap-fabric" className="select" value={fabric} onChange={(e) => setFabric(e.target.value)}>
              <option value="">Not decided yet</option>
              {FABRIC_SOURCING.map((code) => (
                <option key={code} value={code}>{FABRIC_LABELS[code]}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="row" style={{ marginTop: 12, gap: 8 }}>
          <span className="small muted" style={{ fontWeight: 600 }}>Try:</span>
          {QUICK_SEARCHES.map((item) => (
            <button
              key={item}
              type="button"
              className="prompt-chip"
              onClick={() => selectQuery(item)}
            >
              {item}
            </button>
          ))}
          {query ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setQuery("")}>
              Clear
            </button>
          ) : null}
        </div>

        {recommendation ? (
          <div
            className="callout"
            style={{ marginTop: 16, borderTopColor: "var(--red)", background: "var(--surface)" }}
            role="region"
            aria-live="polite"
            aria-label="Category recommendation"
          >
            <div className="between" style={{ alignItems: "flex-start", gap: 16 }}>
              <div>
                <p className="eyebrow" style={{ marginBottom: 4 }}>Recommended route · {recommendation.name}</p>
                <p style={{ fontWeight: 700, marginBottom: 4 }}>{recommendation.reason}</p>
                <p className="small muted" style={{ marginBottom: 0 }}>
                  {recommendation.notes}
                  {fabric ? ` Fabric route: ${FABRIC_LABELS[fabric as keyof typeof FABRIC_LABELS]}.` : ""}
                </p>
              </div>
              <Link
                href={briefHref}
                className="btn btn-primary btn-sm"
                onClick={() => trackEvent("product_category_view", { category: recommendation.code, source: "recommendation_cta" })}
              >
                Start brief with this match →
              </Link>
            </div>
          </div>
        ) : null}
      </div>

      <div className="cap-grid">
        {site.capabilities.cards.map((card) => {
          const isMatch = recommendation?.code === card.code;
          return (
            <Link
              key={card.code}
              href={`/brief?category=${card.code}${fabric ? `&fabric=${encodeURIComponent(fabric)}` : ""}`}
              className="cap-card"
              style={isMatch ? { borderTopColor: "var(--red)", boxShadow: "var(--shadow)" } : undefined}
              onClick={() => trackEvent("product_category_view", { category: card.code, source: "capability_card" })}
            >
              <img src={card.image} alt={card.imageAlt} loading="lazy" />
              <div className="cap-card-body">
                <div className="between" style={{ gap: 6 }}>
                  <h3 style={{ marginBottom: 0 }}>{card.name}</h3>
                  {isMatch ? <span className="badge badge-brand">Best fit</span> : null}
                </div>
                <p className="small muted" style={{ marginBottom: 4 }}>{card.examples}</p>
                <p className="small" style={{ marginBottom: 0 }}>{card.assessmentNotes}</p>
                <span className="cap-card-link">Open {card.name.toLowerCase()} brief →</span>
              </div>
            </Link>
          );
        })}
      </div>

      <p className="small muted" style={{ marginTop: 18 }}>
        {site.capabilities.note}{" "}
        <Link href="/brief?category=OTHER">Start an Other / mixed brief</Link> or review full notes on{" "}
        <Link href="/capabilities">Capabilities</Link>.
      </p>
    </div>
  );
}
