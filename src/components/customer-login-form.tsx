"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

type LoginMode = "link" | "password";

export function CustomerLoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") ?? undefined;
  const [mode, setMode] = useState<LoginMode>("link");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "sent" | "pending" | "error">("idle");
  const [message, setMessage] = useState("");
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [localMode, setLocalMode] = useState(false);

  async function submitMagicLink(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState("loading");
    setMessage("");
    setLocalPreviewUrl(null);
    setLocalMode(false);
    try {
      const response = await fetch("/api/customer/auth/request-link", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: email.trim(), next }),
      });
      const data = (await response.json().catch(() => null)) as {
        requested?: boolean;
        message?: string;
        localMode?: boolean;
        localPreviewUrl?: string;
        error?: { message?: string };
      } | null;
      if (!response.ok) {
        setState("error");
        setMessage(data?.error?.message ?? "The sign-in link could not be requested. Please try again.");
        return;
      }
      setLocalMode(Boolean(data?.localMode));
      if (data?.requested === false) {
        setState("pending");
        setMessage(data.message ?? "Your account is pending review by the Rexyl desk. Portal access will be emailed once approved.");
        return;
      }
      setState("sent");
      setMessage(data?.message ?? "If a customer account exists for that email, a single-use sign-in link has been sent.");
      if (data?.localPreviewUrl) setLocalPreviewUrl(data.localPreviewUrl);
    } catch {
      setState("error");
      setMessage("The sign-in link could not be requested. Please try again.");
    }
  }

  async function submitPassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState("loading");
    setMessage("");
    try {
      const response = await fetch("/api/customer/auth/password-login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password, next }),
      });
      const data = (await response.json().catch(() => null)) as {
        authenticated?: boolean;
        redirectTo?: string;
        error?: { code?: string; message?: string };
      } | null;
      if (!response.ok || !data?.authenticated) {
        setState("error");
        setMessage(data?.error?.message ?? "Sign in failed. Check your email and password or use an email sign-in link.");
        return;
      }
      router.push(data.redirectTo || "/customer/dashboard");
      router.refresh();
    } catch {
      setState("error");
      setMessage("Could not reach the sign-in service. Please try again.");
    }
  }

  if (state === "sent" || state === "pending") {
    return (
      <div className={state === "sent" ? "callout callout-ok" : "callout"} role="status">
        <strong style={{ display: "block", marginBottom: 4 }}>
          {state === "sent" ? (localMode ? "Local test mode" : "Check your email") : "Pending desk review"}
        </strong>
        <p className="small" style={{ margin: 0 }}>{message}</p>
        {localPreviewUrl ? (
          <div className="cp-local-preview">
            <span className="small" style={{ fontWeight: 600, color: "var(--ink)" }}>
              Local test mode (no email server configured)
            </span>
            <p className="hint" style={{ margin: 0 }}>
              Open this single-use sign-in link directly to verify and enter your buyer portal:
            </p>
            <div>
              <a href={localPreviewUrl} className="btn btn-primary btn-sm">
                Open buyer sign-in link →
              </a>
            </div>
          </div>
        ) : null}
        {localMode && state === "sent" && !localPreviewUrl ? (
          <p className="hint" style={{ margin: "8px 0 0" }}>
            Local setup: sign in to <a href="/admin/login">Admin</a> → open the buyer&apos;s brief →{" "}
            <strong>Approve Buyer Access</strong>. The generated single-use link appears on the brief page and can be
            opened directly without email.
          </p>
        ) : null}
        <div className="row" style={{ marginTop: 10 }}>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setState("idle");
              setLocalPreviewUrl(null);
              setLocalMode(false);
            }}
          >
            Use a different email
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="cp-auth-tabs" role="tablist" aria-label="Sign in method">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "link"}
          className={`cp-auth-tab${mode === "link" ? " is-active" : ""}`}
          onClick={() => {
            setMode("link");
            setState("idle");
            setMessage("");
          }}
        >
          Email sign-in link
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "password"}
          className={`cp-auth-tab${mode === "password" ? " is-active" : ""}`}
          onClick={() => {
            setMode("password");
            setState("idle");
            setMessage("");
          }}
        >
          Email &amp; password
        </button>
      </div>

      {mode === "link" ? (
        <form onSubmit={submitMagicLink} className="stack" style={{ gap: 12 }}>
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
            We send a short-lived, single-use link to your approved business email. Once inside, you can also set a personal password on your Profile page for faster future sign-ins.
          </p>
        </form>
      ) : (
        <form onSubmit={submitPassword} className="stack" style={{ gap: 12 }}>
          <div className="field" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="customer-pw-email">Business email address</label>
            <input
              id="customer-pw-email"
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
          <div className="field" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="customer-password">Password</label>
            <input
              id="customer-password"
              name="password"
              type="password"
              className="input"
              autoComplete="current-password"
              placeholder="Enter your portal password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={8}
              required
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={state === "loading"} aria-busy={state === "loading"}>
            {state === "loading" ? "Signing in…" : "Sign in to portal"}
          </button>
          {state === "error" ? <p className="field-error" role="alert">{message}</p> : null}
          <p className="hint" style={{ margin: 0 }}>
            Haven&apos;t set a password yet or forgot it? Switch to <strong>Email sign-in link</strong> above for instant one-time access.
          </p>
        </form>
      )}
    </div>
  );
}
