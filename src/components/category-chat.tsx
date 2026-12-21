"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from "react";
import Link from "next/link";
import type { AssistantReply } from "@/lib/assistant";
import { RexylMark } from "@/components/brand-logo";
import { trackEvent } from "@/components/analytics-ping";
import { site } from "@/content/site";

type ChatMessage =
  | { id: string; role: "assistant"; text: string; reply?: AssistantReply; isError?: boolean }
  | { id: string; role: "user"; text: string };

const MIN_HEIGHT = 380;
const MAX_HEIGHT = 980;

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

function MicIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" fill="none">
      <rect x="7.25" y="2.6" width="5.5" height="9.3" rx="2.75" stroke="currentColor" strokeWidth="1.7" />
      <path d="M4.6 9.6a5.4 5.4 0 0 0 10.8 0M10 15v2.4M7.2 17.4h5.6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function formatApprovedOn(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

function clampHeight(value: number) {
  const viewportCap = typeof window === "undefined" ? MAX_HEIGHT : Math.max(MIN_HEIGHT, window.innerHeight - 128);
  return Math.round(Math.min(Math.max(value, MIN_HEIGHT), Math.min(MAX_HEIGHT, viewportCap)));
}

export function CategoryChat({
  categoryName,
  categoryCode,
  categorySlug,
  prompts,
  briefHref,
}: {
  categoryName: string;
  categoryCode: string;
  categorySlug: string;
  prompts: readonly string[];
  briefHref: string;
}) {
  const welcome: ChatMessage = {
    id: "welcome",
    role: "assistant",
    text: `Ask me about ${categoryName.toLowerCase()} sourcing, Rexyl's six-step process, imported materials or how a brief is handled. I answer from approved Rexyl documentation only. For pricing, MOQ, lead times or factory capability, start a brief so a named coordinator replies in writing.`,
  };

  const [question, setQuestion] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([welcome]);
  const [loading, setLoading] = useState(false);
  const [turnsRemaining, setTurnsRemaining] = useState<number | null>(null);
  const [height, setHeight] = useState<number | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [mobileFullscreen, setMobileFullscreen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [voiceInputSupported, setVoiceInputSupported] = useState(false);
  const [voiceOutputSupported, setVoiceOutputSupported] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

  const inputId = useId();
  const helpId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const expandButtonRef = useRef<HTMLButtonElement>(null);
  const dragStart = useRef<{ y: number; height: number } | null>(null);
  const messageSeq = useRef(0);
  const tracked = useRef(false);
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
    if (!hasUserMessage && !loading) {
      thread.scrollTop = 0;
      return;
    }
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
    const media = window.matchMedia("(max-width: 680px)");
    function updateViewportMode() {
      const mobile = media.matches;
      setIsMobile(mobile);
      if (!mobile) setMobileFullscreen(false);
    }
    updateViewportMode();
    media.addEventListener("change", updateViewportMode);
    return () => media.removeEventListener("change", updateViewportMode);
  }, []);

  useEffect(() => {
    if (!mobileFullscreen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileFullscreen(false);
        expandButtonRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileFullscreen]);

  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(`rexyl-category-chat-height:${categorySlug}`);
      if (saved) {
        const parsed = Number.parseInt(saved, 10);
        if (Number.isFinite(parsed)) setHeight(clampHeight(parsed));
      }
    } catch {
      /* sessionStorage may be unavailable; the default height still works. */
    }
  }, [categorySlug]);

  useEffect(() => {
    if (height === null) return;
    try {
      window.sessionStorage.setItem(`rexyl-category-chat-height:${categorySlug}`, String(height));
    } catch {
      /* Ignore storage failures. */
    }
  }, [categorySlug, height]);

  useEffect(() => {
    if (height === null) return;
    function onWindowResize() {
      setHeight((current) => (current === null ? current : clampHeight(current)));
    }
    window.addEventListener("resize", onWindowResize);
    return () => window.removeEventListener("resize", onWindowResize);
  }, [height]);

  useEffect(() => {
    setVoiceInputSupported(Boolean(getSpeechRecognition()));
    setVoiceOutputSupported(
      typeof window !== "undefined" &&
        "speechSynthesis" in window &&
        typeof window.SpeechSynthesisUtterance === "function",
    );
    return () => {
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

  const sendQuestion = useCallback(async (raw: string) => {
    const trimmed = raw.trim();
    if (trimmed.length < 3) {
      setMessages((prev) => [
        ...prev,
        {
          id: nextId("err"),
          role: "assistant",
          text: "Please enter at least a few words so I can check Rexyl's approved documentation.",
          isError: true,
        },
      ]);
      inputRef.current?.focus();
      return;
    }

    if (isMobile) setMobileFullscreen(true);

    if (!tracked.current) {
      tracked.current = true;
      trackEvent("ai_assistant_open", { source: `category_page:${categorySlug}` });
    }

    recognitionRef.current?.stop();
    setVoiceNotice(null);
    cancelBrowserSpeech();
    setSpeakingId(null);
    setMessages((prev) => [...prev, { id: nextId("u"), role: "user", text: trimmed }]);
    setQuestion("");
    setLoading(true);

    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          question: trimmed,
          sessionId: sessionId ?? undefined,
          source: "category_page",
          category: categoryCode,
          categorySlug,
        }),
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
      setMessages((prev) => [
        ...prev,
        { id: nextId("a"), role: "assistant", text: data.answer, reply: data },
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
  }, [categoryCode, categorySlug, isMobile, sessionId]);

  function toggleExpanded() {
    if (isMobile) {
      setMobileFullscreen((current) => !current);
      return;
    }
    const next = !expanded;
    setExpanded(next);
    setHeight(next ? clampHeight(window.innerHeight - 128) : null);
  }

  function beginResize(event: ReactPointerEvent<HTMLButtonElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const panelHeight = panelRef.current?.getBoundingClientRect().height;
    if (!panelHeight) return;
    dragStart.current = { y: event.clientY, height: panelHeight };
    setDragging(true);
    setExpanded(false);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function resizeMove(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!dragStart.current) return;
    const next = clampHeight(dragStart.current.height + (dragStart.current.y - event.clientY));
    setHeight(next);
  }

  function endResize(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!dragStart.current) return;
    setDragging(false);
    dragStart.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function resizeWithKeyboard(event: ReactKeyboardEvent<HTMLButtonElement>) {
    const current = panelRef.current?.getBoundingClientRect().height ?? MIN_HEIGHT;
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      setExpanded(false);
      setHeight(clampHeight(current + (event.key === "ArrowUp" ? 48 : -48)));
    } else if (event.key === "Home") {
      event.preventDefault();
      setExpanded(false);
      setHeight(MIN_HEIGHT);
    } else if (event.key === "End") {
      event.preventDefault();
      setExpanded(false);
      setHeight(clampHeight(window.innerHeight - 128));
    }
  }

  const hasConversation = messages.some((message) => message.role === "user");

  return (
    <div
      ref={panelRef}
      className={`category-chat${dragging ? " is-dragging" : ""}${expanded ? " is-expanded" : ""}${
        mobileFullscreen ? " is-fullscreen" : ""
      }`}
      role={mobileFullscreen ? "dialog" : undefined}
      aria-modal={mobileFullscreen ? true : undefined}
      aria-label={mobileFullscreen ? `Ask Rexyl chat about ${categoryName}` : undefined}
      style={height && !mobileFullscreen ? { height: `${height}px` } : undefined}
    >
      <div className="category-chat-head">
        <div className="category-chat-identity">
          <span className="category-chat-mark" aria-hidden="true">
            <RexylMark size={22} />
          </span>
          <div>
            <strong>ASK Rexyl · {categoryName}</strong>
            <small>
              <span className="category-chat-live" aria-hidden="true" />
              Approved Rexyl knowledge only
            </small>
          </div>
        </div>
        <div className="category-chat-head-actions">
          <Link href={briefHref} className="btn btn-primary btn-sm category-chat-brief">
            Start a brief
          </Link>
          <button
            ref={expandButtonRef}
            type="button"
            className="category-chat-icon"
            onClick={toggleExpanded}
            aria-label={
              isMobile
                ? mobileFullscreen
                  ? "Close full-screen chat"
                  : "Open full-screen chat"
                : expanded
                  ? "Restore chat height"
                  : "Expand chat height"
            }
            aria-pressed={isMobile ? mobileFullscreen : expanded}
            title={
              isMobile
                ? mobileFullscreen
                  ? "Close full-screen chat"
                  : "Open full-screen chat"
                : expanded
                  ? "Restore chat height"
                  : "Expand chat height"
            }
          >
            {mobileFullscreen || (!isMobile && expanded) ? (
              <svg aria-hidden="true" viewBox="0 0 20 20" width="17" height="17" fill="none">
                <path d="M7 3v4H3M13 17v-4h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            ) : (
              <svg aria-hidden="true" viewBox="0 0 20 20" width="17" height="17" fill="none">
                <path d="M3 7V3h4M17 13v4h-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </button>
        </div>
      </div>

      <div
        ref={threadRef}
        className="category-chat-thread"
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        aria-label={`Conversation about ${categoryName}`}
      >
        {messages.map((message) => (
          <div
            key={message.id}
            data-msg-id={message.id}
            className={`category-chat-msg ${message.role === "user" ? "is-user" : "is-assistant"}`}
          >
            {message.role === "assistant" ? (
              <span className="category-chat-avatar" aria-hidden="true">
                <RexylMark size={16} />
              </span>
            ) : null}
            <div className={`category-chat-bubble${message.role === "assistant" && message.isError ? " is-error" : ""}`}>
              <div className="category-chat-text">{message.text}</div>
              {message.role === "assistant" && !message.isError ? (
                <div className="category-chat-tools">
                  <button
                    type="button"
                    className={`category-chat-say${speakingId === message.id ? " is-speaking" : ""}`}
                    onClick={() => speakMessage(message)}
                    disabled={!voiceOutputSupported}
                    aria-pressed={speakingId === message.id}
                    aria-label={speakingId === message.id ? "Stop saying this answer" : "Say this answer aloud"}
                    title={
                      voiceOutputSupported
                        ? speakingId === message.id
                          ? "Stop reading aloud"
                          : "Listen to this answer read aloud"
                        : "Voice playback is not supported in this browser"
                    }
                  >
                    {speakingId === message.id ? <StopIcon /> : <SpeakerIcon />}
                    <span>{speakingId === message.id ? "Stop" : "Say"}</span>
                  </button>
                  {speakingId === message.id ? (
                    <span className="category-chat-speaking" role="status">
                      Speaking…
                    </span>
                  ) : null}
                </div>
              ) : null}
              {message.role === "assistant" && message.reply ? (
                <div className="category-chat-meta">
                  {message.reply.citations.length > 0 ? (
                    <p>
                      <span>Sources</span>{" "}
                      {message.reply.citations.map((citation, index) => (
                        <span key={citation.sourceId}>
                          {index > 0 ? " · " : ""}
                          {citation.title}
                          {citation.approvedOn ? ` · approved ${formatApprovedOn(citation.approvedOn)}` : ""}
                        </span>
                      ))}
                    </p>
                  ) : null}
                  {message.reply.fallback ? (
                    <p className="category-chat-fallback">Commercial terms are confirmed in writing by our Dhaka desk.</p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        ))}

        {loading ? (
          <div className="category-chat-msg is-assistant">
            <span className="category-chat-avatar" aria-hidden="true">
              <RexylMark size={16} />
            </span>
            <div className="category-chat-bubble category-chat-typing" aria-label="Checking approved Rexyl knowledge">
              <span />
              <span />
              <span />
            </div>
          </div>
        ) : null}
      </div>

      {!hasConversation ? (
        <div className="category-chat-prompts">
          <p>Try asking</p>
          <div>
            {prompts.map((prompt) => (
              <button key={prompt} type="button" disabled={loading} onClick={() => void sendQuestion(prompt)}>
                {prompt}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <form
        className="category-chat-composer"
        onSubmit={(event) => {
          event.preventDefault();
          void sendQuestion(question);
        }}
      >
        <label className="sr-only" htmlFor={inputId}>
          Ask about {categoryName}
        </label>
        <input
          ref={inputRef}
          id={inputId}
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          onFocus={() => {
            if (isMobile && !mobileFullscreen) setMobileFullscreen(true);
          }}
          placeholder={`Ask about ${categoryName.toLowerCase()}, sampling, materials or process…`}
          maxLength={600}
          autoComplete="off"
          aria-describedby={helpId}
          disabled={loading}
        />
        <button
          type="button"
          className={`category-chat-mic${listening ? " is-listening" : ""}`}
          onClick={toggleListening}
          disabled={loading || !voiceInputSupported}
          aria-pressed={listening}
          aria-label={listening ? "Stop listening" : "Listen and dictate a question"}
          title={
            voiceInputSupported
              ? listening
                ? "Stop listening"
                : "Listen — ask your question by voice"
              : "Voice input is not supported in this browser"
          }
        >
          {listening ? <StopIcon /> : <MicIcon />}
        </button>
        <button type="submit" disabled={loading || question.trim().length < 3} aria-label={loading ? "Sending message" : "Send message"}>
          <svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" fill="none">
            <path d="M3 10h13M11 4.5 16.5 10 11 15.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </form>

      <div className="category-chat-foot">
        <span id={helpId} role="status" aria-live="polite">
          {listening
            ? "Listening… speak your question."
            : (voiceNotice ?? "No prices, MOQs or lead times are quoted here.")}
        </span>
        {turnsRemaining !== null ? <span className="num">{turnsRemaining} turns left</span> : null}
      </div>

      <button
        type="button"
        className="category-chat-resize"
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize chat height. Drag, or use the arrow keys."
        title="Drag to resize · arrow keys also work"
        onPointerDown={beginResize}
        onPointerMove={resizeMove}
        onPointerUp={endResize}
        onPointerCancel={endResize}
        onKeyDown={resizeWithKeyboard}
      >
        <span aria-hidden="true" />
      </button>
    </div>
  );
}
