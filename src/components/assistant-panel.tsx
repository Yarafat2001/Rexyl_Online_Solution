"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import type { AssistantReply } from "@/lib/assistant";
import { RexylMark } from "@/components/brand-logo";
import { trackEvent } from "@/components/analytics-ping";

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
}: {
  suggestions: readonly string[];
  source?: string;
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
            text: "error" in data ? data.error.message : "The assistant is unavailable right now. You can start a brief or email sourcing@rexyl.net.",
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
    <div className="chat-shell" role="region" aria-label="Ask Rexyl message assistant">
      <div className="chat-head">
        <div className="row" style={{ gap: 10 }}>
          <RexylMark size={20} />
          <div>
            <strong style={{ display: "block", fontSize: "0.95rem", lineHeight: 1.2 }}>Ask Rexyl</strong>
            <span className="small muted" style={{ fontSize: "0.78rem" }}>Approved information only · grounded replies</span>
          </div>
        </div>
        <Link
          href={suggestedCategory ? `/brief?category=${suggestedCategory}` : "/brief"}
          className="btn btn-primary btn-sm"
        >
          Start a brief
        </Link>
      </div>

      <div ref={threadRef} className="chat-thread" aria-live="polite" aria-relevant="additions">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={msg.role === "user" ? "msg-row msg-row-user" : "msg-row msg-row-assistant"}
          >
            <div
              className={msg.role === "user" ? "msg-bubble msg-bubble-user" : "msg-bubble msg-bubble-assistant"}
              style={msg.role === "assistant" && msg.isError ? { borderColor: "var(--danger)", color: "var(--danger)" } : undefined}
            >
              {msg.text}
            </div>
            {msg.role === "assistant" && msg.reply ? (
              <div className="msg-citations">
                {msg.reply.citations.length > 0 ? (
                  <span>
                    Sources:{" "}
                    {msg.reply.citations.map((citation, index) => (
                      <span key={citation.sourceId}>
                        {index > 0 ? " · " : ""}
                        {citation.title}
                        {citation.approvedOn ? ` (${citation.approvedOn})` : ""}
                      </span>
                    ))}
                  </span>
                ) : null}
                {msg.reply.fallback ? (
                  <span style={{ color: "var(--warn)", display: "block" }}>
                    Commercial or case-specific requests are handled in writing by our Dhaka desk.
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>
        ))}

        {loading ? (
          <div className="msg-row msg-row-assistant">
            <div className="msg-bubble msg-bubble-assistant muted">Checking approved Rexyl information…</div>
          </div>
        ) : null}
      </div>

      <div className="chat-compose">
        <div className="pill-list" style={{ marginBottom: 12 }}>
          {suggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              className="prompt-chip"
              disabled={loading}
              onClick={() => void sendQuestion(suggestion)}
            >
              {suggestion}
            </button>
          ))}
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            void sendQuestion(question);
          }}
        >
          <label className="sr-only" htmlFor={inputId}>Ask Rexyl a question</label>
          <div className="row" style={{ flexWrap: "nowrap" }}>
            <input
              ref={inputRef}
              id={inputId}
              className="input"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Write a message about process, categories, materials or hours…"
              maxLength={600}
              aria-describedby={helpId}
              autoComplete="off"
              disabled={loading}
            />
            <button className="btn btn-dark" type="submit" disabled={loading}>
              {loading ? "Sending…" : "Send"}
            </button>
          </div>
          <div className="between" style={{ marginTop: 8 }}>
            <p id={helpId} className="hint" style={{ margin: 0 }}>
              No prices, MOQs, lead times or certifications are quoted here.
            </p>
            {turnsRemaining !== null ? (
              <span className="hint num">{turnsRemaining} left</span>
            ) : null}
          </div>
        </form>
      </div>
    </div>
  );
}
