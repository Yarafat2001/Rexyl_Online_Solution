"use client";

import { useState } from "react";
import { site } from "@/content/site";

export function StatusActions({ token, canWithdraw }: { token: string; canWithdraw: boolean }) {
  const [state, setState] = useState<"idle" | "confirm" | "loading" | "done" | "error">("idle");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  if (!canWithdraw) return null;

  if (state === "done") {
    return (
      <div className="callout callout-ok" role="status">
        <strong style={{ display: "block", marginBottom: 4 }}>Brief withdrawn</strong>
        <p className="small" style={{ margin: 0 }}>
          Your brief is closed. If this was a mistake, email {site.email} or {site.infoEmail} and the team can reopen the conversation.
        </p>
      </div>
    );
  }

  async function withdraw() {
    setState("loading");
    setBusy(true);
    try {
      const response = await fetch(`/api/briefs/${encodeURIComponent(token)}/withdraw`, { method: "POST" });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
        setState("error");
        setBusy(false);
        setMessage(data?.error?.message ?? `The brief could not be withdrawn. Please email ${site.email} or ${site.infoEmail}.`);
        return;
      }
      setState("done");
    } catch {
      setState("error");
      setBusy(false);
      setMessage(`The brief could not be withdrawn. Please email ${site.email} or ${site.infoEmail}.`);
    }
  }

  return (
    <div>
      {state === "confirm" ? (
        <div className="callout callout-danger">
          <strong style={{ display: "block", marginBottom: 4 }}>Withdraw this brief?</strong>
          <p className="small">The desk will stop work and the brief will be closed. This cannot be undone from this page.</p>
          <div className="row">
            <button className="btn btn-danger btn-sm" type="button" onClick={() => void withdraw()} disabled={busy}>
              {busy ? "Withdrawing…" : "Yes, withdraw"}
            </button>
            <button className="btn btn-sm" type="button" onClick={() => setState("idle")}>Keep the brief open</button>
          </div>
        </div>
      ) : (
        <button className="btn btn-sm" type="button" onClick={() => setState("confirm")}>
          Withdraw this brief
        </button>
      )}
      {state === "error" ? <p className="field-error" role="alert" style={{ marginTop: 8 }}>{message}</p> : null}
    </div>
  );
}
