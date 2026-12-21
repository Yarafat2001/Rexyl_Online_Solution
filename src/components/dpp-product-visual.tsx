"use client";

import { useState } from "react";

type Area = {
  title: string;
  description: string;
};

type FieldStatus = "structured" | "supplied" | "restricted";

type Analysis = {
  fields: readonly { label: string; value: string }[];
  status: string;
  statusType: FieldStatus;
  spot: { x: number; y: number };
};

const ANALYSIS: readonly Analysis[] = [
  {
    fields: [
      { label: "Fibre composition", value: "100% cotton" },
      { label: "Fabric weight", value: "180 GSM jersey" },
    ],
    status: "Structured field",
    statusType: "structured",
    spot: { x: 34, y: 48 },
  },
  {
    fields: [
      { label: "Facility reference", value: "Tier 2 knit mill linked" },
      { label: "Production events", value: "Dyed · sewn · QC passed" },
    ],
    status: "Structured field",
    statusType: "structured",
    spot: { x: 72, y: 40 },
  },
  {
    fields: [
      { label: "Tier 1–3 parties", value: "Origin, making and assembly linked" },
      { label: "Supplier detail", value: "Restricted to authorised staff" },
    ],
    status: "Access controlled",
    statusType: "restricted",
    spot: { x: 18, y: 38 },
  },
  {
    fields: [
      { label: "Certificate", value: "Type · issuer · scope · validity" },
      { label: "Verification", value: "Explicit, including pending" },
    ],
    status: "Supplied when provided",
    statusType: "supplied",
    spot: { x: 63, y: 58 },
  },
  {
    fields: [
      { label: "Repair guidance", value: "Recorded when supplied" },
      { label: "End-of-life guidance", value: "Recorded when supplied" },
    ],
    status: "Supplied when provided",
    statusType: "supplied",
    spot: { x: 49, y: 78 },
  },
  {
    fields: [
      { label: "Care instructions", value: "30°C mild wash" },
      { label: "Bleaching", value: "Do not bleach" },
    ],
    status: "Supplied when provided",
    statusType: "supplied",
    spot: { x: 50, y: 21 },
  },
];

export function DppProductVisual({
  areas,
  productName,
  productMeta,
  productImage,
  productImageAlt,
}: {
  areas: readonly Area[];
  productName: string;
  productMeta: string;
  productImage: string;
  productImageAlt: string;
}) {
  const [active, setActive] = useState(0);

  const total = areas.length;
  const area = areas[active] ?? areas[0];
  const analysis = ANALYSIS[active] ?? ANALYSIS[0];

  if (!area || !analysis) return null;

  function select(index: number) {
    setActive(((index % total) + total) % total);
  }

  return (
    <figure className="dpp-analysis">
      <div className="dpp-analysis-card">
        <div className="dpp-analysis-media">
          <img
            className="dpp-analysis-photo"
            src={productImage}
            alt={productImageAlt}
            loading="eager"
            decoding="async"
          />
          <div className="dpp-analysis-hotspots" role="group" aria-label="Product analysis highlights">
            {areas.map((item, index) => {
              const spot = ANALYSIS[index]?.spot;
              if (!spot) return null;
              const selected = index === active;
              return (
                <button
                  key={item.title}
                  type="button"
                  className={`dpp-hotspot${selected ? " is-active" : ""}`}
                  style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
                  aria-label={`Highlight ${item.title} on the product`}
                  aria-pressed={selected}
                  onClick={() => select(index)}
                >
                  {String(index + 1).padStart(2, "0")}
                </button>
              );
            })}
          </div>
        </div>

        <div className="dpp-analysis-head">
          <div className="dpp-analysis-subject">
            <span>Product example</span>
            <strong>{productName}</strong>
          </div>
          <span className="dpp-analysis-meta">{productMeta}</span>
        </div>

        <div className="dpp-analysis-body">
          <div className="dpp-analysis-detail" key={active}>
            <span className="dpp-analysis-kicker">
              {String(active + 1).padStart(2, "0")} / {String(total).padStart(2, "0")} · {area.title}
            </span>
            <h2>{area.title}</h2>
            <p>{area.description}</p>
            <dl className="dpp-analysis-fields">
              {analysis.fields.map((field) => (
                <div key={field.label}>
                  <dt>{field.label}</dt>
                  <dd>{field.value}</dd>
                </div>
              ))}
            </dl>
            <span className={`dpp-analysis-status is-${analysis.statusType}`}>{analysis.status}</span>
          </div>

          <div className="dpp-analysis-index">
            <p className="dpp-analysis-index-label">Readiness areas</p>
            <div className="dpp-analysis-list" role="group" aria-label="Select a readiness area to analyse">
              {areas.map((item, index) => {
                const selected = index === active;
                return (
                  <button
                    key={item.title}
                    type="button"
                    className={`dpp-analysis-item${selected ? " is-active" : ""}`}
                    aria-label={`View ${item.title} details`}
                    aria-pressed={selected}
                    onClick={() => select(index)}
                  >
                    <span className="dpp-analysis-item-num">{String(index + 1).padStart(2, "0")}</span>
                    <span>{item.title}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      <figcaption>
        Example product fields shown for illustration. Not a live batch, EU registry entry or declaration of conformity.
      </figcaption>
    </figure>
  );
}
