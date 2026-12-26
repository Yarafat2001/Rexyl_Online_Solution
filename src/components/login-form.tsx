"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";

type DemoRole = {
  role: "MD" | "ADMIN";
  label: string;
  email: string;
  brd: string;
};

const DEMO_ROLES: DemoRole[] = [
  { role: "MD", label: "Super Admin (MD/CEO)", email: "md@rexyl.net", brd: "Full access: value & analytics, finance (staged), users/roles, KB approval, audit, settings" },
  { role: "ADMIN", label: "Admin", email: "admin@rexyl.net", brd: "Operational desk, buyer approval, documents, DPP drafts. Confidential & finance restricted to Super Admin" },
];

function safeAdminNext(next: string | null): string {
  if (!next) return "/admin";
  if (next.startsWith("/admin/login")) return "/admin";
  if (next.startsWith("/admin")) return next;
  if (next.startsWith("/desk")) return next.replace(/^\/desk/, "/admin");
  return "/admin";
}

export function LoginForm({ isMemoryAdapter = false }: { isMemoryAdapter?: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeAdminNext(params.get("next"));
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
      router.replace(next);
      router.refresh();
    } catch {
      setState("error");
      setMessage("Sign-in is unavailable right now. Please try again.");
    }
  }

  return (
    <form className="login-form" onSubmit={submit} noValidate>
      {isMemoryAdapter ? (
        <div style={{ marginBottom: 18, padding: 12, background: "var(--paper)", border: "1px solid var(--line)", borderRadius: "var(--radius-sm)" }}>
          <div className="between" style={{ marginBottom: 6 }}>
            <span className="small" style={{ fontWeight: 700, fontSize: "0.76rem", textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--red)" }}>
              Demo Quick Fill
            </span>
            <span className="small muted num" style={{ fontSize: "0.72rem" }}>Password: ChangeMe!2026</span>
          </div>
          <div className="demo-role-grid">
            {DEMO_ROLES.map((r) => (
              <button
                key={r.role}
                type="button"
                className="btn btn-sm"
                onClick={() => quickFill(r.email)}
                style={{
                  padding: "7px 10px",
                  fontSize: "0.78rem",
                  justifyContent: "flex-start",
                  textAlign: "left",
                  borderColor: email === r.email ? "var(--red)" : "var(--line)",
                  background: email === r.email ? "var(--red-soft)" : "var(--surface)",
                  color: email === r.email ? "var(--red)" : "var(--ink)",
                }}
              >
                <strong>{r.role}:</strong> {r.label}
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
      <button className="btn btn-primary" type="submit" disabled={state === "loading"} aria-busy={state === "loading"} style={{ width: "100%" }}>
        {state === "loading" ? (
          <span className="btn-pending-inner">
            <span className="btn-spinner" aria-hidden="true" />
            <span>Signing in…</span>
          </span>
        ) : (
          "Sign in to Admin"
        )}
      </button>
      <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--line)" }}>
        <p className="hint" style={{ margin: "0 0 6px" }}>
          <strong>Prospective buyers:</strong> Submit a brief on the <Link href="/brief">public inquiry page</Link> — no admin login needed.
        </p>
        <p className="hint" style={{ margin: 0 }}>
          Approved buyers access their workspace separately through the <Link href="/customer/login">Buyer Portal</Link>.
        </p>
      </div>
    </form>
  );
}
