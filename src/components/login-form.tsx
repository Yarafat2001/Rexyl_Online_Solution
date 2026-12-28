"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";

export type TestStaffCredential = {
  role: string;
  title: string;
  email: string;
  password: string;
  note: string;
};

export type TestBuyerCredential = {
  email: string;
  password: string;
  companyName: string;
};

export type LocalTestCredentials = {
  staff: TestStaffCredential[];
  buyer: TestBuyerCredential;
};

function safeAdminNext(next: string | null): string {
  if (!next) return "/admin";
  if (next.startsWith("/admin/login")) return "/admin";
  if (next.startsWith("/admin")) return next;
  if (next.startsWith("/desk")) return next.replace(/^\/desk/, "/admin");
  return "/admin";
}

export function LoginForm({ testCredentials = null }: { testCredentials?: LocalTestCredentials | null }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeAdminNext(params.get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const [message, setMessage] = useState("");
  const [filledEmail, setFilledEmail] = useState<string | null>(null);

  function fillTestAccount(account: TestStaffCredential) {
    setEmail(account.email);
    setPassword(account.password);
    setFilledEmail(account.email);
    setState("idle");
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
      <div className="field">
        <label className="label" htmlFor="email">Work email</label>
        <input
          id="email"
          className="input"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setFilledEmail(null);
          }}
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

      <div className="login-help-links">
        <p>
          <strong>New buyer?</strong> <Link href="/brief">Start a sourcing brief</Link>. No admin sign-in needed.
        </p>
        <p>
          <strong>Already approved?</strong> <Link href="/customer/login">Sign in to the Buyer Portal</Link>.
        </p>
      </div>

      {testCredentials ? (
        <section className="login-test-card" aria-labelledby="local-test-title">
          <div className="login-test-head">
            <div>
              <p className="login-eyebrow">Local testing</p>
              <h2 id="local-test-title">Test accounts</h2>
            </div>
          </div>
          <p className="login-test-intro">Click a staff account to fill the form. The buyer signs in through the separate Buyer Portal.</p>

          <div className="login-test-list">
            {testCredentials.staff.map((account) => {
              const selected = filledEmail === account.email;
              return (
                <button
                  key={account.role}
                  type="button"
                  className={`login-test-account${selected ? " is-selected" : ""}`}
                  onClick={() => fillTestAccount(account)}
                  aria-label={`Use ${account.title} test account`}
                  aria-pressed={selected}
                >
                  <span className="login-test-account-copy">
                    <strong>{account.title}</strong>
                    <span className="login-test-email">{account.email}</span>
                  </span>
                  <span className="login-test-use">{selected ? "Filled" : "Use"}</span>
                </button>
              );
            })}
          </div>
          <p className="login-test-password">
            Staff password for both accounts: <code>{testCredentials.staff[0]?.password}</code>
          </p>

          <div className="login-test-buyer">
            <div className="login-test-buyer-head">
              <span className="login-test-buyer-title">Buyer Portal</span>
              <span className="login-test-buyer-tag">Separate sign-in</span>
            </div>
            <p className="login-test-buyer-company">{testCredentials.buyer.companyName}</p>
            <dl className="login-test-buyer-details">
              <div>
                <dt>Email</dt>
                <dd><code>{testCredentials.buyer.email}</code></dd>
              </div>
              <div>
                <dt>Password</dt>
                <dd><code>{testCredentials.buyer.password}</code></dd>
              </div>
            </dl>
            <Link href="/customer/login?mode=password" className="btn btn-sm">Open Buyer Portal →</Link>
          </div>
        </section>
      ) : null}
    </form>
  );
}
