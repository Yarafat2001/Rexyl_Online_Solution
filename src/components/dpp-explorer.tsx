"use client";

import { useEffect, useState, type KeyboardEvent } from "react";

type Area = {
  title: string;
  description: string;
  moduleCoverage: string;
};

type FieldStatus = "structured" | "supplied" | "gap" | "unknown" | "restricted";

type FieldRow = {
  label: string;
  value: string;
  status: FieldStatus;
};

const STATUS_LABEL: Record<FieldStatus, string> = {
  structured: "Structured field",
  supplied: "Supplied when provided",
  gap: "Not yet structured",
  unknown: "Shown as unknown",
  restricted: "Staff-only detail",
};

const AREA_FIELDS: readonly (readonly FieldRow[])[] = [
  [
    { label: "Fibre composition", value: "Recorded against a product batch", status: "structured" },
    { label: "Fabric weight (GSM)", value: "Recorded against a product batch", status: "structured" },
    { label: "Yarn counts · trim specs", value: "No dedicated structured capture yet", status: "gap" },
  ],
  [
    { label: "Facility reference", value: "Batch records support a facility link", status: "structured" },
    { label: "Production events", value: "DYED · SEWN · QC_PASSED · SHIPPED", status: "structured" },
    { label: "CMT · washing events", value: "Not currently modelled as event types", status: "gap" },
  ],
  [
    { label: "Tier 1–3 parties", value: "Can represent origin, making and assembly", status: "structured" },
    { label: "Supplier detail", value: "Restricted to authorised staff roles", status: "restricted" },
    { label: "Public projection", value: "Private tiers and files are excluded", status: "restricted" },
  ],
  [
    { label: "Certificate records", value: "Type · issuer · scope · validity dates", status: "supplied" },
    { label: "Verification status", value: "Explicit, including pending verification", status: "structured" },
    { label: "Compliance score", value: "Not a score or certification claim", status: "gap" },
  ],
  [
    { label: "Care & repair guidance", value: "Supplied repairability guidance can be recorded", status: "supplied" },
    { label: "End-of-life guidance", value: "Recorded when supplied", status: "supplied" },
    { label: "Disassembly notes", value: "No dedicated field yet", status: "gap" },
  ],
  [
    { label: "Care instructions", value: "Recorded per batch; shown as unknown if absent", status: "supplied" },
    { label: "Standard care symbols", value: "Not currently a structured field", status: "gap" },
    { label: "Durability fields", value: "Not currently a structured field", status: "gap" },
  ],
];

function StatusIcon({ status }: { status: FieldStatus }) {
  if (status === "gap") {
    return (
      <svg aria-hidden="true" viewBox="0 0 16 16" width="13" height="13" fill="none">
        <path d="M3.5 8h9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (status === "restricted") {
    return (
      <svg aria-hidden="true" viewBox="0 0 16 16" width="13" height="13" fill="none">
        <rect x="3.5" y="7" width="9" height="6" rx="1.4" stroke="currentColor" strokeWidth="1.5" />
        <path d="M5.6 7V5.4a2.4 2.4 0 0 1 4.8 0V7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (status === "unknown") {
    return (
      <svg aria-hidden="true" viewBox="0 0 16 16" width="13" height="13" fill="none">
        <circle cx="8" cy="8" r="5.6" stroke="currentColor" strokeWidth="1.5" />
        <path d="M6.4 6.4a1.7 1.7 0 1 1 2.5 1.5c-.6.3-.9.7-.9 1.3M8 11.3v.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" width="13" height="13" fill="none">
      <path d="m3.2 8.3 3 3 6.6-6.9" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PlayGlyph({ playing }: { playing: boolean }) {
  return playing ? (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="15" height="15" fill="currentColor">
      <rect x="5" y="4" width="3.4" height="12" rx="1" />
      <rect x="11.6" y="4" width="3.4" height="12" rx="1" />
    </svg>
  ) : (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="15" height="15" fill="currentColor">
      <path d="M6.4 4.2c0-.7.8-1.2 1.4-.8l8.1 5.1a1 1 0 0 1 0 1.7l-8.1 5.2c-.6.4-1.4-.1-1.4-.8V4.2Z" />
    </svg>
  );
}

function ArrowGlyph({ direction }: { direction: "left" | "right" }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="15" height="15" fill="none">
      <path
        d={direction === "left" ? "m12 4.5-5 5.5 5 5.5" : "m8 4.5 5 5.5-5 5.5"}
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function DppExplorer({ areas }: { areas: readonly Area[] }) {
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [reduced, setReduced] = useState(false);

  const total = areas.length;
  const area = areas[active] ?? areas[0];
  const fields = AREA_FIELDS[active] ?? [];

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
    if (!playing || reduced || total < 2) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      setActive((index) => (index + 1) % total);
    }, 4800);
    return () => window.clearInterval(timer);
  }, [playing, reduced, total]);

  if (!area) return null;

  function select(index: number) {
    setActive(((index % total) + total) % total);
    setPlaying(false);
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      const next = (index + 1) % total;
      select(next);
      document.getElementById(`dpp-explorer-tab-${next}`)?.focus();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      const prev = (index - 1 + total) % total;
      select(prev);
      document.getElementById(`dpp-explorer-tab-${prev}`)?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      select(0);
      document.getElementById("dpp-explorer-tab-0")?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      select(total - 1);
      document.getElementById(`dpp-explorer-tab-${total - 1}`)?.focus();
    }
  }

  return (
    <div className="dpp-explorer">
      <div className="dpp-explorer-tabs" role="tablist" aria-label="Passport readiness areas">
        {areas.map((tab, index) => {
          const selected = index === active;
          return (
            <button
              key={tab.title}
              id={`dpp-explorer-tab-${index}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls="dpp-explorer-panel"
              tabIndex={selected ? 0 : -1}
              className={`dpp-explorer-tab${selected ? " is-active" : ""}`}
              onClick={() => select(index)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
            >
              <span className="dpp-explorer-tab-num">{String(index + 1).padStart(2, "0")}</span>
              <span className="dpp-explorer-tab-label">{tab.title}</span>
              <span className="dpp-explorer-tab-bar" aria-hidden="true" />
            </button>
          );
        })}
      </div>

      <div
        id="dpp-explorer-panel"
        className="dpp-explorer-body"
        role="tabpanel"
        aria-labelledby={`dpp-explorer-tab-${active}`}
      >
        <div className="dpp-screen">
          <div className="dpp-screen-top">
            <span className="dpp-screen-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span className="dpp-screen-url">
              /01/&hellip;/10/&hellip; <em>batch-level</em>
            </span>
            <span className="dpp-screen-live">PUBLIC PROJECTION</span>
          </div>
          <div className="dpp-screen-body">
            <div className="dpp-screen-head">
              <span className="dpp-screen-index">{String(active + 1).padStart(2, "0")}</span>
              <div>
                <h3>{area.title}</h3>
                <p>{area.description}</p>
              </div>
            </div>
            <dl className="dpp-fields">
              {fields.map((field) => (
                <div key={field.label} className={`dpp-field is-${field.status}`}>
                  <dt>{field.label}</dt>
                  <dd>{field.value}</dd>
                  <span className="dpp-field-status">
                    <StatusIcon status={field.status} />
                    {STATUS_LABEL[field.status]}
                  </span>
                </div>
              ))}
            </dl>
          </div>
          <div className="dpp-screen-foot">
            <span>Illustrative field map — not a live batch or declaration</span>
            <span className="dpp-screen-count">
              {String(active + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
            </span>
          </div>
          <div className="dpp-screen-progress" aria-hidden="true">
            <span style={{ width: `${((active + 1) / total) * 100}%` }} />
          </div>
        </div>

        <div className="dpp-caption">
          <p className="dpp-caption-kicker">What Rexyl can record today</p>
          <p className="dpp-caption-text">{area.moduleCoverage}</p>
          <div className="dpp-caption-controls">
            <button type="button" aria-label="Previous readiness area" onClick={() => select(active - 1)}>
              <ArrowGlyph direction="left" />
            </button>
            <button
              type="button"
              className={`dpp-caption-play${playing && !reduced ? " is-playing" : ""}`}
              aria-label={playing && !reduced ? "Pause visual briefing" : "Play visual briefing"}
              aria-pressed={playing && !reduced}
              onClick={() => setPlaying((value) => !value)}
            >
              <PlayGlyph playing={playing && !reduced} />
              <span>{playing && !reduced ? "Pause briefing" : "Play briefing"}</span>
            </button>
            <button type="button" aria-label="Next readiness area" onClick={() => select(active + 1)}>
              <ArrowGlyph direction="right" />
            </button>
          </div>
          <ul className="dpp-legend" aria-label="Field status legend">
            <li className="is-structured"><i aria-hidden="true" /> Structured field</li>
            <li className="is-supplied"><i aria-hidden="true" /> Supplied when provided</li>
            <li className="is-gap"><i aria-hidden="true" /> Not yet structured</li>
            <li className="is-restricted"><i aria-hidden="true" /> Staff-only detail</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
