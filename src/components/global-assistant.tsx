"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from "react";
import { usePathname } from "next/navigation";
import { AssistantPanel } from "@/components/assistant-panel";
import { RexylMark } from "@/components/brand-logo";
import { site } from "@/content/site";

const HIDDEN_ROUTES: Array<(pathname: string) => boolean> = [
  (pathname) => pathname.startsWith("/admin"),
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
const MAX_EXPANDED_WIDTH = 1120;
const VIEWPORT_MARGIN = 16;
const LAUNCHER_CLEARANCE = 84;
const EXPANDED_MARGIN = 16;
const LAUNCHER_STORAGE_KEY = "rexyl-assistant-launcher:v1";

type FloatingGeometry = {
  left: number;
  top: number;
  width: number;
  height: number;
};

type LauncherPosition = {
  left: number;
  top: number;
};

function clampLauncherPosition(position: LauncherPosition, width: number, height: number): LauncherPosition {
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  return {
    left: Math.min(Math.max(position.left, 8), Math.max(8, viewportWidth - width - 8)),
    top: Math.min(Math.max(position.top, 8), Math.max(8, viewportHeight - height - 8)),
  };
}

function loadLauncherPosition(): LauncherPosition | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LAUNCHER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LauncherPosition>;
    if (!Number.isFinite(parsed.left) || !Number.isFinite(parsed.top)) return null;
    return { left: Number(parsed.left), top: Number(parsed.top) };
  } catch {
    return null;
  }
}

function saveLauncherPosition(position: LauncherPosition) {
  try {
    window.localStorage.setItem(LAUNCHER_STORAGE_KEY, JSON.stringify(position));
  } catch {
    // Storage can be unavailable; dragging still works for this visit.
  }
}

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
  const [docked, setDocked] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [resizing, setResizing] = useState(false);
  const [launcherPosition, setLauncherPosition] = useState<LauncherPosition | null>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const restoreGeometryRef = useRef<FloatingGeometry | null>(null);
  const launcherDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originLeft: number;
    originTop: number;
    width: number;
    height: number;
    moved: boolean;
  } | null>(null);
  const launcherMovedRef = useRef(false);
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
      if (mobile) {
        setDocked(false);
      } else {
        setGeometry((current) => current ?? getDefaultGeometry());
      }
    }
    setMounted(true);
    setOpen(true);
  }, []);

  useEffect(() => {
    setOpen(false);
    setExpanded(false);
    setDocked(false);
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
        setDocked(false);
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
    setLauncherPosition(loadLauncherPosition());
    function onWindowResize() {
      if (!window.matchMedia(MOBILE_QUERY).matches) {
        setGeometry((current) => (current ? clampGeometry(current) : current));
      }
      setLauncherPosition((current) => {
        if (!current) return current;
        const rect = launcherRef.current?.getBoundingClientRect();
        return clampLauncherPosition(current, rect?.width ?? 150, rect?.height ?? 46);
      });
    }
    window.addEventListener("resize", onWindowResize);
    return () => window.removeEventListener("resize", onWindowResize);
  }, []);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (expanded && !isMobile && !docked) {
        restoreExpanded();
        return;
      }
      close();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [close, docked, expanded, isMobile, open]);

  useEffect(() => {
    if (!open || (!isMobile && !expanded)) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open, isMobile, expanded]);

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

  useEffect(() => {
    function onPointerMove(event: PointerEvent) {
      const start = launcherDragRef.current;
      if (!start || event.pointerId !== start.pointerId) return;
      const dx = event.clientX - start.startX;
      const dy = event.clientY - start.startY;
      if (!start.moved && Math.abs(dx) + Math.abs(dy) < 5) return;
      start.moved = true;
      const next = clampLauncherPosition(
        { left: start.originLeft + dx, top: start.originTop + dy },
        start.width,
        start.height,
      );
      setLauncherPosition(next);
    }
    function finishDrag(event: PointerEvent) {
      const start = launcherDragRef.current;
      if (!start || event.pointerId !== start.pointerId) return;
      launcherDragRef.current = null;
      if (start.moved) {
        launcherMovedRef.current = true;
        window.setTimeout(() => {
          launcherMovedRef.current = false;
        }, 320);
        const rect = launcherRef.current?.getBoundingClientRect();
        if (rect) saveLauncherPosition({ left: rect.left, top: rect.top });
      }
    }
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", finishDrag);
    window.addEventListener("pointercancel", finishDrag);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", finishDrag);
      window.removeEventListener("pointercancel", finishDrag);
    };
  }, []);

  function handleLauncherPointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    if (isMobile) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    launcherDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originLeft: rect.left,
      originTop: rect.top,
      width: rect.width,
      height: rect.height,
      moved: false,
    };
  }

  function restoreExpanded() {
    if (!expanded) return;
    const restore = restoreGeometryRef.current;
    restoreGeometryRef.current = null;
    setExpanded(false);
    if (restore) setGeometry(clampGeometry(restore));
  }

  function toggleDock() {
    if (isMobile) return;
    if (!docked && expanded) {
      restoreGeometryRef.current = null;
      setExpanded(false);
    }
    setDragging(false);
    setResizing(false);
    moveRef.current = null;
    resizeRef.current = null;
    if (!docked) {
      setDocked(true);
    } else {
      setDocked(false);
      setGeometry((current) => (current ? clampGeometry(current) : getDefaultGeometry()));
    }
  }

  function handleHeaderPointerDown(event: ReactPointerEvent<HTMLElement>) {
    if (isMobile || docked || !geometry) return;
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
    if (isMobile || docked || !geometry) return;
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
    if (isMobile || docked || !geometry) return;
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
    if (isMobile) return;
    if (expanded) {
      restoreExpanded();
      return;
    }
    const current = geometry ?? getDefaultGeometry();
    if (!geometry) setGeometry(current);
    if (docked) setDocked(false);
    restoreGeometryRef.current = current;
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

  const customGeometry = geometry && !isMobile && !docked ? geometry : null;
  const launcherStyle = launcherPosition && !isMobile
    ? { left: launcherPosition.left, top: launcherPosition.top, right: "auto", bottom: "auto" }
    : undefined;

  return (
    <>
      <button
        ref={launcherRef}
        type="button"
        className={`ask-rexyl-launcher${launcherPosition ? " has-position" : ""}`}
        aria-label={open ? "Close Ask Rexyl chat" : "Open Ask Rexyl chat"}
        aria-expanded={open}
        aria-controls="ask-rexyl-panel"
        style={launcherStyle}
        onPointerDown={handleLauncherPointerDown}
        onClick={() => {
          if (launcherMovedRef.current) {
            launcherMovedRef.current = false;
            return;
          }
          if (open) close();
          else openPanel();
        }}
      >
        <span className="ask-rexyl-launcher-mark" aria-hidden="true">
          <RexylMark size={16} />
        </span>
        <span className="ask-rexyl-launcher-copy">
          <strong>Ask Rexyl</strong>
        </span>
        <span className="ask-rexyl-launcher-dot" aria-hidden="true" />
        <span className="ask-rexyl-launcher-grip" aria-hidden="true" title="Drag to move">
          <i />
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>
      </button>
      {open && expanded && !isMobile && !docked ? (
        <div className="ask-rexyl-backdrop" aria-hidden="true" onClick={restoreExpanded} />
      ) : null}
      <div
        id="ask-rexyl-panel"
        className={`ask-rexyl-window ${open ? "is-open" : "is-closing"}${
          customGeometry ? " has-geometry" : ""
        }${expanded ? " is-expanded" : ""}${docked ? " is-docked" : ""}${
          dragging ? " is-dragging" : ""
        }${resizing ? " is-resizing" : ""}`}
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
            docked={docked}
            onToggleExpand={isMobile ? undefined : toggleExpanded}
            onToggleDock={isMobile ? undefined : toggleDock}
            onHeaderPointerDown={isMobile || docked ? undefined : handleHeaderPointerDown}
            resizeHandle={
              isMobile || docked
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
