"use client";

import { useState } from "react";

export function CustomerLoginForm() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "sent" | "error">("idle");
  const [message, setMessage] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState("loading");
    setMessage("");
    try {
      const response = await fetch("/api/customer/auth/request-link", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = (await response.json().catch(() => null)) as { message?: string; error?: { message?: string } } | null;
      if (!response.ok) {
        setState("error");
        setMessage(data?.error?.message ?? "The sign-in link could not be requested. Please try again.");
        return;
      }
      setState("sent");
      setMessage(data?.message ?? "If a customer account exists for that email, a single-use sign-in link has been sent.");
    } catch {
      setState("error");
      setMessage("The sign-in link could not be requested. Please try again.");
    }
  }

  if (state === "sent") {
    return (
      <div className="callout callout-ok" role="status">
        <strong style={{ display: "block", marginBottom: 4 }}>Check your email</strong>
        <p className="small" style={{ margin: 0 }}>{message}</p>
        <button type="button" className="btn btn-sm" style={{ marginTop: 10 }} onClick={() => setState("idle")}>
          Use a different email
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="stack" style={{ gap: 12 }}>
      <div className="field" style={{ marginBottom: 0 }}>
        <label className="label" htmlFor="customer-email">Email address</label>
        <input
          id="customer-email"
          name="email"
          type="email"
          className="input"
          autoComplete="email"
          placeholder="you@company.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
      </div>
      <button type="submit" className="btn btn-primary" disabled={state === "loading"}>
        {state === "loading" ? "Sending link…" : "Email me a sign-in link"}
      </button>
      {state === "error" ? <p className="field-error" role="alert">{message}</p> : null}
      <p className="hint" style={{ margin: 0 }}>
        We send a short-lived, single-use link. No password is needed. For security, we do not reveal whether an account exists.
      </p>
    </form>
  );
}
