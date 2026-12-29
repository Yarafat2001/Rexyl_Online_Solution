"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PasswordInput } from "@/components/password-input";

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
    <form onSubmit={submit} className="stack cp-profile-form" style={{ gap: 12 }}>
      <div className="grid grid-2" style={{ gap: 12 }}>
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
            autoComplete="name"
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
      </div>
      <div className="row" style={{ alignItems: "center" }}>
        <button type="submit" className="btn btn-primary btn-sm" disabled={status === "saving"} aria-busy={status === "saving"}>
          {status === "saving"
            ? "Saving…"
            : isSetup
              ? "Complete profile & open dashboard"
              : "Save changes"}
        </button>
        {status === "saved" ? <p className="small cp-form-success" role="status">Profile saved.</p> : null}
        {status === "error" ? <p className="small cp-form-error" role="alert">The profile could not be saved. Please try again.</p> : null}
      </div>
    </form>
  );
}

function RequirementRow({ label, met }: { label: string; met: boolean }) {
  return (
    <li className={met ? "cp-req is-met" : "cp-req"}>
      <span className="cp-req-mark" aria-hidden="true">
        <svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m3 8.5 3 3 7-7" />
        </svg>
      </span>
      <span>{label}</span>
    </li>
  );
}

export function CustomerPasswordForm({ hasPassword }: { hasPassword: boolean }) {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [feedback, setFeedback] = useState("");

  const requirements = [
    { label: "At least 8 characters", met: newPassword.length >= 8 },
    { label: "One letter", met: /[A-Za-z]/.test(newPassword) },
    { label: "One number", met: /\d/.test(newPassword) },
  ];
  const allRequirementsMet = requirements.every((requirement) => requirement.met);
  const confirmationMatches = confirmPassword.length > 0 && newPassword === confirmPassword;
  const canSubmit =
    allRequirementsMet &&
    confirmationMatches &&
    (!hasPassword || currentPassword.length > 0) &&
    status !== "saving";

  function clearFeedback() {
    if (status !== "idle") {
      setStatus("idle");
      setFeedback("");
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback("");
    if (!allRequirementsMet) {
      setStatus("error");
      setFeedback("Use at least 8 characters with at least one letter and one number.");
      return;
    }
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
      setFeedback(data?.message ?? "Password saved. You can now sign in with your email and password.");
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
    <form onSubmit={submit} className="stack cp-password-form" style={{ gap: 14 }} noValidate>
      {hasPassword ? (
        <div className="field" style={{ marginBottom: 0 }}>
          <label className="label" htmlFor="cp-current-pw">Current password</label>
          <PasswordInput
            id="cp-current-pw"
            value={currentPassword}
            onChange={(value) => {
              setCurrentPassword(value);
              clearFeedback();
            }}
            autoComplete="current-password"
            placeholder="Enter your current password"
          />
        </div>
      ) : null}

      <div className="grid grid-2 cp-password-grid" style={{ gap: 12 }}>
        <div className="field" style={{ marginBottom: 0 }}>
          <label className="label" htmlFor="cp-new-pw">{hasPassword ? "New password" : "Create password"}</label>
          <PasswordInput
            id="cp-new-pw"
            value={newPassword}
            onChange={(value) => {
              setNewPassword(value);
              clearFeedback();
            }}
            autoComplete="new-password"
            placeholder="At least 8 characters"
            minLength={8}
            ariaDescribedBy="cp-password-requirements"
          />
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <label className="label" htmlFor="cp-confirm-pw">Confirm password</label>
          <PasswordInput
            id="cp-confirm-pw"
            value={confirmPassword}
            onChange={(value) => {
              setConfirmPassword(value);
              clearFeedback();
            }}
            autoComplete="new-password"
            placeholder="Re-enter your password"
            minLength={8}
          />
        </div>
      </div>

      <div className="cp-password-guide">
        <ul id="cp-password-requirements" className="cp-req-list" aria-label="Password requirements">
          {requirements.map((requirement) => (
            <RequirementRow key={requirement.label} label={requirement.label} met={requirement.met} />
          ))}
        </ul>
        {confirmPassword.length > 0 ? (
          <span className={confirmationMatches ? "cp-match is-match" : "cp-match"} role="status">
            {confirmationMatches ? "Passwords match" : "Passwords do not match yet"}
          </span>
        ) : null}
      </div>

      {status === "saved" ? (
        <div className="callout callout-ok cp-password-feedback" role="status">
          <strong style={{ display: "block", marginBottom: 2 }}>Password ready</strong>
          <p className="small" style={{ margin: 0 }}>{feedback}</p>
        </div>
      ) : null}
      {status === "error" ? (
        <div className="callout callout-danger cp-password-feedback" role="alert">
          <p className="small" style={{ margin: 0 }}>{feedback}</p>
        </div>
      ) : null}

      <div className="row" style={{ alignItems: "center" }}>
        <button
          type="submit"
          className="btn btn-primary btn-sm"
          disabled={!canSubmit}
          aria-busy={status === "saving"}
        >
          {status === "saving" ? "Saving…" : hasPassword ? "Update password" : "Create password"}
        </button>
        {!canSubmit && status !== "saving" ? (
          <span className="hint">
            {!allRequirementsMet || confirmPassword.length === 0
              ? "Meet the password requirements to continue."
              : !confirmationMatches
                ? "Passwords must match."
                : "Enter your current password to continue."}
          </span>
        ) : null}
      </div>
    </form>
  );
}
