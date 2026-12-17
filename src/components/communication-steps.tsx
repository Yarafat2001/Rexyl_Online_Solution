"use client";

import { useState } from "react";
import { communicationSteps } from "@/content/communication-steps";

export function CommunicationSteps() {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const [showTable, setShowTable] = useState(false);

  const selectedStep = communicationSteps[selectedIndex];
  if (!selectedStep) throw new Error("Selected communication step is out of range.");

  const checkedCount = communicationSteps.filter((_, index) => checked[index]).length;
  const progress = (checkedCount / communicationSteps.length) * 100;

  function toggleChecked(index: number) {
    setChecked((current) => ({ ...current, [index]: !current[index] }));
  }

  return (
    <section className="communication-steps" aria-label="Six-step sourcing process">
      <div className="communication-steps-toolbar">
        <p className="communication-steps-instruction">
          Select a step to see your part, our part and the timing.
        </p>
        <button
          className="communication-steps-toggle"
          type="button"
          aria-expanded={showTable}
          aria-controls="communication-steps-table"
          onClick={() => setShowTable((visible) => !visible)}
        >
          {showTable ? "Hide table" : "View as table"}
        </button>
      </div>

      <div className="communication-steps-progress">
        <div
          className="communication-steps-progress-track"
          role="progressbar"
          aria-label="Your checklist progress"
          aria-valuemin={0}
          aria-valuemax={communicationSteps.length}
          aria-valuenow={checkedCount}
        >
          <span className="communication-steps-progress-fill" style={{ width: `${progress}%` }} />
        </div>
        <p className="communication-steps-progress-count" aria-live="polite">
          {checkedCount} of {communicationSteps.length} checked
        </p>
      </div>

      <div className="communication-steps-interactive" hidden={showTable}>
        <nav className="communication-steps-list" aria-label="Sourcing steps">
          {communicationSteps.map((step, index) => (
            <button
              className={`communication-steps-selector${index === selectedIndex ? " is-selected" : ""}`}
              key={step.title}
              type="button"
              aria-current={index === selectedIndex ? "step" : undefined}
              onClick={() => setSelectedIndex(index)}
            >
              <span className={`communication-steps-selector-mark${checked[index] ? " is-checked" : ""}`} aria-hidden="true">
                {checked[index] ? "✓" : index + 1}
              </span>
              <span className="communication-steps-selector-copy">
                <span>{step.title}</span>
                {checked[index] ? <span className="communication-steps-selector-status">Checked by you</span> : null}
              </span>
            </button>
          ))}
        </nav>

        <section className="communication-steps-detail" aria-labelledby="communication-steps-title">
          <div className="communication-steps-detail-heading">
            <h2 id="communication-steps-title">{selectedStep.title}</h2>
            <p className="communication-steps-timing">
              <span>Timing:</span> {selectedStep.timing}
            </p>
          </div>

          <div className="communication-steps-cards">
            <div className="communication-steps-card communication-steps-your-part">
              <h3>Your part</h3>
              <label className="communication-steps-checkbox">
                <input
                  type="checkbox"
                  checked={Boolean(checked[selectedIndex])}
                  onChange={() => toggleChecked(selectedIndex)}
                />
                <span>{selectedStep.yourPart}</span>
              </label>
            </div>
            <div className="communication-steps-card communication-steps-our-part">
              <h3>What you get from us</h3>
              <p>{selectedStep.whatYouGet}</p>
            </div>
          </div>

          <div className="communication-steps-navigation">
            <button
              className="communication-steps-previous"
              type="button"
              disabled={selectedIndex === 0}
              onClick={() => setSelectedIndex((index) => Math.max(0, index - 1))}
            >
              Previous
            </button>
            <button
              className="communication-steps-next"
              type="button"
              disabled={selectedIndex === communicationSteps.length - 1}
              onClick={() => setSelectedIndex((index) => Math.min(communicationSteps.length - 1, index + 1))}
            >
              Next step
            </button>
          </div>
        </section>
      </div>

      <div className="communication-steps-table-wrap" id="communication-steps-table" hidden={!showTable}>
        <table className="standard-table communication-steps-table">
          <thead>
            <tr>
              <th scope="col">Step</th>
              <th scope="col">Your part</th>
              <th scope="col">What you get from us</th>
              <th scope="col">Timing</th>
            </tr>
          </thead>
          <tbody>
            {communicationSteps.map((step, index) => (
              <tr key={step.title}>
                <td data-label="Step"><strong>{index + 1} · {step.title}</strong></td>
                <td data-label="Your part">
                  <label className="communication-steps-table-checkbox">
                    <input
                      type="checkbox"
                      checked={Boolean(checked[index])}
                      onChange={() => toggleChecked(index)}
                    />
                    <span>{step.yourPart}</span>
                  </label>
                </td>
                <td data-label="What you get from us">{step.whatYouGet}</td>
                <td data-label="Timing">{step.timing}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
