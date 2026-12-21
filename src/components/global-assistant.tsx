"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { AssistantPanel } from "@/components/assistant-panel";
import { RexylMark } from "@/components/brand-logo";
import { site } from "@/content/site";

const HIDDEN_ROUTES: Array<(pathname: string) => boolean> = [
  (pathname) => pathname.startsWith("/desk"),
  (pathname) => pathname.startsWith("/staff"),
  (pathname) => pathname.startsWith("/customer"),
  (pathname) => pathname.startsWith("/login"),
  (pathname) => pathname.startsWith("/accept-invitation"),
  (pathname) => /^\/capabilities\/[^/]+/.test(pathname),
];

export function GlobalAssistant() {
  const pathname = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const launcherRef = useRef<HTMLButtonElement>(null);

  const hidden = HIDDEN_ROUTES.some((matches) => matches(pathname));

  const close = useCallback(() => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("rexyl:assistant-close"));
    }
    setOpen(false);
    launcherRef.current?.focus();
  }, []);

  const openPanel = useCallback(() => {
    setMounted(true);
    setOpen(true);
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [close, open]);

  if (hidden) return null;

  return (
    <>
      <button
        ref={launcherRef}
        type="button"
        className="ask-rexyl-launcher"
        aria-label={open ? "Close Ask Rexyl chat" : "Open Ask Rexyl chat"}
        aria-expanded={open}
        aria-controls="ask-rexyl-panel"
        onClick={() => (open ? close() : openPanel())}
      >
        <span className="ask-rexyl-launcher-mark" aria-hidden="true">
          <RexylMark size={17} />
        </span>
        <span className="ask-rexyl-launcher-copy">
          <strong>Ask Rexyl</strong>
        </span>
        <span className="ask-rexyl-launcher-dot" aria-hidden="true" />
      </button>
      <div
        id="ask-rexyl-panel"
        className={`ask-rexyl-window ${open ? "is-open" : "is-closing"}`}
        hidden={!mounted}
        aria-hidden={!open}
        inert={!open}
      >
        {mounted ? (
          <AssistantPanel suggestions={site.assistant.suggestions} source="global_widget" onClose={close} />
        ) : null}
      </div>
    </>
  );
}
