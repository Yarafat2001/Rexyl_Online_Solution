"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from "react";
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

const MOBILE_QUERY = "(max-width: 680px)";
const DEFAULT_WIDTH = 452;
const DEFAULT_HEIGHT = 610;
const MIN_WIDTH = 320;
const MIN_HEIGHT = 360;
const MAX_EXPANDED_WIDTH = 760;
const VIEWPORT_MARGIN = 16;
const LAUNCHER_CLEARANCE = 84;
const EXPANDED_MARGIN = 16;

type FloatingGeometry = {
  left: number;
  top: number;
  width: number;
  height: number;
};

function isMobileViewport() {
  if (typeof window === "undefined") return false;
  return window.matchMedia(MOBILE_QUERY).matches;
}

function getDefaultGeometry(): FloatingGeometry {
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const width = Math.min(DEFAULT_WIDTH, Math.max(MIN_WIDTH, viewportWidth - VIEWPORT_MARGIN * 2));
  const height = Math.min(
    DEFAULT_HEIGHT,
    Math.max(MIN_HEIGHT, viewportHeight - LAUNCHER_CLEARANCE - VIEWPORT_MARGIN),
  );
  return {
    left: Math.max(VIEWPORT_MARGIN, viewportWidth - width - 20),
    top: Math.max(VIEWPORT_MARGIN, viewportHeight - height - LAUNCHER_CLEARANCE),
    width,
    height,
  };
}

function clampGeometry(geometry: FloatingGeometry): FloatingGeometry {
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const maxWidth = Math.max(280, viewportWidth - VIEWPORT_MARGIN * 2);
  const maxHeight = Math.max(280, viewportHeight - VIEWPORT_MARGIN * 2);
  const width = Math.min(Math.max(geometry.width, Math.min(MIN_WIDTH, maxWidth)), maxWidth);
  const height = Math.min(Math.max(geometry.height, Math.min(MIN_HEIGHT, maxHeight)), maxHeight);
  const left = Math.min(
    Math.max(geometry.left, VIEWPORT_MARGIN),
    Math.max(VIEWPORT_MARGIN, viewportWidth - width - VIEWPORT_MARGIN),
  );
  const top = Math.min(
    Math.max(geometry.top, VIEWPORT_MARGIN),
    Math.max(VIEWPORT_MARGIN, viewportHeight - height - VIEWPORT_MARGIN),
  );
  return { left, top, width, height };
}

export function GlobalAssistant() {
  const pathname = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [geometry, setGeometry] = useState<FloatingGeometry | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [resizing, setResizing] = useState(false);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const restoreGeometryRef = useRef<FloatingGeometry | null>(null);
  const moveRef = useRef<{
    startX: number;
    startY: number;
    origin: FloatingGeometry;
  } | null>(null);
  const resizeRef = useRef<{
    startY: number;
    originHeight: number;
    top: number;
  } | null>(null);

  const hidden = HIDDEN_ROUTES.some((matches) => matches(pathname));

  const close = useCallback(() => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("rexyl:assistant-close"));
    }
    setOpen(false);
    setExpanded(false);
    setDragging(false);
    setResizing(false);
    moveRef.current = null;
    resizeRef.current = null;
    restoreGeometryRef.current = null;
    launcherRef.current?.focus();
  }, []);

  const openPanel = useCallback(() => {
    if (typeof window !== "undefined") {
      const mobile = isMobileViewport();
      setIsMobile(mobile);
      if (!mobile) {
        setGeometry((current) => current ?? getDefaultGeometry());
      }
    }
    setMounted(true);
    setOpen(true);
  }, []);

  useEffect(() => {
    setOpen(false);
    setExpanded(false);
    setDragging(false);
    setResizing(false);
    moveRef.current = null;
    resizeRef.current = null;
  }, [pathname]);

  useEffect(() => {
    const media = window.matchMedia(MOBILE_QUERY);
    function updateViewportMode() {
      const mobile = media.matches;
      setIsMobile(mobile);
      if (mobile) {
        setExpanded(false);
        setDragging(false);
        setResizing(false);
        moveRef.current = null;
        resizeRef.current = null;
      } else {
        setGeometry((current) => (current ? clampGeometry(current) : current));
      }
    }
    updateViewportMode();
    media.addEventListener("change", updateViewportMode);
    return () => media.removeEventListener("change", updateViewportMode);
  }, []);

  useEffect(() => {
    function onWindowResize() {
      if (window.matchMedia(MOBILE_QUERY).matches) return;
      setGeometry((current) => (current ? clampGeometry(current) : current));
    }
    window.addEventListener("resize", onWindowResize);
    return () => window.removeEventListener("resize", onWindowResize);
  }, []);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [close, open]);

  useEffect(() => {
    if (!open || !isMobile) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open, isMobile]);

  useEffect(() => {
    if (!dragging && !resizing) return;
    document.body.classList.add("ask-window-moving");
    return () => document.body.classList.remove("ask-window-moving");
  }, [dragging, resizing]);

  useEffect(() => {
    if (!dragging) return;
    function onPointerMove(event: PointerEvent) {
      const start = moveRef.current;
      if (!start) return;
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      const left = Math.min(
        Math.max(start.origin.left + (event.clientX - start.startX), VIEWPORT_MARGIN),
        Math.max(VIEWPORT_MARGIN, viewportWidth - start.origin.width - VIEWPORT_MARGIN),
      );
      const top = Math.min(
        Math.max(start.origin.top + (event.clientY - start.startY), VIEWPORT_MARGIN),
        Math.max(VIEWPORT_MARGIN, viewportHeight - start.origin.height - VIEWPORT_MARGIN),
      );
      setGeometry({ ...start.origin, left, top });
    }
    function onPointerEnd() {
      moveRef.current = null;
      setDragging(false);
    }
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerEnd);
    window.addEventListener("pointercancel", onPointerEnd);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerEnd);
      window.removeEventListener("pointercancel", onPointerEnd);
    };
  }, [dragging]);

  useEffect(() => {
    if (!resizing) return;
    function onPointerMove(event: PointerEvent) {
      const start = resizeRef.current;
      if (!start) return;
      const maxHeight = Math.max(
        Math.min(MIN_HEIGHT, window.innerHeight - VIEWPORT_MARGIN * 2),
        window.innerHeight - start.top - VIEWPORT_MARGIN,
      );
      const nextHeight = Math.min(
        Math.max(start.originHeight + (event.clientY - start.startY), Math.min(MIN_HEIGHT, maxHeight)),
        maxHeight,
      );
      setGeometry((current) => (current ? { ...current, height: Math.round(nextHeight) } : current));
    }
    function onPointerEnd() {
      resizeRef.current = null;
      setResizing(false);
    }
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerEnd);
    window.addEventListener("pointercancel", onPointerEnd);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerEnd);
      window.removeEventListener("pointercancel", onPointerEnd);
    };
  }, [resizing]);

  function handleHeaderPointerDown(event: ReactPointerEvent<HTMLElement>) {
    if (isMobile || !geometry) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest("button, a, input, textarea, select, [role='button']")) return;
    event.preventDefault();
    if (expanded) {
      restoreGeometryRef.current = null;
      setExpanded(false);
    }
    moveRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      origin: geometry,
    };
    setResizing(false);
    setDragging(true);
  }

  function handleResizePointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    if (isMobile || !geometry) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    if (expanded) {
      restoreGeometryRef.current = null;
      setExpanded(false);
    }
    resizeRef.current = {
      startY: event.clientY,
      originHeight: geometry.height,
      top: geometry.top,
    };
    setDragging(false);
    setResizing(true);
  }

  function handleResizeKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (isMobile || !geometry) return;
    if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    if (expanded) {
      restoreGeometryRef.current = null;
      setExpanded(false);
    }
    const maxHeight = Math.max(
      Math.min(MIN_HEIGHT, window.innerHeight - VIEWPORT_MARGIN * 2),
      window.innerHeight - geometry.top - VIEWPORT_MARGIN,
    );
    const minHeight = Math.min(MIN_HEIGHT, maxHeight);
    let nextHeight = geometry.height;
    if (event.key === "ArrowUp") nextHeight += 48;
    if (event.key === "ArrowDown") nextHeight -= 48;
    if (event.key === "Home") nextHeight = minHeight;
    if (event.key === "End") nextHeight = maxHeight;
    nextHeight = Math.min(Math.max(nextHeight, minHeight), maxHeight);
    setGeometry((current) => (current ? { ...current, height: Math.round(nextHeight) } : current));
  }

  function toggleExpanded() {
    if (isMobile || !geometry) return;
    if (expanded) {
      const restore = restoreGeometryRef.current;
      restoreGeometryRef.current = null;
      setExpanded(false);
      if (restore) setGeometry(clampGeometry(restore));
      return;
    }
    restoreGeometryRef.current = geometry;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const width = Math.min(MAX_EXPANDED_WIDTH, viewportWidth - EXPANDED_MARGIN * 2);
    const height = Math.max(
      Math.min(MIN_HEIGHT, viewportHeight - EXPANDED_MARGIN * 2),
      viewportHeight - EXPANDED_MARGIN * 2,
    );
    setExpanded(true);
    setGeometry({
      left: Math.max(EXPANDED_MARGIN, Math.round((viewportWidth - width) / 2)),
      top: EXPANDED_MARGIN,
      width,
      height,
    });
  }

  if (hidden) return null;

  const customGeometry = geometry && !isMobile ? geometry : null;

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
        className={`ask-rexyl-window ${open ? "is-open" : "is-closing"}${
          customGeometry ? " has-geometry" : ""
        }${dragging ? " is-dragging" : ""}${resizing ? " is-resizing" : ""}`}
        hidden={!mounted}
        aria-hidden={!open}
        inert={!open}
        style={
          customGeometry
            ? {
                left: customGeometry.left,
                top: customGeometry.top,
                width: customGeometry.width,
                height: customGeometry.height,
              }
            : undefined
        }
      >
        {mounted ? (
          <AssistantPanel
            suggestions={site.assistant.suggestions}
            source="global_widget"
            onClose={close}
            expanded={expanded}
            onToggleExpand={isMobile ? undefined : toggleExpanded}
            onHeaderPointerDown={isMobile ? undefined : handleHeaderPointerDown}
            resizeHandle={
              isMobile
                ? undefined
                : {
                    dragging: resizing,
                    onPointerDown: handleResizePointerDown,
                    onKeyDown: handleResizeKeyDown,
                  }
            }
          />
        ) : null}
      </div>
    </>
  );
}
