"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import type { AssistantReply } from "@/lib/assistant";
import { RexylMark } from "@/components/brand-logo";
import { trackEvent } from "@/components/analytics-ping";
import { site } from "@/content/site";

type ChatMessage =
  | { id: string; role: "assistant"; text: string; reply?: AssistantReply; isError?: boolean }
  | { id: string; role: "user"; text: string };

const WELCOME_MESSAGE: ChatMessage = {
  id: "welcome",
  role: "assistant",
  text: "Ask me about Rexyl's product categories, six-step communication standard, imported fabric coordination, or office details. For pricing, MOQ, timelines or factory capability, start a sourcing brief so a coordinator replies in writing.",
};

export function AssistantPanel({
  suggestions,
  source = "homepage_section",
  onClose,
}: {
  suggestions: readonly string[];
  source?: string;
  onClose?: () => void;
}) {
  const [question, setQuestion] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);
  const [loading, setLoading] = useState(false);
  const [openedTracked, setOpenedTracked] = useState(false);
  const [suggestedCategory, setSuggestedCategory] = useState<string | undefined>(undefined);
  const [turnsRemaining, setTurnsRemaining] = useState<number | null>(null);

  const inputId = useId();
  const helpId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const threadRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (threadRef.current) {
      threadRef.current.scrollTop = threadRef.current.scrollHeight;
    }
  }, [messages, loading]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  async function sendQuestion(raw: string) {
    const trimmed = raw.trim();
    if (trimmed.length < 3) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          text: "Please enter at least a few words so I can check our approved documentation.",
          isError: true,
        },
      ]);
      inputRef.current?.focus();
      return;
    }

    if (!openedTracked) {
      setOpenedTracked(true);
      trackEvent("ai_assistant_open", { source });
    }

    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: "user", text: trimmed };
    setMessages((prev) => [...prev, userMsg]);
    setQuestion("");
    setLoading(true);

    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: trimmed, sessionId: sessionId ?? undefined, source }),
      });
      const data = (await response.json()) as AssistantReply | { error: { message: string } };
      if (!response.ok || "error" in data) {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-err-${Date.now()}`,
            role: "assistant",
            text: "error" in data ? data.error.message : `The assistant is unavailable right now. You can start a brief or email ${site.email} or ${site.infoEmail}.`,
            isError: true,
          },
        ]);
        return;
      }

      setSessionId(data.sessionId);
      setTurnsRemaining(data.turnsRemaining);
      if (data.handoff.suggested.category) {
        setSuggestedCategory(data.handoff.suggested.category);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: data.answer,
          reply: data,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-err-${Date.now()}`,
          role: "assistant",
          text: "The assistant could not reach the server. You can still start a sourcing brief directly.",
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="cp" role="region" aria-label="Ask Rexyl message assistant">
      <div className="cph">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <RexylMark size={20} />
          <div>
            <strong>Ask Rexyl</strong>
            <small>Approved Rexyl knowledge only · grounded replies</small>
          </div>
        </div>
        <div className="cp-actions">
          <Link
            href={suggestedCategory ? `/brief?category=${suggestedCategory}` : "/brief"}
            className="btn btn-primary btn-sm"
          >
            Start a brief
          </Link>
          {onClose ? (
            <button type="button" className="cp-close" onClick={onClose} aria-label="Close chat">
              <svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" fill="none">
                <path d="m5 5 10 10M15 5 5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </button>
          ) : null}
        </div>
      </div>

      <div ref={threadRef} className="cm" aria-live="polite" aria-relevant="additions">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`m ${msg.role === "user" ? "u" : "a"}`}
            style={msg.role === "assistant" && msg.isError ? { borderColor: "var(--danger)", color: "var(--danger)" } : undefined}
          >
            <div>{msg.text}</div>
            {msg.role === "assistant" && msg.reply ? (
              <div style={{ marginTop: 6, paddingTop: 4, borderTop: "1px dashed var(--line)", fontSize: "0.75rem", color: "var(--muted)" }}>
                {msg.reply.citations.length > 0 ? (
                  <div>
                    Sources:{" "}
                    {msg.reply.citations.map((citation, index) => (
                      <span key={citation.sourceId}>
                        {index > 0 ? " · " : ""}
                        {citation.title}
                        {citation.approvedOn ? ` (${citation.approvedOn})` : ""}
                      </span>
                    ))}
                  </div>
                ) : null}
                {msg.reply.fallback ? (
                  <div style={{ color: "var(--warn)", marginTop: 2 }}>
                    Commercial requirements are confirmed in writing by our Dhaka desk.
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ))}

        {loading ? (
          <div className="m a" style={{ color: "var(--muted)" }}>
            Checking approved Rexyl knowledge…
          </div>
        ) : null}
      </div>

      <div style={{ padding: "8px 14px 6px", background: "var(--paper)", borderTop: "1px solid var(--line)" }}>
        <div className="qr">
          {suggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              disabled={loading}
              onClick={() => void sendQuestion(suggestion)}
            >
              {suggestion}
            </button>
          ))}
        </div>
      </div>

      <form
        className="cf"
        onSubmit={(event) => {
          event.preventDefault();
          void sendQuestion(question);
        }}
      >
        <label className="sr-only" htmlFor={inputId}>Ask Rexyl a question</label>
        <input
          ref={inputRef}
          id={inputId}
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="Type your question about process, categories, materials or hours…"
          maxLength={600}
          aria-describedby={helpId}
          autoComplete="off"
          disabled={loading}
        />
        <button type="submit" disabled={loading} aria-label={loading ? "Sending message" : "Send message"}>
          {loading ? "Sending…" : "Send"}
        </button>
      </form>

      <div style={{ padding: "6px 14px", background: "#fbfaf8", borderTop: "1px solid var(--line)", display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.74rem", color: "var(--muted)" }}>
        <span id={helpId}>No prices, MOQs or lead times are quoted here.</span>
        {turnsRemaining !== null ? (
          <span className="num" style={{ fontWeight: 700 }}>{turnsRemaining} turns left</span>
        ) : null}
      </div>
    </div>
  );
}
