"use client";

import { useState, type FormEvent } from "react";

export function AdminEmailTestForm({
  defaultEmail,
  providerConfigured,
}: {
  defaultEmail: string;
  providerConfigured: boolean;
}) {
  const [to, setTo] = useState(defaultEmail);
  const [status, setStatus] = useState<"idle" | "sending" | "ok" | "error">("idle");
  const [feedback, setFeedback] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("sending");
    setFeedback("");
    try {
      const response = await fetch("/api/admin/email-test", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ to: to.trim() }),
      });
      const data = (await response.json().catch(() => null)) as {
        message?: string;
        error?: { message?: string };
      } | null;
      if (!response.ok) {
        setStatus("error");
        setFeedback(data?.error?.message ?? "Test email failed.");
        return;
      }
      setStatus("ok");
      setFeedback(data?.message ?? "Test email sent.");
    } catch {
      setStatus("error");
      setFeedback("Could not reach the email test endpoint.");
    }
  }

  return (
    <form onSubmit={submit} className="stack" style={{ gap: 10, marginTop: 12, paddingTop: 12, borderTop: "1px solid var(--line)" }}>
      <div className="between" style={{ gap: 8 }}>
        <strong className="small">Test email delivery</strong>
        <span className="hint">{providerConfigured ? "Sends a real email via configured provider" : "Logs to console until EMAIL_PROVIDER is set"}</span>
      </div>
      <div className="row" style={{ gap: 8, alignItems: "stretch" }}>
        <input
          type="email"
          className="input"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          placeholder="recipient@company.com"
          aria-label="Test email recipient"
          required
          style={{ flex: "1 1 200px" }}
        />
        <button type="submit" className="btn btn-sm" disabled={status === "sending"}>
          {status === "sending" ? "Sending…" : "Send test email"}
        </button>
      </div>
      {status === "ok" ? (
        <p className="small" role="status" style={{ margin: 0, color: "var(--ok)", fontWeight: 600 }}>{feedback}</p>
      ) : null}
      {status === "error" ? (
        <p className="small" role="alert" style={{ margin: 0, color: "var(--danger)", fontWeight: 600 }}>{feedback}</p>
      ) : null}
    </form>
  );
}
