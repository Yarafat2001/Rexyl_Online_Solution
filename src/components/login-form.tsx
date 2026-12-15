"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";

type DemoRole = {
  role: "MD" | "LEAD" | "COORDINATOR" | "FINANCE";
  label: string;
  email: string;
  brd: string;
};

const DEMO_ROLES: DemoRole[] = [
  { role: "MD", label: "Managing Director", email: "md@rexyl.net", brd: "Full admin, user & KB approval, audit" },
  { role: "LEAD", label: "Sourcing Lead", email: "lead@rexyl.net", brd: "Desk triage, assignments, transitions, exports" },
  { role: "COORDINATOR", label: "Business Coordinator", email: "coordinator@rexyl.net", brd: "Owns assigned briefs, requests info, replies" },
  { role: "FINANCE", label: "Finance & Compliance", email: "finance@rexyl.net", brd: "Pipeline values, reports, audit log viewer" },
];

export function LoginForm({ isMemoryAdapter = false }: { isMemoryAdapter?: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") ?? "/desk";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const [message, setMessage] = useState("");

  function quickFill(demoEmail: string) {
    setEmail(demoEmail);
    setPassword("ChangeMe!2026");
    setMessage("");
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setState("loading");
    setMessage("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
        setState("error");
        setMessage(data?.error?.message ?? "Sign-in failed. Check your details and try again.");
        return;
      }
      router.replace(next.startsWith("/desk") ? next : "/desk");
      router.refresh();
    } catch {
      setState("error");
      setMessage("Sign-in is unavailable right now. Please try again.");
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      {isMemoryAdapter ? (
        <div style={{ marginBottom: 18, padding: 12, background: "var(--paper)", border: "1px solid var(--line)" }}>
          <div className="between" style={{ marginBottom: 6 }}>
            <span className="small" style={{ fontWeight: 700, fontSize: "0.78rem", textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--red)" }}>
              1-Click Demo Fill
            </span>
            <span className="small muted" style={{ fontSize: "0.72rem" }}>Password: ChangeMe!2026</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            {DEMO_ROLES.map((r) => (
              <button
                key={r.role}
                type="button"
                className="btn btn-sm"
                onClick={() => quickFill(r.email)}
                style={{
                  padding: "6px 8px",
                  fontSize: "0.76rem",
                  justifyContent: "flex-start",
                  textAlign: "left",
                  borderColor: email === r.email ? "var(--red)" : "var(--line)",
                  background: email === r.email ? "var(--red-soft)" : "var(--surface)",
                  color: email === r.email ? "var(--red)" : "var(--ink)",
                }}
              >
                <strong>{r.role}:</strong> {r.label.split(" ")[0]}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="field">
        <label className="label" htmlFor="email">Work email</label>
        <input
          id="email"
          className="input"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="name@rexyl.net"
          required
        />
      </div>
      <div className="field">
        <label className="label" htmlFor="password">Password</label>
        <input
          id="password"
          className="input"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
      </div>
      {state === "error" ? <p className="field-error" role="alert">{message}</p> : null}
      <button className="btn btn-primary" type="submit" disabled={state === "loading"} style={{ width: "100%" }}>
        {state === "loading" ? "Signing in…" : "Sign in to the desk"}
      </button>
      <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--line)" }}>
        <p className="hint" style={{ margin: "0 0 6px" }}>
          <strong>Prospective buyers:</strong> You do not need a login. Sourcing briefs are initiated from the homepage or <Link href="/brief">Start a Brief</Link>.
        </p>
        <p className="hint" style={{ margin: 0 }}>
          Already submitted? Check your signed status link from your confirmation email.
        </p>
      </div>
    </form>
  );
}
