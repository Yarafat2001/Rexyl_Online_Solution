"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  communicationSteps,
  type StepInteractionLogEntry,
} from "@/content/communication-steps";
import { StepVideoPlayer } from "@/components/step-video-player";

function ArrowIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16" fill="none">
      <path d="M3.5 10h12m-5-5 5 5-5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ChevronIcon({ expanded }: { expanded: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      width="16"
      height="16"
      fill="none"
      className={`communication-steps-chevron${expanded ? " is-expanded" : ""}`}
    >
      <path d="m5.5 7.75 4.5 4.5 4.5-4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function formatNowTimestamp(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const ss = String(now.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

export function CommunicationSteps() {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [expandedIndex, setExpandedIndex] = useState<number | null>(0);
  const [noteDrafts, setNoteDrafts] = useState<Record<number, string>>({});
  const [logsByStep, setLogsByStep] = useState<Record<number, StepInteractionLogEntry[]>>(() => {
    const initial: Record<number, StepInteractionLogEntry[]> = {};
    communicationSteps.forEach((step, idx) => {
      initial[idx] = [...step.initialInteractionLog];
    });
    return initial;
  });

  const selectedStep = communicationSteps[selectedIndex];
  if (!selectedStep) throw new Error("Selected communication step is out of range.");

  const nextStep = communicationSteps[selectedIndex + 1];
  const isFirstStep = selectedIndex === 0;
  const isLastStep = selectedIndex === communicationSteps.length - 1;

  const appendInteraction = (
    stepIdx: number,
    entry: { actor: string; channel: string; message: string },
  ) => {
    const nextItem: StepInteractionLogEntry = {
      id: `live-${stepIdx}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: formatNowTimestamp(),
      actor: entry.actor,
      channel: entry.channel,
      message: entry.message,
    };
    setLogsByStep((prev) => ({
      ...prev,
      [stepIdx]: [...(prev[stepIdx] ?? []), nextItem],
    }));
  };

  const handleCardToggle = (index: number) => {
    if (selectedIndex === index) {
      setExpandedIndex((prev) => (prev === index ? null : index));
    } else {
      setSelectedIndex(index);
      setExpandedIndex(index);
    }
  };

  const handleStepSwitch = (targetIndex: number) => {
    setSelectedIndex(targetIndex);
    setExpandedIndex(targetIndex);
  };

  const handleLogSubmit = (event: FormEvent, stepIdx: number) => {
    event.preventDefault();
    const message = (noteDrafts[stepIdx] ?? "").trim();
    if (!message) return;
    appendInteraction(stepIdx, {
      actor: "Customer update",
      channel: "Active log",
      message,
    });
    setNoteDrafts((prev) => ({ ...prev, [stepIdx]: "" }));
  };

  return (
    <section className="communication-steps" aria-label="Six-step sourcing process">
      <div className="communication-steps-interactive">
        <nav className="communication-steps-list" aria-label="Sourcing steps">
          {communicationSteps.map((step, index) => {
            const isSelected = index === selectedIndex;
            const isExpanded = index === expandedIndex;
            const stepLogs = logsByStep[index] ?? step.initialInteractionLog;
            const draftValue = noteDrafts[index] ?? "";

            return (
              <article
                key={step.title}
                className={`communication-step-item${isSelected ? " is-selected" : ""}${isExpanded ? " is-expanded" : ""}`}
              >
                <button
                  className={`communication-steps-selector${isSelected ? " is-selected" : ""}`}
                  type="button"
                  aria-expanded={isExpanded}
                  aria-controls={`communication-step-drawer-${index}`}
                  aria-current={isSelected ? "step" : undefined}
                  onClick={() => handleCardToggle(index)}
                >
                  <span className="communication-steps-selector-mark num" aria-hidden="true">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="communication-steps-selector-copy">
                    <span className="communication-steps-selector-title">{step.title}</span>
                    <span className="communication-steps-selector-meta num">
                      {step.timelineBreakdown.length} milestones · {stepLogs.length} log events
                    </span>
                  </span>
                  <ChevronIcon expanded={isExpanded} />
                </button>

                {isExpanded ? (
                  <div
                    id={`communication-step-drawer-${index}`}
                    className="communication-step-drawer"
                  >
                    <div className="communication-step-drawer-section">
                      <div className="communication-step-drawer-head">
                        <h3>Timeline breakdown</h3>
                        <span className="num">{step.timing}</span>
                      </div>
                      <ol className="communication-step-timeline">
                        {step.timelineBreakdown.map((milestone) => (
                          <li key={`${milestone.window}-${milestone.title}`} className="communication-step-timeline-row">
                            <span className="communication-step-timeline-dot" aria-hidden="true" />
                            <div className="communication-step-timeline-body">
                              <div className="communication-step-timeline-meta">
                                <span className="num">{milestone.window}</span>
                                <span aria-hidden="true">·</span>
                                <span>{milestone.actor}</span>
                              </div>
                              <strong>{milestone.title}</strong>
                              <p>{milestone.detail}</p>
                            </div>
                          </li>
                        ))}
                      </ol>
                    </div>

                    <div className="communication-step-drawer-section">
                      <div className="communication-step-drawer-head">
                        <h3>Active customer interaction log</h3>
                        <span className="num">{stepLogs.length} recorded</span>
                      </div>
                      <ul className="communication-step-log-list" aria-live="polite">
                        {stepLogs.map((entry) => (
                          <li key={entry.id} className="communication-step-log-entry">
                            <div className="communication-step-log-meta">
                              <span className="num">{entry.timestamp}</span>
                              <span aria-hidden="true">·</span>
                              <strong>{entry.actor}</strong>
                              <span aria-hidden="true">·</span>
                              <span>{entry.channel}</span>
                            </div>
                            <p>{entry.message}</p>
                          </li>
                        ))}
                      </ul>

                      <form
                        className="communication-step-log-form"
                        onSubmit={(e) => handleLogSubmit(e, index)}
                      >
                        <label htmlFor={`step-log-input-${index}`} className="sr-only">
                          Add interaction log entry for {step.title}
                        </label>
                        <input
                          id={`step-log-input-${index}`}
                          type="text"
                          value={draftValue}
                          onChange={(e) =>
                            setNoteDrafts((prev) => ({ ...prev, [index]: e.target.value }))
                          }
                          placeholder="Log customer question or update..."
                        />
                        <button
                          type="submit"
                          className="btn btn-sm"
                          disabled={!draftValue.trim()}
                        >
                          Log
                        </button>
                      </form>
                    </div>
                  </div>
                ) : null}
              </article>
            );
          })}
        </nav>

        <section
          className="communication-steps-detail"
          key={selectedIndex}
          aria-labelledby="communication-steps-title"
        >
          <div className="communication-steps-detail-heading">
            <div className="communication-steps-heading-group">
              <p className="k communication-steps-step-kicker num">
                Step {String(selectedIndex + 1).padStart(2, "0")} of {String(communicationSteps.length).padStart(2, "0")}
              </p>
              <h2 id="communication-steps-title">{selectedStep.title}</h2>
            </div>
            <div className="communication-steps-timing">
              <span className="communication-steps-timing-label">Response timing</span>
              <span className="communication-steps-timing-value">{selectedStep.timing}</span>
            </div>
          </div>

          <div className="communication-steps-cards">
            <div className="communication-steps-card communication-steps-your-part">
              <h3>Your part</h3>
              <p>{selectedStep.yourPart}</p>
            </div>
            <div className="communication-steps-card communication-steps-our-part">
              <h3>What you get from us</h3>
              <p>{selectedStep.whatYouGet}</p>
            </div>
          </div>

          <StepVideoPlayer
            step={selectedStep}
            stepIndex={selectedIndex}
            onInteraction={(event) => appendInteraction(selectedIndex, event)}
          />

          <div className="communication-steps-navigation">
            <p className="communication-steps-nav-status num">
              Step {selectedIndex + 1} of {communicationSteps.length}
            </p>
            <div className="communication-steps-nav-actions">
              <button
                className="btn o communication-steps-previous"
                type="button"
                disabled={isFirstStep}
                onClick={() => handleStepSwitch(Math.max(0, selectedIndex - 1))}
              >
                Previous
              </button>
              {isLastStep ? (
                <Link href="/brief" className="btn communication-steps-cta-link">
                  <span>Start a sourcing brief</span>
                  <ArrowIcon />
                </Link>
              ) : (
                <button
                  className="btn communication-steps-next"
                  type="button"
                  onClick={() => handleStepSwitch(Math.min(communicationSteps.length - 1, selectedIndex + 1))}
                >
                  <span>Next: {nextStep?.title ?? "Next step"}</span>
                  <ArrowIcon />
                </button>
              )}
            </div>
          </div>
        </section>
      </div>
    </section>
  );
}
