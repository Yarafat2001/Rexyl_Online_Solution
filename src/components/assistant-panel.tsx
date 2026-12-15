"use client";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import type { AssistantReply } from "@/lib/assistant";

type State =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "answer"; reply: AssistantReply }
  | { status: "error"; message: string };

export function AssistantPanel({ suggestions, source = "homepage_section" }: { suggestions: readonly string[]; source?: string }) {
  const [question, setQuestion] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [state, setState] = useState<State>({ status: "idle" });
  const inputId = useId();
  const helpId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  async function ask(value: string) {
    const trimmed = value.trim();
    if (trimmed.length < 3) {
      setState({ status: "error", message: "Please ask a full question." });
      inputRef.current?.focus();
      return;
    }
    setState({ status: "loading" });
    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: trimmed, sessionId: sessionId ?? undefined, source }),
      });
      const data = (await response.json()) as AssistantReply | { error: { message: string } };
      if (!response.ok || "error" in data) {
        setState({ status: "error", message: "error" in data ? data.error.message : "The assistant is unavailable right now." });
        return;
      }
      setSessionId(data.sessionId);
      setState({ status: "answer", reply: data });
    } catch {
      setState({ status: "error", message: "The assistant is unavailable right now. You can still start a brief." });
    }
  }

  return (
    <div className="card" style={{ padding: 0, overflow: "hidden" }}>
      <div style={{ padding: 22, borderBottom: "1px solid var(--line)", background: "var(--surface-2)" }}>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void ask(question);
          }}
        >
          <label className="label" htmlFor={inputId}>Your question</label>
          <div className="row" style={{ marginTop: 6, flexWrap: "nowrap" }}>
            <input
              ref={inputRef}
              id={inputId}
              className="input"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="e.g. What happens after I submit a brief?"
              maxLength={600}
              aria-describedby={helpId}
              autoComplete="off"
            />
            <button className="btn btn-primary" type="submit" disabled={state.status === "loading"}>
              {state.status === "loading" ? "Asking…" : "Ask"}
            </button>
          </div>
          <p id={helpId} className="hint" style={{ marginTop: 6 }}>
            Answers use information approved by Rexyl. No prices, MOQ, lead times or certifications.
          </p>
        </form>
        <div className="pill-list" style={{ marginTop: 12 }}>
          {suggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              className="badge badge-brand"
              style={{ cursor: "pointer", font: "inherit", fontSize: "0.78rem" }}
              onClick={() => {
                setQuestion(suggestion);
                void ask(suggestion);
              }}
            >
              {suggestion}
            </button>
          ))}
        </div>
      </div>

      <div style={{ padding: 22, minHeight: 120 }} aria-live="polite" aria-atomic="true">
        {state.status === "idle" ? (
          <p className="muted small" style={{ margin: 0 }}>
            Ask about our categories, the process, materials or how to reach the team. For a specific requirement, the brief is faster.
          </p>
        ) : null}

        {state.status === "loading" ? (
          <p className="small muted" style={{ margin: 0 }}>Checking approved information…</p>
        ) : null}

        {state.status === "error" ? (
          <div>
            <p className="field-error" style={{ marginBottom: 8 }}>{state.message}</p>
            <p className="small" style={{ margin: 0 }}>
              You can still <Link href="/brief">start a sourcing brief</Link> or email{" "}
              <a href="mailto:sourcing@rexyl.net">sourcing@rexyl.net</a>.
            </p>
          </div>
        ) : null}

        {state.status === "answer" ? (
          <div>
            <p style={{ whiteSpace: "pre-wrap", marginBottom: 12 }}>{state.reply.answer}</p>
            {state.reply.citations.length > 0 ? (
              <p className="small muted" style={{ marginBottom: 10 }}>
                Based on:{" "}
                {state.reply.citations.map((citation, index) => (
                  <span key={citation.sourceId}>
                    {index > 0 ? " · " : ""}
                    {citation.title}
                    {citation.approvedOn ? `, approved ${citation.approvedOn}` : ""}
                  </span>
                ))}
              </p>
            ) : null}
            {state.reply.fallback ? (
              <p className="small" style={{ color: "var(--warn)", marginBottom: 10 }}>
                This answer is a fallback. A person can answer the specific point in writing.
              </p>
            ) : null}
            <div className="row">
              <Link
                className="btn btn-primary btn-sm"
                href={state.reply.handoff.suggested.category ? `/brief?category=${state.reply.handoff.suggested.category}` : "/brief"}
              >
                Start a brief
              </Link>
              <a className="btn btn-sm" href="mailto:sourcing@rexyl.net">Email the team</a>
            </div>
            <p className="hint" style={{ marginTop: 10, marginBottom: 0 }}>
              {state.reply.turnsRemaining} question{state.reply.turnsRemaining === 1 ? "" : "s"} left in this session.
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
