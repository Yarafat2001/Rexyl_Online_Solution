"use client";

import { useState } from "react";

export function DismissibleNotice({
  message,
  tone = "ok",
  style,
}: {
  message: string;
  tone?: "ok" | "error";
  style?: React.CSSProperties;
}) {
  const [visible, setVisible] = useState(true);
  if (!visible) return null;
  return (
    <div
      className={tone === "error" ? "callout callout-danger" : "callout callout-ok"}
      role="status"
      style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, ...style }}
    >
      <p className="small" style={{ margin: 0 }}>{message}</p>
      <button
        type="button"
        onClick={() => setVisible(false)}
        aria-label="Dismiss notice"
        style={{ background: "none", border: "none", cursor: "pointer", fontSize: "1.1rem", lineHeight: 1, padding: 0, color: "inherit", opacity: 0.65 }}
      >
        ×
      </button>
    </div>
  );
}
