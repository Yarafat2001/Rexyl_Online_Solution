"use client";

import { useEffect, useState } from "react";

type Area = {
  title: string;
  description: string;
};

type Highlight = {
  fields: readonly { label: string; value: string }[];
  status: string;
};

const HIGHLIGHTS: readonly Highlight[] = [
  {
    fields: [
      { label: "Fibre", value: "100% cotton" },
      { label: "Weight", value: "180 GSM pique" },
    ],
    status: "Structured field",
  },
  {
    fields: [
      { label: "Facility", value: "Tier 2 knit mill linked" },
      { label: "Events", value: "Dyed · sewn · QC passed" },
    ],
    status: "Structured field",
  },
  {
    fields: [
      { label: "Parties", value: "Tier 1–3 linked" },
      { label: "Supplier detail", value: "Staff-only" },
    ],
    status: "Access controlled",
  },
  {
    fields: [
      { label: "Certificate", value: "Type · issuer · scope" },
      { label: "Verification", value: "Explicit status" },
    ],
    status: "Supplied when provided",
  },
  {
    fields: [
      { label: "Repair", value: "Guidance when supplied" },
      { label: "End of life", value: "Guidance when supplied" },
    ],
    status: "Supplied when provided",
  },
  {
    fields: [
      { label: "Care", value: "30°C mild wash" },
      { label: "Bleach", value: "Do not bleach" },
    ],
    status: "Supplied when provided",
  },
];

function PlayGlyph({ playing }: { playing: boolean }) {
  return playing ? (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="12" height="12" fill="currentColor">
      <rect x="5" y="4" width="3.4" height="12" rx="1" />
      <rect x="11.6" y="4" width="3.4" height="12" rx="1" />
    </svg>
  ) : (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="12" height="12" fill="currentColor">
      <path d="M6.4 4.2c0-.7.8-1.2 1.4-.8l8.1 5.1a1 1 0 0 1 0 1.7l-8.1 5.2c-.6.4-1.4-.1-1.4-.8V4.2Z" />
    </svg>
  );
}

export function DppProductVisual({
  areas,
  productName,
  productMeta,
}: {
  areas: readonly Area[];
  productName: string;
  productMeta: string;
}) {
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [reduced, setReduced] = useState(false);

  const total = areas.length;
  const area = areas[active] ?? areas[0];
  const highlight = HIGHLIGHTS[active] ?? HIGHLIGHTS[0];
  const touring = playing && !reduced;

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      setReduced(query.matches);
      if (query.matches) setPlaying(false);
    };
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!touring || total < 2) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      setActive((index) => (index + 1) % total);
    }, 3400);
    return () => window.clearInterval(timer);
  }, [touring, total]);

  if (!area || !highlight) return null;

  function select(index: number) {
    setActive(((index % total) + total) % total);
    setPlaying(false);
  }

  return (
    <figure className="dpp-visual-figure">
      <div className="dpp-visual-frame">
        <img
          className="dpp-visual-photo"
          src="/images/cat-knits.jpg"
          alt="Folded organic cotton pique polo shirts used as an illustrative product example"
          loading="eager"
          decoding="async"
        />
        <span className="dpp-visual-shade" aria-hidden="true" />
        <span className="dpp-visual-scan" aria-hidden="true" />

        <div className="dpp-visual-topline">
          <span className="dpp-visual-badge">
            <i aria-hidden="true" />
            Animated product passport
          </span>
          <span className="dpp-visual-demo">Illustrative demo</span>
        </div>

        <div className="dpp-visual-product">
          <strong>{productName}</strong>
          <span>{productMeta}</span>
        </div>

        <div className="dpp-visual-data" key={active}>
          <span className="dpp-visual-step">
            {String(active + 1).padStart(2, "0")} / {String(total).padStart(2, "0")} · {area.title}
          </span>
          <h2>{area.title}</h2>
          <p>{area.description}</p>
          <dl className="dpp-visual-fields">
            {highlight.fields.map((field) => (
              <div key={field.label}>
                <dt>{field.label}</dt>
                <dd>{field.value}</dd>
              </div>
            ))}
          </dl>
          <span className="dpp-visual-status">{highlight.status}</span>
        </div>

        <div className="dpp-visual-bottom">
          <div className="dpp-visual-dots" role="group" aria-label="Product walkthrough areas">
            {areas.map((item, index) => (
              <button
                key={item.title}
                type="button"
                className={`dpp-visual-dot${index === active ? " is-active" : ""}`}
                aria-label={`Show ${item.title} in the product walkthrough`}
                aria-pressed={index === active}
                onClick={() => select(index)}
              />
            ))}
          </div>
          {reduced ? null : (
            <button
              type="button"
              className={`dpp-visual-play${touring ? " is-playing" : ""}`}
              aria-label={touring ? "Pause product walkthrough" : "Play product walkthrough"}
              aria-pressed={touring}
              onClick={() => setPlaying((value) => !value)}
            >
              <PlayGlyph playing={touring} />
              <span>{touring ? "Pause visual" : "Play visual"}</span>
            </button>
          )}
        </div>
      </div>
      <figcaption>
        Animated walkthrough of the six information areas in the report, using an illustrative product example.
        Not a live batch, EU registry entry or declaration of conformity.
      </figcaption>
    </figure>
  );
}
