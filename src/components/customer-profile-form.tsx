"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export function CustomerProfileForm({ name, phone }: { name: string; phone: string | null }) {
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
      router.refresh();
    } catch {
      setStatus("error");
    }
  }

  return (
    <form onSubmit={submit} className="stack" style={{ gap: 12 }}>
      <div>
        <label className="small" htmlFor="profile-name" style={{ display: "block", marginBottom: 6, fontWeight: 700 }}>Full name</label>
        <input id="profile-name" className="input" value={fullName} onChange={(event) => { setFullName(event.target.value); setStatus("idle"); }} minLength={2} maxLength={200} required />
      </div>
      <div>
        <label className="small" htmlFor="profile-phone" style={{ display: "block", marginBottom: 6, fontWeight: 700 }}>Phone</label>
        <input id="profile-phone" className="input" value={phoneValue} onChange={(event) => { setPhoneValue(event.target.value); setStatus("idle"); }} maxLength={40} autoComplete="tel" />
      </div>
      <div className="row" style={{ alignItems: "center" }}>
        <button type="submit" className="btn btn-primary btn-sm" disabled={status === "saving"}>
          {status === "saving" ? "Saving…" : "Save profile"}
        </button>
        {status === "saved" ? <p className="small" role="status" style={{ margin: 0, color: "var(--green)" }}>Profile saved.</p> : null}
        {status === "error" ? <p className="small" role="alert" style={{ margin: 0, color: "var(--red)" }}>The profile could not be saved.</p> : null}
      </div>
    </form>
  );
}
