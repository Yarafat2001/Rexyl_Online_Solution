"use client";

import { useEffect, useState, type FocusEvent } from "react";

export type ProcessConsoleStep = {
  number: string;
  phase: string;
  title: string;
  body: string;
  whatYouGet: string;
};

function ChevronIcon({ direction }: { direction: "left" | "right" }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16" fill="none">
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

function PlayIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="15" height="15" fill="currentColor">
      <path d="M6.4 4.2c0-.7.8-1.2 1.4-.8l8.1 5.1a1 1 0 0 1 0 1.7l-8.1 5.2c-.6.4-1.4-.1-1.4-.8V4.2Z" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="15" height="15" fill="currentColor">
      <rect x="5" y="4" width="3.4" height="12" rx="1" />
      <rect x="11.6" y="4" width="3.4" height="12" rx="1" />
    </svg>
  );
}

function ProofCheck() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 20 20" width="17" height="17" fill="none">
      <circle cx="10" cy="10" r="8.2" stroke="currentColor" strokeOpacity="0.32" strokeWidth="1.2" />
      <path
        d="m6.4 10.2 2.4 2.4 4.8-5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ProcessConsole({
  steps,
  proof,
  experiment,
}: {
  steps: readonly ProcessConsoleStep[];
  proof: readonly string[];
  experiment: boolean;
}) {
  const total = steps.length;
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);

  const current = steps[active] ?? steps[0];
  const autoPlaying = playing && !reduced && !hovered && !focused;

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
    if (!autoPlaying) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      setActive((index) => (index + 1) % total);
    }, 5200);
    return () => window.clearInterval(timer);
  }, [autoPlaying, total]);

  function selectStep(index: number) {
    setActive(((index % total) + total) % total);
    setPlaying(false);
  }

  function handleBlur(event: FocusEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
  }

  if (!current) return null;

  return (
    <div
      className="home-process-board"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={handleBlur}
    >
      <div className="home-process-live" aria-live={autoPlaying ? "off" : "polite"}>
        <div className="home-process-live-main">
          <span className="home-process-live-kicker">
            Stage {String(active + 1).padStart(2, "0")} of {String(total).padStart(2, "0")} · {current.phase}
          </span>
          <strong className="home-process-live-title">{current.title}</strong>
          <span className="home-process-live-get">{current.whatYouGet}</span>
        </div>
        <div className="home-process-live-controls">
          <button
            type="button"
            className="home-process-ctrl"
            aria-label="Previous process stage"
            onClick={() => selectStep(active - 1)}
          >
            <ChevronIcon direction="left" />
          </button>
          <button
            type="button"
            className={`home-process-ctrl home-process-ctrl-play${playing && !reduced ? " is-playing" : ""}`}
            aria-label={playing && !reduced ? "Pause process tour" : "Play process tour"}
            aria-pressed={playing && !reduced}
            onClick={() => setPlaying((value) => !value)}
          >
            {playing && !reduced ? <PauseIcon /> : <PlayIcon />}
          </button>
          <button
            type="button"
            className="home-process-ctrl"
            aria-label="Next process stage"
            onClick={() => selectStep(active + 1)}
          >
            <ChevronIcon direction="right" />
          </button>
        </div>
      </div>
      <div className="home-process-track" aria-hidden="true">
        <span style={{ width: `${((active + 1) / total) * 100}%` }} />
      </div>

      <ol
        className={`home-process-steps${experiment ? " experiment-process-grid" : ""}`}
        aria-label="Rexyl sourcing process"
      >
        {steps.map((step, index) => {
          const isActive = index === active;
          return (
            <li key={step.title} className={isActive ? "is-active" : undefined}>
              <button
                type="button"
                className="home-process-hit"
                aria-label={`View stage ${step.number}: ${step.title}`}
                aria-pressed={isActive}
                onClick={() => selectStep(index)}
              />
              <div className="home-process-step-top">
                <span className="home-process-num num">{step.number}</span>
                <span className="home-process-phase">{step.phase}</span>
              </div>
              <h3>{step.title}</h3>
              <p className="home-process-copy">{step.body}</p>
              <span className="home-process-get">{step.whatYouGet}</span>
            </li>
          );
        })}
      </ol>

      <ul className="home-process-proof" aria-label="Rexyl sourcing standards">
        {proof.map((item) => (
          <li key={item}>
            <ProofCheck />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
