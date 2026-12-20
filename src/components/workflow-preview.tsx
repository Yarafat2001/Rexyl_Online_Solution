"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import { communicationSteps } from "@/content/communication-steps";

const LIVE_STEP_MS = 5200;

function UserGlyph() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="8" r="3.2" />
      <path d="M5.5 19c.9-3 3.3-4.5 6.5-4.5s5.6 1.5 6.5 4.5" />
    </svg>
  );
}

function SystemGlyph() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m12 3.5 1.8 5 5 1.8-5 1.8-1.8 5-1.8-5-5-1.8 5-1.8 1.8-5Z" />
    </svg>
  );
}

function ResultGlyph() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="8.5" />
      <path d="m8.4 12.2 2.4 2.4 4.8-5" />
    </svg>
  );
}

function ArrowGlyph() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 12h15m-5.5-5.5L19 12l-5.5 5.5" />
    </svg>
  );
}

function CheckCircleGlyph() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      width="17"
      height="17"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="m8.3 12.2 2.4 2.4 5-5.2" />
    </svg>
  );
}

function CheckGlyph() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m5.5 12.5 4.2 4.2 8.8-9.4" />
    </svg>
  );
}

function PlayGlyph() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 16 16"
      width="10"
      height="10"
      fill="currentColor"
    >
      <path d="M4.2 2.6a.7.7 0 0 1 1.06-.6l7.07 4.4a.7.7 0 0 1 0 1.2L5.26 12a.7.7 0 0 1-1.06-.6V2.6Z" />
    </svg>
  );
}

function ArrowRightGlyph() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 20 20"
      width="15"
      height="15"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3.5 10h12m-5-5 5 5-5 5" />
    </svg>
  );
}

function withDelay(delay: number): CSSProperties {
  return { "--delay": `${delay}ms` } as CSSProperties;
}

export function WorkflowPreview() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [interactionNonce, setInteractionNonce] = useState(0);
  const [inView, setInView] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const stepRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const node = sectionRef.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setInView(entry.isIntersecting);
      },
      { threshold: 0.25 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const playing = inView && !reducedMotion;

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      setActiveIndex((current) => (current + 1) % communicationSteps.length);
    }, LIVE_STEP_MS);
    return () => window.clearTimeout(timer);
  }, [playing, activeIndex, interactionNonce]);

  const selectStep = useCallback((index: number) => {
    const next = (index + communicationSteps.length) % communicationSteps.length;
    setActiveIndex(next);
    setInteractionNonce((current) => current + 1);
  }, []);

  const handleStepKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const lastIndex = communicationSteps.length - 1;
    let next: number | null = null;

    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      next = index === lastIndex ? 0 : index + 1;
    }
    if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      next = index === 0 ? lastIndex : index - 1;
    }
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = lastIndex;

    if (next === null) return;
    event.preventDefault();
    selectStep(next);
    stepRefs.current[next]?.focus();
  };

  const step = communicationSteps[activeIndex] ?? communicationSteps[0];
  if (!step) return null;

  const { preview } = step;
  const sceneKey = `${activeIndex}-${interactionNonce}-${playing ? "playing" : "static"}`;

  return (
    <section className="comm-live" ref={sectionRef} aria-labelledby="comm-live-title">
      <div className="comm-live-head">
        <div>
          <p className="eyebrow">Workflow preview</p>
          <h2 id="comm-live-title">See every step in motion.</h2>
        </div>
        <Link href="/brief" className="comm-live-cta">
          Start your brief
          <ArrowRightGlyph />
        </Link>
      </div>

      <div className="comm-live-layout">
        <div className="comm-live-steps" role="tablist" aria-label="Workflow stages">
          {communicationSteps.map((item, index) => {
            const isActive = index === activeIndex;
            return (
              <button
                key={item.title}
                ref={(node) => {
                  stepRefs.current[index] = node;
                }}
                id={`comm-live-tab-${index}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls="comm-live-panel"
                tabIndex={isActive ? 0 : -1}
                className={`comm-live-step${isActive ? " is-active" : ""}`}
                onClick={() => selectStep(index)}
                onKeyDown={(event) => handleStepKeyDown(event, index)}
              >
                <span className="num">{String(index + 1).padStart(2, "0")}</span>
                <span className="comm-live-step-label">{item.title}</span>
                <span className="comm-live-step-phase">{item.phase}</span>
              </button>
            );
          })}
        </div>

        <div className="comm-live-stage">
          <div className={`comm-live-player-bar${playing ? "" : " is-static"}`}>
            <div className="comm-live-progress" aria-hidden="true">
              {communicationSteps.map((item, index) => {
                const isDone = index < activeIndex;
                const isActive = index === activeIndex;
                return (
                  <span
                    key={item.title}
                    className={`comm-live-seg${isDone ? " is-done" : ""}${isActive ? " is-active" : ""}`}
                  >
                    {isActive && playing ? (
                      <i
                        key={`${sceneKey}-seg`}
                        style={{ animationDuration: `${LIVE_STEP_MS}ms` }}
                      />
                    ) : null}
                  </span>
                );
              })}
            </div>
            <span className="comm-live-player-hint">
              {reducedMotion ? (
                "Select any step to preview"
              ) : (
                <>
                  <PlayGlyph />
                  Auto-playing · select any step to jump in
                </>
              )}
            </span>
          </div>

          <div
            className={`comm-live-screen ${playing ? "is-playing" : "is-static"}`}
            id="comm-live-panel"
            role="tabpanel"
            aria-labelledby={`comm-live-tab-${activeIndex}`}
            key={sceneKey}
          >
            <div className="comm-live-grid">
              <div className="comm-live-panel comm-live-input">
                <div className="comm-live-panel-label">
                  <UserGlyph />
                  <span>You enter</span>
                </div>
                <div className="comm-live-fields">
                  {preview.input.map((field, index) => (
                    <div
                      key={field.label}
                      className="comm-live-field"
                      style={withDelay(80 + index * 120)}
                    >
                      <span>{field.label}</span>
                      <strong>{field.value}</strong>
                    </div>
                  ))}
                </div>
              </div>

              <div className="comm-live-connector" aria-hidden="true" style={withDelay(320)}>
                <ArrowGlyph />
              </div>

              <div className="comm-live-panel comm-live-system">
                <div className="comm-live-panel-label">
                  <SystemGlyph />
                  <span>Rexyl system</span>
                </div>
                <div className="comm-live-track" aria-hidden="true">
                  <span />
                </div>
                <ul className="comm-live-checks">
                  {preview.system.map((item, index) => (
                    <li key={item} style={withDelay(650 + index * 380)}>
                      <CheckCircleGlyph />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="comm-live-connector" aria-hidden="true" style={withDelay(1120)}>
                <ArrowGlyph />
              </div>

              <div className="comm-live-panel comm-live-result">
                <div className="comm-live-panel-label">
                  <ResultGlyph />
                  <span>You receive</span>
                </div>
                <span className="comm-live-tick" aria-hidden="true">
                  <CheckGlyph />
                </span>
                <div className="comm-live-result-body">
                  <span className="comm-live-status">{preview.response.status}</span>
                  <strong className="comm-live-result-title">{preview.response.title}</strong>
                  <span className="comm-live-result-detail">{preview.response.detail}</span>
                  {preview.response.progress !== undefined ? (
                    <div className="comm-live-meter" aria-hidden="true">
                      <span style={{ width: `${preview.response.progress}%` }} />
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </div>

          <div className="comm-live-caption">
            <div className="comm-live-caption-copy">
              <span className="comm-live-caption-phase">{step.phase}</span>
              <p>{step.summary}</p>
            </div>
            <p className="comm-live-caption-result">
              <span>You receive</span>
              <strong>{step.whatYouGet}</strong>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
