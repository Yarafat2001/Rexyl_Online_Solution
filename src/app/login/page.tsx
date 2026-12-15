import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { currentStaff } from "@/lib/auth";
import { site } from "@/content/site";

export const metadata: Metadata = {
  title: "Sign in — Rexyl Sourcing Desk",
  robots: { index: false, follow: false },
};

export default async function LoginPage() {
  const staff = await currentStaff();
  if (staff) redirect("/desk");

  return (
    <main id="main" style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 20, background: "var(--paper)" }}>
      <div style={{ width: "100%", maxWidth: 420 }}>
        <Link href="/" className="brand" style={{ marginBottom: 22 }}>
          <span className="brand-mark" aria-hidden="true">RX</span>
          <span>Rexyl <span className="muted" style={{ fontWeight: 500 }}>Sourcing Desk</span></span>
        </Link>
        <div className="card" style={{ padding: 28 }}>
          <p className="eyebrow" style={{ marginBottom: 8 }}>Staff access</p>
          <h1 style={{ fontSize: "1.6rem", marginBottom: 6 }}>Sign in</h1>
          <p className="small muted" style={{ marginBottom: 20 }}>
            The desk is for Rexyl staff. Every action is attributed and audited.
          </p>
          <Suspense fallback={<p className="small muted">Loading…</p>}>
            <LoginForm />
          </Suspense>
        </div>
        <p className="small muted" style={{ textAlign: "center", marginTop: 16 }}>
          {site.name} · {site.hours}
        </p>
      </div>
    </main>
  );
}
