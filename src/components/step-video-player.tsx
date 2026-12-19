"use client";

import { useEffect, useState } from "react";
import type { CommunicationStep, StepVideoScene } from "@/content/communication-steps";

function PlayIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="15" height="15" fill="currentColor">
      <path d="M6.25 4.2a.75.75 0 0 1 1.14-.64l8.5 5.8a.75.75 0 0 1 0 1.24l-8.5 5.8A.75.75 0 0 1 6.25 15.8V4.2Z" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="15" height="15" fill="currentColor">
      <rect x="5" y="4" width="3.5" height="12" rx="1" />
      <rect x="11.5" y="4" width="3.5" height="12" rx="1" />
    </svg>
  );
}

function ReplayIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4.5 9.5a5.5 5.5 0 1 1 1.4 3.7" />
      <path d="M4.5 5.2v4.3h4.3" />
    </svg>
  );
}

function CheckMarkIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4.5 10.5 8 14l7.5-8" />
    </svg>
  );
}

function DocumentIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 2.75h5.6L15.25 6.4v10.85a.75.75 0 0 1-.75.75h-8.5a.75.75 0 0 1-.75-.75V3.5a.75.75 0 0 1 .75-.75Z" />
      <path d="M11.5 2.75V6.5h3.75" />
    </svg>
  );
}

function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function statusBadgeClass(tone: StepVideoScene["statusTone"]): string {
  if (tone === "ok") return "badge badge-ok";
  if (tone === "warn") return "badge badge-warn";
  if (tone === "brand") return "badge badge-brand";
  return "badge badge-info";
}

function SceneVisualGraphic({
  step,
  scene,
  sceneIndex,
  marketPresetIndex,
  onSelectMarket,
  defineChecked,
  onToggleDefineItem,
  decisionChoice,
  onSelectDecision,
  quoteApproved,
  onToggleQuoteApproval,
  scheduleGateIndex,
  onSelectScheduleGate,
  docIndex,
  onSelectDoc,
  onJumpToScene,
}: {
  step: CommunicationStep;
  scene: StepVideoScene;
  sceneIndex: number;
  marketPresetIndex: number;
  onSelectMarket: (idx: number) => void;
  defineChecked: Record<string, boolean>;
  onToggleDefineItem: (id: string) => void;
  decisionChoice: "proceed" | "needs_info" | "decline";
  onSelectDecision: (choice: "proceed" | "needs_info" | "decline") => void;
  quoteApproved: boolean;
  onToggleQuoteApproval: () => void;
  scheduleGateIndex: number;
  onSelectScheduleGate: (idx: number) => void;
  docIndex: number;
  onSelectDoc: (idx: number) => void;
  onJumpToScene: (idx: number) => void;
}) {
  const { interactive } = step;

  if (interactive.type === "intake") {
    const preset = interactive.presets[marketPresetIndex] ?? interactive.presets[0]!;
    return (
      <div className="comm-sim-visual">
        <div className="comm-sim-inline-actions" role="group" aria-label="Choose buyer market example">
          {interactive.presets.map((p, idx) => (
            <button
              key={p.market}
              type="button"
              className={`comm-sim-pill-btn${marketPresetIndex === idx ? " is-active" : ""}`}
              onClick={() => onSelectMarket(idx)}
            >
              {p.market}
            </button>
          ))}
        </div>

        <div className="comm-sim-nodes">
          <div className={`comm-sim-node${sceneIndex === 0 ? " is-active" : " is-complete"}`}>
            <span className="comm-sim-node-label">Buyer intake</span>
            <strong>{preset.company}</strong>
            <span className="comm-sim-node-sub">{preset.market}</span>
          </div>
          <div className={`comm-sim-node${sceneIndex === 1 ? " is-active" : sceneIndex > 1 ? " is-complete" : ""}`}>
            <span className="comm-sim-node-label">Reference ID</span>
            <strong className="num">{sceneIndex >= 1 ? "RX-2026-001048" : "Pending submit"}</strong>
            <span className="comm-sim-node-sub">{sceneIndex >= 1 ? "30-day private link" : "Auto-generated"}</span>
          </div>
          <div className={`comm-sim-node${sceneIndex === 2 ? " is-active" : ""}`}>
            <span className="comm-sim-node-label">Named contact</span>
            <strong>{sceneIndex >= 2 ? preset.response.split("·")[0]?.trim() : "Assigning lead"}</strong>
            <span className="comm-sim-node-sub">{sceneIndex >= 2 ? "Confirmation emailed" : "Dhaka sourcing desk"}</span>
          </div>
        </div>
      </div>
    );
  }

  if (interactive.type === "completeness") {
    const manualAdded = interactive.toggleItems.reduce(
      (sum, item) => sum + (defineChecked[item.id] ? item.points : 0),
      0,
    );
    const hasManualSelection = Object.values(defineChecked).some(Boolean);
    const activePercent = hasManualSelection
      ? Math.min(100, interactive.basePercent + manualAdded)
      : scene.progressPercent ?? interactive.basePercent;
    const radius = 32;
    const circumference = 2 * Math.PI * radius;
    const dashOffset = circumference - (activePercent / 100) * circumference;

    return (
      <div className="comm-sim-visual comm-sim-visual-split">
        <div className="comm-sim-gauge-card">
          <svg viewBox="0 0 84 84" width="84" height="84" aria-hidden="true">
            <circle cx="42" cy="42" r={radius} className="comm-sim-gauge-track" />
            <circle
              cx="42"
              cy="42"
              r={radius}
              className={`comm-sim-gauge-fill${activePercent >= 80 ? " is-ready" : ""}`}
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
            />
          </svg>
          <div className="comm-sim-gauge-readout">
            <strong className="num">{activePercent}%</strong>
            <span>{activePercent >= 80 ? "Ready for review" : "In progress"}</span>
          </div>
        </div>

        <div className="comm-sim-checklist">
          <span className="comm-sim-node-label">Click missing questions to test live readiness</span>
          <div className="comm-sim-check-rows">
            {interactive.toggleItems.map((item, idx) => {
              const checked = hasManualSelection
                ? Boolean(defineChecked[item.id])
                : sceneIndex === 2 || (sceneIndex === 1 && idx === 0);
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={checked}
                  className={`comm-sim-check-btn${checked ? " is-checked" : ""}`}
                  onClick={() => onToggleDefineItem(item.id)}
                >
                  <span className="comm-sim-check-box" aria-hidden="true">
                    {checked ? <CheckMarkIcon /> : null}
                  </span>
                  <span>{item.label}</span>
                  <span className="num">+{item.points}%</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (interactive.type === "decisions") {
    const activeOutcome =
      interactive.options.find((opt) => opt.id === decisionChoice) ?? interactive.options[0]!;
    return (
      <div className="comm-sim-visual">
        <div className="comm-sim-inline-actions" role="tablist" aria-label="Simulate qualification ruling">
          {interactive.options.map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={decisionChoice === opt.id}
              className={`comm-sim-pill-btn${decisionChoice === opt.id ? " is-active" : ""}`}
              onClick={() => {
                onSelectDecision(opt.id);
                if (sceneIndex === 0) onJumpToScene(1);
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="comm-sim-notice">
          <div className="comm-sim-notice-head">
            <strong>{activeOutcome.headline}</strong>
            <span className="num">{activeOutcome.badge}</span>
          </div>
          <p>{activeOutcome.reply}</p>
          <span className="comm-sim-notice-next">{activeOutcome.nextAction}</span>
        </div>
      </div>
    );
  }

  if (interactive.type === "quotation") {
    const effectiveApproved = quoteApproved || sceneIndex === 2;
    return (
      <div className="comm-sim-visual">
        <div className="comm-sim-nodes">
          {interactive.milestones.map((milestone, idx) => (
            <div
              key={milestone}
              className={`comm-sim-node${sceneIndex === idx ? " is-active" : sceneIndex > idx ? " is-complete" : ""}`}
            >
              <span className="comm-sim-node-label num">Gate 0{idx + 1}</span>
              <strong>{milestone}</strong>
              <span className="comm-sim-node-sub">
                {sceneIndex > idx || effectiveApproved ? "Completed" : sceneIndex === idx ? "Active review" : "Scheduled"}
              </span>
            </div>
          ))}
        </div>

        <div className="comm-sim-quote-bar">
          <div>
            <span className="comm-sim-node-label">Quotation status</span>
            <strong className="num">
              {interactive.quoteRef} · {effectiveApproved ? "Approved by buyer" : "Awaiting buyer sign-off"}
            </strong>
          </div>
          <button
            type="button"
            className={`btn btn-sm ${effectiveApproved ? "o" : ""}`}
            onClick={() => {
              onToggleQuoteApproval();
              onJumpToScene(effectiveApproved ? 1 : 2);
            }}
          >
            {effectiveApproved ? "Reset sign-off" : "Approve Quote Rev. 1"}
          </button>
        </div>
      </div>
    );
  }

  if (interactive.type === "schedule") {
    const activePhaseIndex = sceneIndex === 0 ? 0 : scheduleGateIndex;
    const activePhase = interactive.phases[activePhaseIndex] ?? interactive.phases[0]!;
    return (
      <div className="comm-sim-visual">
        <div className="comm-sim-inline-actions" role="tablist" aria-label="Production schedule checkpoints">
          {interactive.phases.map((phase, idx) => (
            <button
              key={phase.phase}
              type="button"
              role="tab"
              aria-selected={activePhaseIndex === idx}
              className={`comm-sim-pill-btn${activePhaseIndex === idx ? " is-active" : ""}`}
              onClick={() => {
                onSelectScheduleGate(idx);
                onJumpToScene(1);
              }}
            >
              {phase.phase}
            </button>
          ))}
        </div>

        <div className="comm-sim-notice">
          <div className="comm-sim-notice-head">
            <strong>{activePhase.gate}</strong>
            <span className="num">{interactive.orderRef}</span>
          </div>
          <p>{activePhase.detail}</p>
          <span className="comm-sim-notice-next num">
            {sceneIndex >= 2 ? `${interactive.invoiceRef} · Audited by Finance` : "Factory schedule locked to confirmed order"}
          </span>
        </div>
      </div>
    );
  }

  // Step 6: Delivery & Verified Document Vault
  const activeDoc = interactive.docs[docIndex] ?? interactive.docs[0]!;
  return (
    <div className="comm-sim-visual">
      <div className="comm-sim-inline-actions" role="tablist" aria-label="Inspect shipping documents">
        {interactive.docs.map((doc, idx) => (
          <button
            key={doc.id}
            type="button"
            role="tab"
            aria-selected={docIndex === idx}
            className={`comm-sim-pill-btn${docIndex === idx ? " is-active" : ""}`}
            onClick={() => {
              onSelectDoc(idx);
              onJumpToScene(1);
            }}
          >
            <DocumentIcon />
            <span>{doc.name}</span>
          </button>
        ))}
      </div>

      <div className="comm-sim-notice">
        <div className="comm-sim-notice-head">
          <strong>{activeDoc.name}</strong>
          <span className="num">{activeDoc.format}</span>
        </div>
        <p>{activeDoc.summary}</p>
        <span className="comm-sim-notice-next">
          {sceneIndex === 2 ? "Full audit trail archived · Optional product passport link ready" : "Pre-production, sewing, and Final AQL checkpoints passed"}
        </span>
      </div>
    </div>
  );
}

export function StepVideoPlayer({
  step,
  stepIndex,
  onInteraction,
}: {
  step: CommunicationStep;
  stepIndex: number;
  onInteraction?: (event: { actor: string; channel: string; message: string }) => void;
}) {
  const [progress, setProgress] = useState(0);
  const [isPlaying, setIsPlaying] = useState(() => {
    if (typeof window === "undefined") return true;
    return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });
  const [speed, setSpeed] = useState<1 | 1.5>(1);

  // Interactive scene sub-states scoped per step play
  const [marketPresetIndex, setMarketPresetIndex] = useState(0);
  const [defineChecked, setDefineChecked] = useState<Record<string, boolean>>({});
  const [decisionChoice, setDecisionChoice] = useState<"proceed" | "needs_info" | "decline">("proceed");
  const [quoteApproved, setQuoteApproved] = useState(false);
  const [scheduleGateIndex, setScheduleGateIndex] = useState(0);
  const [docIndex, setDocIndex] = useState(0);

  // Reset timeline smoothly when switching between the 6 steps
  useEffect(() => {
    setProgress(0);
    setScheduleGateIndex(0);
    setQuoteApproved(false);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setIsPlaying(!reduced);
  }, [stepIndex]);

  useEffect(() => {
    if (!isPlaying) return;

    let rafId = 0;
    let lastTs = performance.now();
    const durationMs = (step.videoDurationSec * 1000) / speed;

    const tick = (now: number) => {
      const dt = Math.min(80, Math.max(0, now - lastTs));
      lastTs = now;
      setProgress((prev) => {
        const next = prev + dt / durationMs;
        return next >= 1 ? next - 1 : next;
      });
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, speed, step.videoDurationSec]);

  const sceneIndex = progress < 0.334 ? 0 : progress < 0.667 ? 1 : 2;
  const activeScene = step.videoScenes[sceneIndex] ?? step.videoScenes[0];
  const elapsedSeconds = progress * step.videoDurationSec;

  const jumpToScene = (targetIndex: number) => {
    const startOffsets = [0, 0.34, 0.68];
    setProgress(startOffsets[targetIndex] ?? 0);
  };

  const handleReplay = () => {
    setProgress(0);
    setIsPlaying(true);
  };

  const actors: Array<StepVideoScene["actor"]> = ["Your team", "Rexyl system", "Your coordinator"];

  return (
    <div className="comm-video-player" aria-label={`${step.title} communication simulation player`}>
      <div className="comm-video-topbar">
        <div className="comm-video-title-group">
          <span className="comm-video-kicker">Live process simulation</span>
          <h3>{step.previewTitle}</h3>
        </div>
        <span className="comm-video-meta num">
          Scene {sceneIndex + 1} of 3 · {activeScene.actor}
        </span>
      </div>

      <div className="comm-video-viewport">
        <div className="comm-video-stage">
          <div className="comm-video-actors" aria-label="Communication participants">
            {actors.map((actor) => (
              <span
                key={actor}
                className={`comm-video-actor${activeScene.actor === actor ? " is-active" : ""}`}
              >
                {actor}
              </span>
            ))}
          </div>

          <div className="comm-video-scene-frame" key={activeScene.id}>
            <div className="comm-video-scene-head">
              <div className="comm-video-scene-copy">
                <h4>{activeScene.headline}</h4>
                <p>{activeScene.caption}</p>
              </div>
              <span className={statusBadgeClass(activeScene.statusTone)}>{activeScene.statusLabel}</span>
            </div>

            <SceneVisualGraphic
              step={step}
              scene={activeScene}
              sceneIndex={sceneIndex}
              marketPresetIndex={marketPresetIndex}
              onSelectMarket={(idx) => {
                setMarketPresetIndex(idx);
                if (step.interactive.type === "intake") {
                  const p = step.interactive.presets[idx];
                  if (p) {
                    onInteraction?.({
                      actor: p.company,
                      channel: "Market preset",
                      message: `Previewed intake routing for ${p.market} -> ${p.response}.`,
                    });
                  }
                }
              }}
              defineChecked={defineChecked}
              onToggleDefineItem={(id) => {
                const nextChecked = !defineChecked[id];
                setDefineChecked((prev) => ({ ...prev, [id]: nextChecked }));
                if (step.interactive.type === "completeness") {
                  const item = step.interactive.toggleItems.find((t) => t.id === id);
                  if (item) {
                    onInteraction?.({
                      actor: "Buyer brief",
                      channel: "Live check",
                      message: `${nextChecked ? "Completed" : "Reopened"} "${item.label}" (+${item.points}%).`,
                    });
                  }
                }
              }}
              decisionChoice={decisionChoice}
              onSelectDecision={(choice) => {
                setDecisionChoice(choice);
                if (step.interactive.type === "decisions") {
                  const opt = step.interactive.options.find((o) => o.id === choice);
                  if (opt) {
                    onInteraction?.({
                      actor: "Sourcing lead",
                      channel: "Ruling preview",
                      message: `Selected "${opt.label}" outcome: ${opt.badge}.`,
                    });
                  }
                }
              }}
              quoteApproved={quoteApproved}
              onToggleQuoteApproval={() => {
                const nextApproved = !quoteApproved;
                setQuoteApproved(nextApproved);
                onInteraction?.({
                  actor: nextApproved ? "Buyer sign-off" : "Quotation reset",
                  channel: "Portal action",
                  message: nextApproved
                    ? "Approved QUO-2026-019 · Rev 1 in customer portal."
                    : "Reset QUO-2026-019 approval preview.",
                });
              }}
              scheduleGateIndex={scheduleGateIndex}
              onSelectScheduleGate={(idx) => {
                setScheduleGateIndex(idx);
                if (step.interactive.type === "schedule") {
                  const phase = step.interactive.phases[idx];
                  if (phase) {
                    onInteraction?.({
                      actor: "Factory desk",
                      channel: "Schedule gate",
                      message: `Inspected ${phase.phase}: ${phase.gate}.`,
                    });
                  }
                }
              }}
              docIndex={docIndex}
              onSelectDoc={(idx) => {
                setDocIndex(idx);
                if (step.interactive.type === "delivery") {
                  const doc = step.interactive.docs[idx];
                  if (doc) {
                    onInteraction?.({
                      actor: "Buyer portal",
                      channel: "Document vault",
                      message: `Opened ${doc.name} (${doc.format}).`,
                    });
                  }
                }
              }}
              onJumpToScene={jumpToScene}
            />

            <div className="comm-video-highlights">
              {activeScene.highlights.map((item) => (
                <div key={item.label} className="comm-video-highlight-item">
                  <span>{item.label}</span>
                  <strong className="num">{item.value}</strong>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="comm-video-controls">
        <div className="comm-video-transport">
          <button
            type="button"
            className="btn btn-sm comm-video-play-btn"
            aria-label={isPlaying ? "Pause simulation" : "Play simulation"}
            onClick={() => setIsPlaying((prev) => !prev)}
          >
            {isPlaying ? <PauseIcon /> : <PlayIcon />}
            <span>{isPlaying ? "Pause" : "Play"}</span>
          </button>
          <button
            type="button"
            className="btn btn-sm o comm-video-replay-btn"
            aria-label="Replay simulation from start"
            onClick={handleReplay}
          >
            <ReplayIcon />
            <span>Replay</span>
          </button>
          <button
            type="button"
            className="comm-video-speed-btn num"
            aria-label={`Simulation playback speed ${speed}x`}
            onClick={() => setSpeed((prev) => (prev === 1 ? 1.5 : 1))}
          >
            {speed}x
          </button>
        </div>

        <div className="comm-video-scrubber-wrap">
          <div className="comm-video-scrubber-track" aria-hidden="true">
            <span
              className="comm-video-scrubber-fill"
              style={{ transform: `scaleX(${progress})` }}
            />
            <span className="comm-video-tick" style={{ left: "33.33%" }} />
            <span className="comm-video-tick" style={{ left: "66.66%" }} />
          </div>
          <input
            type="range"
            className="comm-video-scrubber-input"
            aria-label="Simulation timeline scrubber"
            min={0}
            max={1000}
            value={Math.round(progress * 1000)}
            onChange={(event) => {
              setIsPlaying(false);
              setProgress(Number(event.target.value) / 1000);
            }}
          />
        </div>

        <span className="comm-video-clock num" aria-live="off">
          {formatClock(elapsedSeconds)} / {formatClock(step.videoDurationSec)}
        </span>
      </div>

      <div className="comm-video-chapters" role="tablist" aria-label="Video chapters">
        {step.videoScenes.map((sceneItem, idx) => (
          <button
            key={sceneItem.id}
            type="button"
            role="tab"
            aria-selected={sceneIndex === idx}
            className={`comm-video-chapter-btn${sceneIndex === idx ? " is-active" : ""}`}
            onClick={() => {
              jumpToScene(idx);
              setIsPlaying(false);
            }}
          >
            <span className="comm-video-chapter-num num">{String(idx + 1).padStart(2, "0")}</span>
            <span className="comm-video-chapter-label">{sceneItem.chapterLabel.replace(/^\d+\.\s*/, "")}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
