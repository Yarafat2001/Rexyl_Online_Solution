import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { getRepo } from "@/lib/repo-index";
import { config } from "@/lib/config";
import { PERMISSIONS, ROLE_PERMISSIONS, STAFF_ROLES, can } from "@/domain/permissions";
import { Badge } from "@/components/ui";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Settings — Rexyl Desk", robots: { index: false } };

export default async function SettingsPage() {
  const staff = await requireStaff();
  const repo = await getRepo();
  const [people, sources] = await Promise.all([
    can(staff.role, "user.manage") ? repo.listStaff() : Promise.resolve([]),
    can(staff.role, "knowledge.read") ? repo.listApprovedSources() : Promise.resolve([]),
  ]);

  return (
    <>
      <div className="desk-head">
        <div>
          <p className="eyebrow" style={{ marginBottom: 4 }}>Configuration</p>
          <h1 style={{ marginBottom: 4 }}>Settings</h1>
          <p className="muted" style={{ margin: 0 }}>What this deployment is actually running — not what it hopes to run.</p>
        </div>
        <Link href="/api/health" className="btn btn-sm">API health</Link>
      </div>

      <div className="grid grid-2">
        <section className="card" aria-labelledby="runtime-title">
          <h2 id="runtime-title" style={{ fontSize: "1.1rem" }}>Runtime</h2>
          <ul className="stack" style={{ listStyle: "none", padding: 0, margin: 0 }}>
            <li className="between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
              <span className="small">Storage adapter</span>
              <Badge tone={repo.kind === "postgres" ? "ok" : "warn"}>{repo.kind === "postgres" ? "PostgreSQL" : "In-memory (demo)"}</Badge>
            </li>
            <li className="between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
              <span className="small">Assistant</span>
              <Badge tone={config.flags.assistant ? "ok" : "neutral"}>
                {!config.flags.assistant ? "disabled" : config.assistant.apiKey ? "AI + approved retrieval" : "approved retrieval only"}
              </Badge>
            </li>
            <li className="between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
              <span className="small">Email delivery</span>
              <Badge tone={config.email.provider ? "ok" : "warn"}>{config.email.provider || "console log"}</Badge>
            </li>
            <li className="between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
              <span className="small">CRM module</span>
              <Badge tone={config.flags.crm ? "ok" : "neutral"}>{config.flags.crm ? "enabled" : "disabled"}</Badge>
            </li>
            <li className="between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
              <span className="small">Attachments</span>
              <Badge tone={config.flags.attachments ? "ok" : "neutral"}>{config.flags.attachments ? "enabled" : "off (documented seam)"}</Badge>
            </li>
            <li className="between" style={{ paddingBottom: 8 }}>
              <span className="small">MFA for your account</span>
              <Badge tone={staff.mfaEnabled ? "ok" : "warn"}>{staff.mfaEnabled ? "enrolled" : "not enrolled"}</Badge>
            </li>
          </ul>
          {repo.kind === "memory" ? (
            <div className="callout" style={{ marginTop: 12 }}>
              <p className="small" style={{ margin: 0 }}>
                This instance is using the in-memory adapter. Records reset when the process restarts. Set <code>DATABASE_URL</code> and run the migrations for durable data.
              </p>
            </div>
          ) : null}
        </section>

        <section className="card" aria-labelledby="security-title">
          <h2 id="security-title" style={{ fontSize: "1.1rem" }}>Access and safety</h2>
          <p className="small">Staff sessions are opaque random tokens, stored only as SHA-256 hashes. Passwords use scrypt. Buyer links are signed, expire after 30 days and grant access to one brief.</p>
          <ul className="small" style={{ paddingLeft: 18, margin: "0 0 10px" }}>
            <li>Every desk mutation is permission-checked on the server and written to the audit log.</li>
            <li>Cookie writes are origin-checked and SameSite=Lax.</li>
            <li>No price, MOQ, lead time or certification is accepted from the assistant.</li>
            <li>Buyer status pages never expose internal notes or estimated value.</li>
          </ul>
          <p className="hint" style={{ margin: 0 }}>Production asserts a non-default session secret and a database URL at boot.</p>
        </section>
      </div>

      <section className="card" style={{ marginTop: 18 }} aria-labelledby="people-title">
        <div className="between">
          <h2 id="people-title" style={{ fontSize: "1.1rem", marginBottom: 0 }}>Staff</h2>
          {!can(staff.role, "user.manage") ? <Badge tone="neutral">Visible to MD only</Badge> : <Badge tone="brand">{people.length} active</Badge>}
        </div>
        {can(staff.role, "user.manage") ? (
          people.length === 0 ? (
            <p className="small muted" style={{ marginTop: 10 }}>No staff records.</p>
          ) : (
            <div className="table-wrap" style={{ marginTop: 12 }}>
              <table className="table">
                <thead><tr><th scope="col">Name</th><th scope="col">Email</th><th scope="col">Role</th><th scope="col">MFA</th></tr></thead>
                <tbody>
                  {people.map((person) => (
                    <tr key={person.id}>
                      <td className="small" style={{ fontWeight: 600 }}>{person.fullName}</td>
                      <td className="small">{person.email}</td>
                      <td className="small">{person.role}</td>
                      <td className="small">{person.mfaEnabled ? "enrolled" : "pending"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : (
          <p className="hint" style={{ marginTop: 10, marginBottom: 0 }}>User management is restricted to the MD role.</p>
        )}
      </section>

      <section className="card" style={{ marginTop: 18 }} aria-labelledby="roles-title">
        <h2 id="roles-title" style={{ fontSize: "1.1rem" }}>Role matrix</h2>
        <p className="small muted">Enforced by <code>src/domain/permissions.ts</code>, not by hidden buttons.</p>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Permission</th>
                {STAFF_ROLES.map((role) => <th key={role} scope="col">{role}</th>)}
              </tr>
            </thead>
            <tbody>
              {PERMISSIONS.map((permission) => (
                <tr key={permission}>
                  <td className="small">{permission}</td>
                  {STAFF_ROLES.map((role) => (
                    <td key={role} className="small">{ROLE_PERMISSIONS[role].includes(permission) ? "✓" : "—"}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card" style={{ marginTop: 18 }} aria-labelledby="knowledge-title">
        <h2 id="knowledge-title" style={{ fontSize: "1.1rem" }}>Approved knowledge</h2>
        <p className="small muted">The assistant can only cite sources in this list. Retiring a source removes it from retrieval immediately.</p>
        {sources.length === 0 ? <p className="small muted">No approved sources visible to your role.</p> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th scope="col">Source</th><th scope="col">Category</th><th scope="col">Version</th><th scope="col">Approved</th></tr></thead>
              <tbody>
                {sources.map((source) => (
                  <tr key={source.id}>
                    <td className="small" style={{ fontWeight: 600 }}>{source.title}</td>
                    <td className="small">{source.category}</td>
                    <td className="small">v{source.version}</td>
                    <td className="small muted">{source.approvedOn ? formatDate(source.approvedOn) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
