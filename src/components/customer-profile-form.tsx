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
