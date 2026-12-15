"use client";

import { useEffect, useRef, useState } from "react";
import { AssistantPanel } from "@/components/assistant-panel";
import { site } from "@/content/site";

export function FloatingMovableChat() {
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{ startX: number; startY: number; initialX: number; initialY: number }>({
    startX: 0,
    startY: 0,
    initialX: 0,
    initialY: 0,
  });

  const widgetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Initial bottom-right positioning in viewport coordinates
    if (!position && typeof window !== "undefined") {
      setPosition({
        x: window.innerWidth - Math.min(420, window.innerWidth - 32) - 20,
        y: window.innerHeight - 560 - 20,
      });
    }
  }, [position]);

  function handleMouseDown(e: React.MouseEvent) {
    if ((e.target as HTMLElement).closest("button") || (e.target as HTMLElement).closest("input")) {
      return; // Don't drag when interacting with buttons/inputs
    }
    setIsDragging(true);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      initialX: position?.x ?? window.innerWidth - 440,
      initialY: position?.y ?? window.innerHeight - 580,
    };
  }

  useEffect(() => {
    if (!isDragging) return;

    function handleMouseMove(e: MouseEvent) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      const newX = Math.max(10, Math.min(window.innerWidth - 380, dragRef.current.initialX + dx));
      const newY = Math.max(10, Math.min(window.innerHeight - 100, dragRef.current.initialY + dy));
      setPosition({ x: newX, y: newY });
    }

    function handleMouseUp() {
      setIsDragging(false);
    }

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isDragging]);

  return (
    <>
      {/* Floating Action Button at Bottom Right */}
      <button
        type="button"
        onClick={() => setIsOpen((o) => !o)}
        aria-label="Toggle Ask Rexyl movable assistant"
        style={{
          position: "fixed",
          right: 24,
          bottom: 24,
          zIndex: 9999,
          background: "var(--red)",
          color: "#fff",
          border: "2px solid #fff",
          borderRadius: 30,
          padding: "12px 20px",
          font: "700 12px Arial, sans-serif",
          letterSpacing: "0.1em",
          textTransform: "uppercase",
          cursor: "pointer",
          boxShadow: "0 10px 30px rgba(0, 0, 0, 0.35)",
          display: "flex",
          alignItems: "center",
          gap: 8,
          transition: "transform 200ms ease, background-color 200ms ease",
        }}
      >
        <span>💬 Ask Rexyl</span>
        <span style={{ background: "#fff", color: "var(--red)", borderRadius: "50%", width: 20, height: 20, display: "grid", placeItems: "center", fontSize: "11px" }}>
          {isOpen ? "✕" : "AI"}
        </span>
      </button>

      {/* Movable Chat Widget Container */}
      {isOpen && position ? (
        <div
          ref={widgetRef}
          style={{
            position: "fixed",
            left: position.x,
            top: position.y,
            width: "min(420px, calc(100vw - 32px))",
            zIndex: 10000,
            boxShadow: "0 20px 50px rgba(0,0,0,0.45)",
            border: "1px solid var(--line)",
            borderRadius: 4,
            background: "#fff",
            overflow: "hidden",
          }}
        >
          {/* Drag Handle Bar */}
          <div
            onMouseDown={handleMouseDown}
            style={{
              background: "var(--ink)",
              color: "#fff",
              padding: "8px 14px",
              cursor: "move",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              font: "700 11px Arial, sans-serif",
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              userSelect: "none",
            }}
          >
            <span>Ask Rexyl · Drag to Move ✥</span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              style={{
                background: "transparent",
                border: 0,
                color: "#fff",
                cursor: "pointer",
                fontWeight: 700,
                fontSize: "14px",
              }}
              aria-label="Close chat assistant"
            >
              ✕
            </button>
          </div>

          <AssistantPanel suggestions={site.assistant.suggestions} source="floating_movable_widget" />
        </div>
      ) : null}
    </>
  );
}
