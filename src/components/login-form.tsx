"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") ?? "/desk";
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
      router.replace(next.startsWith("/desk") ? next : "/desk");
      router.refresh();
    } catch {
      setState("error");
      setMessage("Sign-in is unavailable right now. Please try again.");
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="field">
        <label className="label" htmlFor="email">Work email</label>
        <input
          id="email"
          className="input"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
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
      <p className="hint" style={{ marginTop: 12, marginBottom: 0 }}>
        Staff access only. Buyers do not need an account — use your signed{" "}
        <Link href="/">status link</Link>.
      </p>
    </form>
  );
}
