"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

type LoginMode = "link" | "password";

export function CustomerLoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") ?? undefined;
  const [mode, setMode] = useState<LoginMode>(params.get("mode") === "password" ? "password" : "link");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "sent" | "pending" | "error">("idle");
  const [message, setMessage] = useState("");
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);

  function switchMode(nextMode: LoginMode) {
    setMode(nextMode);
    setState("idle");
    setMessage("");
    setLocalPreviewUrl(null);
  }

  async function submitMagicLink(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState("loading");
    setMessage("");
    setLocalPreviewUrl(null);
    try {
      const response = await fetch("/api/customer/auth/request-link", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: email.trim(), next }),
      });
      const data = (await response.json().catch(() => null)) as {
        requested?: boolean;
        message?: string;
        localPreviewUrl?: string;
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
      if (data?.localPreviewUrl) {
        setLocalPreviewUrl(data.localPreviewUrl);
        setMessage(data.message ?? "Your secure, single-use sign-in link is ready below.");
      } else {
        setMessage(data?.message ?? "If a customer account exists for that email, a single-use sign-in link has been sent.");
      }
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
    const linkReady = state === "sent" && Boolean(localPreviewUrl);
    return (
      <div className={`callout buyer-auth-result${state === "sent" ? " callout-ok" : ""}`} role="status">
        <strong style={{ display: "block", marginBottom: 4 }}>
          {state === "pending" ? "Pending desk review" : linkReady ? "Your sign-in link is ready" : "Check your email"}
        </strong>
        <p className="small" style={{ margin: 0 }}>{message}</p>
        {localPreviewUrl ? (
          <div className="cp-local-preview">
            <span className="small" style={{ fontWeight: 600, color: "var(--ink)" }}>
              Single-use sign-in link
            </span>
            <p className="hint" style={{ margin: 0 }}>
              Open this link to continue to your buyer portal. It works once and expires shortly.
            </p>
            <div>
              <a href={localPreviewUrl} className="btn btn-primary btn-sm">
                Continue to buyer portal →
              </a>
            </div>
          </div>
        ) : null}
        <div className="row" style={{ marginTop: 10 }}>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setState("idle");
              setLocalPreviewUrl(null);
              setMessage("");
            }}
          >
            Use a different email
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="buyer-auth">
      <div className="buyer-auth-tabs" role="group" aria-label="Sign-in method">
        <button
          type="button"
          className={`buyer-auth-tab${mode === "link" ? " is-active" : ""}`}
          aria-pressed={mode === "link"}
          onClick={() => switchMode("link")}
        >
          Email sign-in link
        </button>
        <button
          type="button"
          className={`buyer-auth-tab${mode === "password" ? " is-active" : ""}`}
          aria-pressed={mode === "password"}
          onClick={() => switchMode("password")}
        >
          Password
        </button>
      </div>

      <form
        onSubmit={mode === "link" ? submitMagicLink : submitPassword}
        className="stack buyer-auth-form"
        style={{ gap: 12 }}
      >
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
        {mode === "password" ? (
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
        ) : null}
        {state === "error" ? <p className="field-error" role="alert">{message}</p> : null}
        <button
          type="submit"
          className="btn btn-primary buyer-auth-submit"
          disabled={state === "loading"}
          aria-busy={state === "loading"}
        >
          {state === "loading"
            ? mode === "link"
              ? "Sending link…"
              : "Signing in…"
            : mode === "link"
              ? "Email me a sign-in link"
              : "Sign in to portal"}
        </button>
      </form>

      <p className="hint buyer-auth-hint">
        {mode === "link"
          ? "We send a short-lived, single-use link to your approved business email. You can set a password later in your profile."
          : "Use the password you set in your profile. No password yet? Choose “Email sign-in link” above."}
      </p>
    </div>
  );
}
