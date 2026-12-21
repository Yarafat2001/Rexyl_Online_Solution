"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from "react";
import Link from "next/link";
import type { AssistantReply } from "@/lib/assistant";
import { RexylMark } from "@/components/brand-logo";
import { trackEvent } from "@/components/analytics-ping";
import { site } from "@/content/site";

type ChatMessage =
  | { id: string; role: "assistant"; text: string; reply?: AssistantReply; isError?: boolean }
  | { id: string; role: "user"; text: string };

type SpeechRecognitionResultLike = { 0?: { transcript?: string } };
type SpeechRecognitionEventLike = {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
};
type SpeechRecognitionErrorLike = { error: string };
type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognition(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const speechWindow = window as typeof window & {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition ?? null;
}

function cancelBrowserSpeech() {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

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

function SpeakerIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="14" height="14" fill="none">
      <path d="M3.5 7.5v5h3l4 3.5V4L6.5 7.5h-3Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M13.2 7.2a4 4 0 0 1 0 5.6M15.4 4.9a7.2 7.2 0 0 1 0 10.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="14" height="14" fill="none">
      <rect x="5" y="5" width="10" height="10" rx="1.5" fill="currentColor" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="14" height="14" fill="none">
      <rect x="7" y="7" width="9" height="10" rx="1.8" stroke="currentColor" strokeWidth="1.5" />
      <path d="M13 7V5.2A1.2 1.2 0 0 0 11.8 4H5.2A1.2 1.2 0 0 0 4 5.2v8.1A1.2 1.2 0 0 0 5.2 14.5H7" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function MicIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" fill="none">
      <rect x="7.25" y="2.6" width="5.5" height="9.3" rx="2.75" stroke="currentColor" strokeWidth="1.7" />
      <path d="M4.6 9.6a5.4 5.4 0 0 0 10.8 0M10 15v2.4M7.2 17.4h5.6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function NewChatIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="17" height="17" fill="none">
      <path d="M16 10a6 6 0 1 1-1.8-4.3M16 3.6v3.2h-3.2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M10 7.2v5.6M7.2 10h5.6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function ExpandIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16" fill="none">
      <path d="M3 7V3h4M17 13v4h-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function RestoreIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16" fill="none">
      <path d="M7 3v4H3M13 17v-4h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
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
  expanded = false,
  onToggleExpand,
  onHeaderPointerDown,
  resizeHandle,
}: {
  suggestions: readonly string[];
  source?: string;
  onClose?: () => void;
  expanded?: boolean;
  onToggleExpand?: () => void;
  onHeaderPointerDown?: (event: ReactPointerEvent<HTMLElement>) => void;
  resizeHandle?: {
    dragging: boolean;
    onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => void;
    onKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>) => void;
  };
}) {
  const [question, setQuestion] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);
  const [loading, setLoading] = useState(false);
  const [openedTracked, setOpenedTracked] = useState(false);
  const [suggestedCategory, setSuggestedCategory] = useState<string | undefined>(undefined);
  const [turnsRemaining, setTurnsRemaining] = useState<number | null>(null);
  const [deskStatus, setDeskStatus] = useState<DeskStatus | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [voiceInputSupported, setVoiceInputSupported] = useState(false);
  const [voiceOutputSupported, setVoiceOutputSupported] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const inputId = useId();
  const helpId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const messageSeq = useRef(0);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const voiceBaseRef = useRef("");

  const nextId = (prefix: string) => {
    messageSeq.current += 1;
    return `${prefix}-${messageSeq.current}`;
  };

  useEffect(() => {
    const thread = threadRef.current;
    if (!thread) return;
    const hasUserMessage = messages.some((message) => message.role === "user");
    if (!hasUserMessage && !loading) return;
    if (loading) {
      thread.scrollTop = thread.scrollHeight;
      return;
    }
    const lastMessage = messages[messages.length - 1];
    if (!lastMessage || lastMessage.role !== "assistant") {
      thread.scrollTop = thread.scrollHeight;
      return;
    }
    const node = thread.querySelector<HTMLElement>(`[data-msg-id="${lastMessage.id}"]`);
    if (!node) {
      thread.scrollTop = thread.scrollHeight;
      return;
    }
    const threadRect = thread.getBoundingClientRect();
    const nodeRect = node.getBoundingClientRect();
    if (nodeRect.height > thread.clientHeight - 48) {
      thread.scrollTop = thread.scrollTop + (nodeRect.top - threadRect.top) - 12;
    } else {
      thread.scrollTop = thread.scrollHeight;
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

  useEffect(() => {
    setVoiceInputSupported(Boolean(getSpeechRecognition()));
    setVoiceOutputSupported(
      typeof window !== "undefined" &&
        "speechSynthesis" in window &&
        typeof window.SpeechSynthesisUtterance === "function",
    );

    function handleCloseSignal() {
      cancelBrowserSpeech();
      setSpeakingId(null);
      const recognition = recognitionRef.current;
      if (recognition) {
        recognition.onresult = null;
        recognition.onerror = null;
        recognition.onend = null;
        recognition.abort();
        recognitionRef.current = null;
      }
      setListening(false);
      setVoiceNotice(null);
    }

    window.addEventListener("rexyl:assistant-close", handleCloseSignal);
    return () => {
      window.removeEventListener("rexyl:assistant-close", handleCloseSignal);
      const recognition = recognitionRef.current;
      if (recognition) {
        recognition.onresult = null;
        recognition.onerror = null;
        recognition.onend = null;
        recognition.abort();
        recognitionRef.current = null;
      }
      cancelBrowserSpeech();
    };
  }, []);

  function stopSpeaking() {
    cancelBrowserSpeech();
    setSpeakingId(null);
  }

  function speakMessage(message: ChatMessage) {
    if (message.role !== "assistant" || !voiceOutputSupported) return;
    if (speakingId === message.id) {
      stopSpeaking();
      return;
    }
    stopSpeaking();
    setVoiceNotice(null);
    try {
      const utterance = new window.SpeechSynthesisUtterance(message.text);
      utterance.lang = "en-US";
      utterance.rate = 1;
      utterance.pitch = 1;
      const englishVoice = window.speechSynthesis
        .getVoices()
        .find((voice) => /^en([-_]|$)/i.test(voice.lang));
      if (englishVoice) utterance.voice = englishVoice;
      utterance.onend = () => setSpeakingId((current) => (current === message.id ? null : current));
      utterance.onerror = () => setSpeakingId((current) => (current === message.id ? null : current));
      setSpeakingId(message.id);
      window.speechSynthesis.speak(utterance);
    } catch {
      setSpeakingId(null);
      setVoiceNotice("Voice playback could not start in this browser. You can still read the answer on screen.");
    }
  }

  function toggleListening() {
    setVoiceNotice(null);
    if (listening) {
      recognitionRef.current?.stop();
      return;
    }
    const Recognition = getSpeechRecognition();
    if (!Recognition) {
      setVoiceNotice("Voice input is not supported in this browser.");
      return;
    }
    stopSpeaking();
    const recognition = new Recognition();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = "en-US";
    voiceBaseRef.current = question.trim() ? `${question.trim()} ` : "";
    recognition.onresult = (event) => {
      let transcript = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const text = event.results[index]?.[0]?.transcript;
        if (text) transcript += text;
      }
      if (transcript) {
        setQuestion(`${voiceBaseRef.current}${transcript}`.slice(0, 600).trimStart());
      }
    };
    recognition.onerror = (event) => {
      if (event.error === "aborted") return;
      setVoiceNotice(
        event.error === "not-allowed" || event.error === "service-not-allowed"
          ? "Microphone access was blocked. Allow microphone permission and try again."
          : event.error === "no-speech"
            ? "No speech was detected. Try again."
            : event.error === "audio-capture"
              ? "No microphone was found."
              : "Voice input stopped unexpectedly. You can type your question instead.",
      );
    };
    recognition.onend = () => {
      if (recognitionRef.current === recognition) recognitionRef.current = null;
      setListening(false);
      inputRef.current?.focus();
    };
    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
    } catch {
      recognitionRef.current = null;
      setVoiceNotice("Voice input could not start. You can type your question instead.");
    }
  }

  function resetConversation() {
    stopSpeaking();
    const recognition = recognitionRef.current;
    if (recognition) {
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      recognition.abort();
      recognitionRef.current = null;
    }
    setListening(false);
    setVoiceNotice(null);
    setQuestion("");
    setSessionId(null);
    setMessages([WELCOME_MESSAGE]);
    setTurnsRemaining(null);
    setSuggestedCategory(undefined);
    setCopiedId(null);
    setLoading(false);
    if (threadRef.current) threadRef.current.scrollTop = 0;
    inputRef.current?.focus();
  }

  async function copyAnswer(message: ChatMessage) {
    try {
      await navigator.clipboard.writeText(message.text);
      setCopiedId(message.id);
      window.setTimeout(() => setCopiedId((current) => (current === message.id ? null : current)), 1800);
    } catch {
      setCopiedId(null);
    }
  }

  async function sendQuestion(raw: string) {
    if (loading) return;
    const trimmed = raw.trim();
    if (trimmed.length < 3) {
      setMessages((prev) => [
        ...prev,
        {
          id: nextId("err"),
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

    const recognition = recognitionRef.current;
    if (recognition) {
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      recognition.abort();
      recognitionRef.current = null;
    }
    setListening(false);
    stopSpeaking();
    setVoiceNotice(null);
    setCopiedId(null);

    const userMsg: ChatMessage = { id: nextId("u"), role: "user", text: trimmed };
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
            id: nextId("a-err"),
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
          id: nextId("a"),
          role: "assistant",
          text: data.answer,
          reply: data,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: nextId("a-err"),
          role: "assistant",
          text: "The assistant could not reach the server. You can still start a sourcing brief directly.",
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function handleClose() {
    cancelBrowserSpeech();
    setSpeakingId(null);
    const recognition = recognitionRef.current;
    if (recognition) {
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      recognition.abort();
      recognitionRef.current = null;
    }
    setListening(false);
    setVoiceNotice(null);
    onClose?.();
  }

  const hasConversation = messages.some((message) => message.role === "user");
  const askedQuestions = new Set(
    messages.filter((message) => message.role === "user").map((message) => message.text),
  );
  const remainingSuggestions = suggestions.filter((suggestion) => !askedQuestions.has(suggestion));

  return (
    <div
      className={`ask-panel${resizeHandle?.dragging ? " is-resizing" : ""}`}
      role="region"
      aria-label="Ask Rexyl message assistant"
    >
      <header
        className={`ask-panel-head${onHeaderPointerDown ? " is-draggable" : ""}`}
        onPointerDown={onHeaderPointerDown}
        title={onHeaderPointerDown ? "Drag to move chat window" : undefined}
      >
        {onHeaderPointerDown ? (
          <span className="ask-panel-grip" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
        ) : null}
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
          {onToggleExpand ? (
            <button
              type="button"
              className="ask-panel-expand"
              onClick={onToggleExpand}
              aria-label={expanded ? "Restore chat window" : "Expand chat"}
              aria-pressed={expanded}
              title={expanded ? "Restore chat size" : "Expand chat to fill the screen"}
            >
              {expanded ? <RestoreIcon /> : <ExpandIcon />}
            </button>
          ) : null}
          {hasConversation ? (
            <button
              type="button"
              className="ask-panel-new"
              onClick={resetConversation}
              aria-label="Start a new conversation"
              title="New conversation"
            >
              <NewChatIcon />
            </button>
          ) : null}
          {onClose ? (
            <button type="button" className="ask-panel-close" onClick={handleClose} aria-label="Close chat">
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

      <div
        ref={threadRef}
        className={`ask-thread${!hasConversation ? " is-empty" : ""}`}
        role="log"
        aria-live="polite"
        aria-relevant="additions"
      >
        {messages.map((msg) => {
          if (msg.role === "assistant" && msg.id === "welcome" && !hasConversation) {
            return (
              <div key={msg.id} className="ask-welcome">
                <span className="ask-welcome-mark" aria-hidden="true">
                  <RexylMark size={26} />
                </span>
                <div className="ask-welcome-copy">
                  <p className="ask-welcome-kicker">Grounded sourcing assistant</p>
                  <h3>How can I help with your sourcing question?</h3>
                  <p className="ask-welcome-text">{msg.text}</p>
                  <ul className="ask-welcome-points">
                    <li>
                      <CheckIcon /> Answers from approved Rexyl documentation
                    </li>
                    <li>
                      <CheckIcon /> Sources shown with every answer
                    </li>
                    <li>
                      <CheckIcon /> Handoff to a written brief when needed
                    </li>
                  </ul>
                </div>
              </div>
            );
          }

          return (
            <div
              key={msg.id}
              data-msg-id={msg.id}
              className={`ask-msg ${msg.role === "user" ? "is-user" : "is-assistant"}`}
            >
              {msg.role === "assistant" ? (
                <span className="ask-avatar" aria-hidden="true">
                  <RexylMark size={15} />
                </span>
              ) : null}
              <div className={`ask-bubble${msg.role === "assistant" && msg.isError ? " is-error" : ""}`}>
                <p className="ask-text">{msg.text}</p>
                {msg.role === "assistant" && msg.reply ? (
                  <>
                    <div className="ask-answer-tools">
                      <button
                        type="button"
                        className={copiedId === msg.id ? "is-done" : undefined}
                        onClick={() => void copyAnswer(msg)}
                        aria-label={copiedId === msg.id ? "Answer copied" : "Copy answer"}
                        title={copiedId === msg.id ? "Copied" : "Copy answer"}
                      >
                        <CopyIcon />
                        <span>{copiedId === msg.id ? "Copied" : "Copy"}</span>
                      </button>
                      <button
                        type="button"
                        className={speakingId === msg.id ? "is-speaking" : undefined}
                        onClick={() => speakMessage(msg)}
                        disabled={!voiceOutputSupported}
                        aria-pressed={speakingId === msg.id}
                        aria-label={speakingId === msg.id ? "Stop saying this answer" : "Say this answer aloud"}
                        title={
                          voiceOutputSupported
                            ? speakingId === msg.id
                              ? "Stop reading aloud"
                              : "Listen to this answer"
                            : "Voice playback is not supported in this browser"
                        }
                      >
                        {speakingId === msg.id ? <StopIcon /> : <SpeakerIcon />}
                        <span>{speakingId === msg.id ? "Stop" : "Listen"}</span>
                      </button>
                      {speakingId === msg.id ? (
                        <span className="ask-speaking" role="status">
                          Speaking…
                        </span>
                      ) : null}
                    </div>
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
          );
        })}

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
      ) : remainingSuggestions.length > 0 && !loading ? (
        <div className="ask-prompts ask-prompts-followup">
          <p>More to explore</p>
          <div className="ask-followup-list">
            {remainingSuggestions.slice(0, 3).map((suggestion) => (
              <button
                key={suggestion}
                type="button"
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
          placeholder="Ask about sourcing or DPP…"
          maxLength={600}
          aria-describedby={helpId}
          autoComplete="off"
          disabled={loading}
        />
        <button
          type="button"
          className={`ask-mic${listening ? " is-listening" : ""}`}
          onClick={toggleListening}
          disabled={loading || !voiceInputSupported}
          aria-pressed={listening}
          aria-label={listening ? "Stop listening" : "Listen and dictate a question"}
          title={
            voiceInputSupported
              ? listening
                ? "Stop listening"
                : "Ask your question by voice"
              : "Voice input is not supported in this browser"
          }
        >
          {listening ? <StopIcon /> : <MicIcon />}
        </button>
        <button type="submit" disabled={loading} aria-label={loading ? "Sending message" : "Send message"}>
          <SendIcon />
        </button>
      </form>

      <footer className="ask-panel-foot" id={helpId}>
        <span role="status" aria-live="polite">
          {listening ? "Listening… speak your question." : (voiceNotice ?? "Approved knowledge only · no prices, MOQs or lead times")}
        </span>
        {turnsRemaining !== null ? <span className="ask-turns">{turnsRemaining} turns left</span> : null}
      </footer>

      {resizeHandle ? (
        <button
          type="button"
          className={`ask-panel-resize${resizeHandle.dragging ? " is-dragging" : ""}`}
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize chat height. Drag, or use the arrow keys."
          title="Drag to resize · arrow keys also work"
          onPointerDown={resizeHandle.onPointerDown}
          onKeyDown={resizeHandle.onKeyDown}
        >
          <span aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
