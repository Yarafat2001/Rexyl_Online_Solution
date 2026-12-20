"use client";

import { useEffect, useState } from "react";

export type ProcessConsoleStep = {
  number: string;
  phase: string;
  title: string;
  body: string;
  whatYouGet: string;
};

function PlayIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="13" height="13" fill="currentColor">
      <path d="M6.4 4.2c0-.7.8-1.2 1.4-.8l8.1 5.1a1 1 0 0 1 0 1.7l-8.1 5.2c-.6.4-1.4-.1-1.4-.8V4.2Z" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="13" height="13" fill="currentColor">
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
}: {
  steps: readonly ProcessConsoleStep[];
  proof: readonly string[];
}) {
  const total = steps.length;
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [reduced, setReduced] = useState(false);

  const current = steps[active] ?? steps[0];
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
    }, 6000);
    return () => window.clearInterval(timer);
  }, [touring, total]);

  function selectStep(index: number) {
    setActive(((index % total) + total) % total);
    setPlaying(false);
  }

  if (!current) return null;

  return (
    <div className="home-process-board">
      <div className="home-process-main">
        <div className="home-process-steps-wrap">
          <p className="home-process-steps-label">Choose a step</p>
          <ol className="home-process-steps" aria-label="Rexyl sourcing process">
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
                  >
                    <span className="home-process-num num">{step.number}</span>
                    <span className="home-process-step-name">{step.title}</span>
                    <span className="home-process-step-phase">{step.phase}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="home-process-live" aria-live={touring ? "off" : "polite"}>
          <div className="home-process-live-top">
            <p className="home-process-live-kicker">
              <span className="num">
                {String(active + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
              </span>
              {current.phase}
            </p>
            {reduced ? null : (
              <button
                type="button"
                className={`home-process-play${touring ? " is-playing" : ""}`}
                aria-label={touring ? "Pause process tour" : "Play process tour"}
                aria-pressed={touring}
                onClick={() => setPlaying((value) => !value)}
              >
                {touring ? <PauseIcon /> : <PlayIcon />}
                <span>{touring ? "Pause" : "Play"}</span>
              </button>
            )}
          </div>

          <div className="home-process-live-body" key={active}>
            <h3 className="home-process-live-title">{current.title}</h3>
            <p className="home-process-live-summary">{current.body}</p>
            <div className="home-process-give">
              <span>What you get</span>
              <strong>{current.whatYouGet}</strong>
            </div>
          </div>

          <div className="home-process-track" aria-hidden="true">
            <span style={{ width: `${((active + 1) / total) * 100}%` }} />
          </div>
          <div className="home-process-live-foot">
            <span>
              {active + 1} of {total} stages
            </span>
            <span>Click any stage to explore</span>
          </div>
        </div>
      </div>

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
