"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PasswordInput } from "@/components/password-input";

function safeAdminNext(next: string | null): string {
  if (!next) return "/admin";
  if (next.startsWith("/admin/login")) return "/admin";
  if (next.startsWith("/admin")) return next;
  if (next.startsWith("/desk")) return next.replace(/^\/desk/, "/admin");
  return "/admin";
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeAdminNext(params.get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const [message, setMessage] = useState("");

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
          onChange={(event) => setEmail(event.target.value)}
          placeholder="name@rexyl.net"
          required
        />
      </div>
      <div className="field">
        <label className="label" htmlFor="password">Password</label>
        <PasswordInput id="password" value={password} onChange={setPassword} />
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
    </form>
  );
}
