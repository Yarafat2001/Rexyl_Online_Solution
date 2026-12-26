"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";

export function CustomerLoginForm() {
  const params = useSearchParams();
  const next = params.get("next") ?? undefined;
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "sent" | "pending" | "error">("idle");
  const [message, setMessage] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState("loading");
    setMessage("");
    try {
      const response = await fetch("/api/customer/auth/request-link", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: email.trim(), next }),
      });
      const data = (await response.json().catch(() => null)) as {
        requested?: boolean;
        message?: string;
        error?: { message?: string };
      } | null;
      if (!response.ok) {
        setState("error");
        setMessage(data?.error?.message ?? "The sign-in link could not be requested. Please try again.");
        return;
      }
      if (data?.requested === false) {
        setState("pending");
        setMessage(data.message ?? "Your account is pending review by the Rexyl desk. Portal access will be emailed once approved.");
        return;
      }
      setState("sent");
      setMessage(data?.message ?? "If a customer account exists for that email, a single-use sign-in link has been sent.");
    } catch {
      setState("error");
      setMessage("The sign-in link could not be requested. Please try again.");
    }
  }

  if (state === "sent" || state === "pending") {
    return (
      <div className={state === "sent" ? "callout callout-ok" : "callout"} role="status">
        <strong style={{ display: "block", marginBottom: 4 }}>
          {state === "sent" ? "Check your email" : "Pending desk review"}
        </strong>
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
        <label className="label" htmlFor="customer-email">Business email address</label>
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
      <button type="submit" className="btn btn-primary" disabled={state === "loading"} aria-busy={state === "loading"}>
        {state === "loading" ? "Sending link…" : "Email me a sign-in link"}
      </button>
      {state === "error" ? <p className="field-error" role="alert">{message}</p> : null}
      <p className="hint" style={{ margin: 0 }}>
        We send a short-lived, single-use link — no password required. For security, we do not reveal whether an email is registered.
      </p>
    </form>
  );
}
