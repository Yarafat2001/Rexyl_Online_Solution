"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export function CustomerProfileForm({
  name,
  phone,
  isSetup = false,
}: {
  name: string;
  phone: string | null;
  isSetup?: boolean;
}) {
  const router = useRouter();
  const [fullName, setFullName] = useState(name);
  const [phoneValue, setPhoneValue] = useState(phone ?? "");
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("saving");
    try {
      const response = await fetch("/api/customer/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: fullName, phone: phoneValue.trim() || null }),
      });
      if (!response.ok) throw new Error("The profile could not be saved.");
      setStatus("saved");
      if (isSetup) {
        router.push("/customer/dashboard?notice=" + encodeURIComponent("Your buyer profile is complete. Welcome to the Rexyl customer portal.") + "&tone=ok");
        router.refresh();
        return;
      }
      router.refresh();
    } catch {
      setStatus("error");
    }
  }

  return (
    <form onSubmit={submit} className="stack" style={{ gap: 12 }}>
      <div className="field" style={{ marginBottom: 0 }}>
        <label className="label" htmlFor="profile-name">Full name</label>
        <input
          id="profile-name"
          className="input"
          value={fullName}
          onChange={(event) => {
            setFullName(event.target.value);
            setStatus("idle");
          }}
          minLength={2}
          maxLength={200}
          required
        />
      </div>
      <div className="field" style={{ marginBottom: 0 }}>
        <label className="label" htmlFor="profile-phone">Phone number</label>
        <input
          id="profile-phone"
          className="input"
          value={phoneValue}
          onChange={(event) => {
            setPhoneValue(event.target.value);
            setStatus("idle");
          }}
          placeholder="+46 70 123 45 67"
          maxLength={40}
          autoComplete="tel"
        />
      </div>
      <div className="row" style={{ alignItems: "center" }}>
        <button type="submit" className="btn btn-primary btn-sm" disabled={status === "saving"} aria-busy={status === "saving"}>
          {status === "saving"
            ? "Saving…"
            : isSetup
              ? "Complete profile & open dashboard"
              : "Save profile"}
        </button>
        {status === "saved" ? <p className="small" role="status" style={{ margin: 0, color: "var(--ok)", fontWeight: 600 }}>Profile saved.</p> : null}
        {status === "error" ? <p className="small" role="alert" style={{ margin: 0, color: "var(--danger)", fontWeight: 600 }}>The profile could not be saved.</p> : null}
      </div>
    </form>
  );
}

export function CustomerPasswordForm({ hasPassword }: { hasPassword: boolean }) {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [feedback, setFeedback] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback("");
    if (newPassword !== confirmPassword) {
      setStatus("error");
      setFeedback("New password and confirmation do not match.");
      return;
    }
    setStatus("saving");
    try {
      const response = await fetch("/api/customer/password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...(hasPassword ? { currentPassword } : {}),
          newPassword,
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        message?: string;
        error?: { message?: string };
      } | null;
      if (!response.ok) {
        setStatus("error");
        setFeedback(data?.error?.message ?? "Could not update password.");
        return;
      }
      setStatus("saved");
      setFeedback(data?.message ?? "Password saved.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      router.refresh();
    } catch {
      setStatus("error");
      setFeedback("Could not reach the server. Please try again.");
    }
  }

  return (
    <form onSubmit={submit} className="stack" style={{ gap: 12 }}>
      {hasPassword ? (
        <div className="field" style={{ marginBottom: 0 }}>
          <label className="label" htmlFor="cp-current-pw">Current password</label>
          <input
            id="cp-current-pw"
            type="password"
            className="input"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(event) => {
              setCurrentPassword(event.target.value);
              setStatus("idle");
            }}
            required
          />
        </div>
      ) : null}
      <div className="grid grid-2" style={{ gap: 12 }}>
        <div className="field" style={{ marginBottom: 0 }}>
          <label className="label" htmlFor="cp-new-pw">{hasPassword ? "New password" : "Create password"}</label>
          <input
            id="cp-new-pw"
            type="password"
            className="input"
            autoComplete="new-password"
            placeholder="Min 8 chars (letter + number)"
            value={newPassword}
            onChange={(event) => {
              setNewPassword(event.target.value);
              setStatus("idle");
            }}
            minLength={8}
            required
          />
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <label className="label" htmlFor="cp-confirm-pw">Confirm password</label>
          <input
            id="cp-confirm-pw"
            type="password"
            className="input"
            autoComplete="new-password"
            placeholder="Re-enter password"
            value={confirmPassword}
            onChange={(event) => {
              setConfirmPassword(event.target.value);
              setStatus("idle");
            }}
            minLength={8}
            required
          />
        </div>
      </div>
      <div className="row" style={{ alignItems: "center" }}>
        <button type="submit" className="btn btn-primary btn-sm" disabled={status === "saving"} aria-busy={status === "saving"}>
          {status === "saving" ? "Saving…" : hasPassword ? "Update password" : "Set portal password"}
        </button>
        {status === "saved" ? (
          <p className="small" role="status" style={{ margin: 0, color: "var(--ok)", fontWeight: 600 }}>{feedback}</p>
        ) : null}
        {status === "error" ? (
          <p className="small" role="alert" style={{ margin: 0, color: "var(--danger)", fontWeight: 600 }}>{feedback}</p>
        ) : null}
      </div>
    </form>
  );
}
