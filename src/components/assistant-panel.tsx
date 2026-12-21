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
  text:
    "I’m ASK Rexyl. I answer from approved Rexyl documentation only — sourcing categories, our six-step process, materials, markets, the Dhaka desk and our DPP readiness work. For pricing, MOQ, lead times or factory capability, start a brief and a named coordinator will reply in writing.",
};

const PROMPT_LABELS: Record<string, string> = {
  "What categories do you source?": "Sourcing categories",
  "What happens after I submit a brief?": "Brief follow-up",
  "Do you coordinate imported fabrics?": "Imported fabrics",
  "Where is your office and what are your hours?": "Office & hours",
  "What should apparel buyers know about Digital Product Passports?": "Digital Product Passports",
};

type DeskStatus = {
  open: boolean;
  time: string;
  label: string;
};

function getDhakaStatus(): DeskStatus {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const weekday = parts.find((part) => part.type === "weekday")?.value ?? "";
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? "0");
  const minutes = hour * 60 + minute;
  const workday = ["Sun", "Mon", "Tue", "Wed", "Thu"].includes(weekday);
  const open = workday && minutes >= 9 * 60 && minutes < 18 * 60;
  return {
    open,
    time: `${weekday} ${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")} Dhaka`,
    label: open ? "Dhaka desk open now" : "Dhaka desk closed · leave a brief",
  };
}

function CheckIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" width="12" height="12" fill="none">
      <path d="m3 8.2 3.1 3.1L13 4.6" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SendIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" fill="none">
      <path d="m3.2 3.4 13.6 6.6-13.6 6.6 2.1-6.6-2.1-6.6Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M5.3 10h11.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" fill="none">
      <path d="m5 5 10 10M15 5 5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function formatApprovedOn(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

export function AssistantPanel({
  suggestions,
  source = "global_widget",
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
  const [deskStatus, setDeskStatus] = useState<DeskStatus | null>(null);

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

  useEffect(() => {
    setDeskStatus(getDhakaStatus());
    const timer = window.setInterval(() => setDeskStatus(getDhakaStatus()), 60_000);
    return () => window.clearInterval(timer);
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
            text:
              "error" in data
                ? data.error.message
                : `The assistant is unavailable right now. You can start a brief or email ${site.email} or ${site.infoEmail}.`,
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

  const hasConversation = messages.some((message) => message.role === "user");

  return (
    <div className="ask-panel" role="region" aria-label="Ask Rexyl message assistant">
      <header className="ask-panel-head">
        <div className="ask-panel-id">
          <span className="ask-panel-mark" aria-hidden="true">
            <RexylMark size={22} />
          </span>
          <div>
            <strong>ASK Rexyl</strong>
            <span className="ask-panel-sub">
              <i aria-hidden="true" /> Approved sources
            </span>
          </div>
        </div>
        <div className="ask-panel-actions">
          <Link
            href={suggestedCategory ? `/brief?category=${suggestedCategory}` : "/brief"}
            className="ask-panel-brief"
          >
            Start a brief
          </Link>
          {onClose ? (
            <button type="button" className="ask-panel-close" onClick={onClose} aria-label="Close chat">
              <CloseIcon />
            </button>
          ) : null}
        </div>
      </header>

      <div className="ask-panel-live">
        <span className={`ask-live-dot${deskStatus?.open ? " is-open" : ""}`} aria-hidden="true" />
        <span>{deskStatus?.label ?? "Dhaka desk · Sun–Thu 09:00–18:00"}</span>
        {deskStatus ? <span className="ask-live-time">{deskStatus.time}</span> : null}
      </div>

      <div ref={threadRef} className="ask-thread" role="log" aria-live="polite" aria-relevant="additions">
        {messages.map((msg) => (
          <div key={msg.id} className={`ask-msg ${msg.role === "user" ? "is-user" : "is-assistant"}`}>
            {msg.role === "assistant" ? (
              <span className="ask-avatar" aria-hidden="true">
                <RexylMark size={15} />
              </span>
            ) : null}
            <div className={`ask-bubble${msg.role === "assistant" && msg.isError ? " is-error" : ""}`}>
              <p className="ask-text">{msg.text}</p>
              {msg.role === "assistant" && msg.reply ? (
                <>
                  {msg.reply.citations.length > 0 ? (
                    <div className="ask-sources">
                      <span className="ask-sources-label">
                        <CheckIcon /> Grounded in
                      </span>
                      <ul>
                        {msg.reply.citations.map((citation) => (
                          <li key={citation.sourceId}>
                            <strong>{citation.title}</strong>
                            {citation.approvedOn ? <span>Approved {formatApprovedOn(citation.approvedOn)}</span> : null}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {msg.reply.fallback ? (
                    <p className="ask-fallback">Commercial terms are confirmed in writing by our Dhaka desk.</p>
                  ) : null}
                  <div className="ask-msg-foot">
                    <span>{msg.reply.mode === "ai" ? "AI-assisted · cited" : "Retrieved from approved sources"}</span>
                    <span>
                      {msg.reply.citations.length} {msg.reply.citations.length === 1 ? "source" : "sources"}
                    </span>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        ))}

        {loading ? (
          <div className="ask-msg is-assistant">
            <span className="ask-avatar" aria-hidden="true">
              <RexylMark size={15} />
            </span>
            <div className="ask-bubble ask-typing" aria-label="Checking approved Rexyl knowledge">
              <span />
              <span />
              <span />
              <em>Retrieving approved sources…</em>
            </div>
          </div>
        ) : null}
      </div>

      {!hasConversation ? (
        <div className="ask-prompts">
          <p>Quick questions</p>
          <div>
            {suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                disabled={loading}
                aria-label={suggestion}
                title={suggestion}
                onClick={() => void sendQuestion(suggestion)}
              >
                <span>{PROMPT_LABELS[suggestion] ?? suggestion}</span>
                <svg aria-hidden="true" viewBox="0 0 16 16" width="11" height="11" fill="none">
                  <path d="M4.5 11.5 11.5 4.5m0 0h-5m5 0v5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <form
        className="ask-composer"
        onSubmit={(event) => {
          event.preventDefault();
          void sendQuestion(question);
        }}
      >
        <label className="sr-only" htmlFor={inputId}>
          Ask Rexyl a question
        </label>
        <input
          ref={inputRef}
          id={inputId}
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="Ask about sourcing, process or DPP…"
          maxLength={600}
          aria-describedby={helpId}
          autoComplete="off"
          disabled={loading}
        />
        <button type="submit" disabled={loading} aria-label={loading ? "Sending message" : "Send message"}>
          <SendIcon />
        </button>
      </form>

      <footer className="ask-panel-foot" id={helpId}>
        <span>Approved knowledge only · no prices, MOQs or lead times</span>
        {turnsRemaining !== null ? <span className="ask-turns">{turnsRemaining} turns left</span> : null}
      </footer>
    </div>
  );
}
