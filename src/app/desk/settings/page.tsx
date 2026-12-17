import { DismissibleNotice } from "@/components/dismissible-notice";
import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { getRepo } from "@/lib/repo-index";
import { config } from "@/lib/config";
import {
  PERMISSIONS,
  ROLE_DIRECTORY,
  ROLE_PERMISSIONS,
  STAFF_ROLES,
  can,
  canInviteStaff,
  invitableRoles,
  type StaffRole,
} from "@/domain/permissions";
import { KB_CATEGORIES } from "@/lib/types";
import { Badge, Callout } from "@/components/ui";
import { formatDate, formatDateTime, relativeTime } from "@/lib/format";
import { noticeFrom } from "@/lib/notices";
import { createStaffAction, inviteStaffAction, revokeInvitationAction, saveKbSourceAction, updateStaffAction } from "@/app/desk/actions";

export const metadata: Metadata = { title: "Settings & Administration — Rexyl Desk", robots: { index: false } };

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const staff = await requireStaff();
  const params = await searchParams;
  const notice = noticeFrom(params);
  const repo = await getRepo();

  const canManageUsers = can(staff.role, "user.manage");
  const canInvite = canInviteStaff(staff.role);

  const [people, invitations, bootstrap, sources, auditLogs] = await Promise.all([
    canManageUsers ? repo.listAllStaff() : Promise.resolve([]),
    canInvite ? repo.listStaffInvitations() : Promise.resolve([]),
    canManageUsers ? repo.getBootstrapState() : Promise.resolve(null),
    can(staff.role, "knowledge.read")
      ? can(staff.role, "knowledge.write")
        ? repo.listAllKbSources()
        : repo.listApprovedSources()
      : Promise.resolve([]),
    can(staff.role, "audit.read") ? repo.listAuditLogs(30) : Promise.resolve([]),
  ]);
  const canWriteKnowledge = can(staff.role, "knowledge.write");
  const canReadAudit = can(staff.role, "audit.read");

  return (
    <>
      <div className="desk-head">
        <div>
          <p className="eyebrow" style={{ marginBottom: 4 }}>System Administration &amp; Governance</p>
          <h1 style={{ marginBottom: 4 }}>Settings &amp; Desk Access</h1>
          <p className="muted" style={{ margin: 0 }}>
            Role-Based Access Control, live runtime controls, approved knowledge sources, and immutable audit logs.
          </p>
        </div>
        <div className="row">
          <Link href="/api/health" className="btn btn-sm">API health</Link>
          <a href="#audit-section" className="btn btn-sm">Audit log</a>
        </div>
      </div>

      {notice ? (
        <DismissibleNotice message={notice.message} tone={notice.tone === "error" ? "error" : "ok"} style={{ marginBottom: 18 }} />
      ) : null}

      <div className="grid grid-2">
        {/* Runtime status */}
        <section className="card" aria-labelledby="runtime-title">
          <h2 id="runtime-title" style={{ fontSize: "1.1rem" }}>Runtime &amp; Security State</h2>
          <ul className="stack" style={{ listStyle: "none", padding: 0, margin: "14px 0 0" }}>
            <li className="between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
              <span className="small">Storage adapter</span>
              <Badge tone={repo.kind === "postgres" ? "ok" : "warn"}>
                {repo.kind === "postgres" ? "PostgreSQL (Production)" : "Memory (Ephemeral / Demo)"}
              </Badge>
            </li>
            <li className="between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
              <span className="small">Assistant retrieval</span>
              <Badge tone={config.flags.assistant ? "ok" : "neutral"}>
                {!config.flags.assistant ? "disabled" : config.assistant.apiKey ? "AI + approved retrieval" : "Approved retrieval only"}
              </Badge>
            </li>
            <li className="between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
              <span className="small">Current logged in session</span>
              <Badge tone="brand">{staff.fullName} ({staff.role})</Badge>
            </li>
            <li className="between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
              <span className="small">Email delivery</span>
              <Badge tone={config.email.provider ? "ok" : "warn"}>{config.email.provider || "Console log (safe)"}</Badge>
            </li>
            <li className="between" style={{ borderBottom: bootstrap ? "1px solid var(--line)" : undefined, paddingBottom: 8 }}>
              <span className="small">MFA enforcement</span>
              <Badge tone={staff.mfaEnabled ? "ok" : "warn"}>{staff.mfaEnabled ? "Enrolled" : "Not enrolled"}</Badge>
            </li>
            {bootstrap ? (
              <li className="between" style={{ paddingBottom: 8 }}>
                <span className="small">First Super Admin bootstrap</span>
                <Badge tone={bootstrap.enabled ? "warn" : "ok"}>
                  {bootstrap.enabled ? "Awaiting server-side provisioning" : bootstrap.completedAt ? "Completed & disabled" : "Disabled"}
                </Badge>
              </li>
            ) : null}
          </ul>
          {repo.kind === "memory" ? (
            <Callout tone="warn" title="Ephemeral Memory Adapter Active">
              Records are held in memory and will reseed on process restart. Set <code>DATABASE_URL</code> and run <code>npm run db:migrate</code> for permanent PostgreSQL storage.
            </Callout>
          ) : null}
        </section>

        {/* BRD Persona & Permissions Overview */}
        <section className="card" aria-labelledby="governance-title">
          <h2 id="governance-title" style={{ fontSize: "1.1rem" }}>BRD 4.1 &amp; 4.2 Permission Architecture</h2>
          <p className="small muted">
            Every mutation is enforced server-side via session validation and role policy. Client UI restrictions complement but never replace API-level guards.
          </p>
          <div className="stack" style={{ gap: 8, marginTop: 12 }}>
            <div className="between" style={{ padding: "6px 8px", background: "var(--paper)", borderLeft: "3px solid var(--ink)" }}>
              <span className="small"><strong>MD / Administrator:</strong> Full control, user accounts, KB approval, audit</span>
              <Badge tone="brand">MD</Badge>
            </div>
            <div className="between" style={{ padding: "6px 8px", background: "var(--paper)", borderLeft: "3px solid var(--ink)" }}>
              <span className="small"><strong>Sourcing Lead:</strong> Triage, assignments, transitions, exports, KB authoring</span>
              <Badge tone="ok">LEAD</Badge>
            </div>
            <div className="between" style={{ padding: "6px 8px", background: "var(--paper)", borderLeft: "3px solid var(--ink)" }}>
              <span className="small"><strong>Coordinator:</strong> Owns assigned briefs, requests info, draft revisions</span>
              <Badge tone="info">COORDINATOR</Badge>
            </div>
            <div className="between" style={{ padding: "6px 8px", background: "var(--paper)", borderLeft: "3px solid var(--ink)" }}>
              <span className="small"><strong>Finance / Compliance:</strong> Read-only pipeline valuation, reports, audit</span>
              <Badge tone="neutral">FINANCE</Badge>
            </div>
          </div>
        </section>
      </div>

      {/* ------------------------------------------------ Staff & Role Management */}
      <section className="card" style={{ marginTop: 22 }} aria-labelledby="staff-mgmt-title">
        <div className="between">
          <div>
            <h2 id="staff-mgmt-title" style={{ fontSize: "1.15rem", marginBottom: 2 }}>Staff &amp; Role Management</h2>
            <p className="small muted" style={{ margin: 0 }}>
              {canManageUsers
                ? "Invite staff, manage roles, or deactivate departed team members. Staff onboarding is invitation-only and audited."
                : canInvite
                  ? "Invite operational staff with a time-limited, single-use link. Role administration remains with the Super Admin."
                  : "Staff directory (invitations and role changes are restricted to authorized administrators)."}
            </p>
          </div>
          {!canManageUsers && !canInvite ? (
            <Badge tone="neutral">Admin Only</Badge>
          ) : !canManageUsers ? (
            <Badge tone="info">Delegated invitation access</Badge>
          ) : (
            <Badge tone="brand">{people.length} Accounts Registered</Badge>
          )}
        </div>

        {(canManageUsers || canInvite) ? (
          <>
            {canManageUsers ? (
            <div className="table-wrap" style={{ marginTop: 16 }}>
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Email</th>
                    <th scope="col">BRD Role</th>
                    <th scope="col">Status</th>
                    <th scope="col">MFA</th>
                    <th scope="col">Update Role / State</th>
                  </tr>
                </thead>
                <tbody>
                  {people.map((person) => {
                    const isSelf = person.id === staff.id;
                    return (
                      <tr key={person.id}>
                        <td className="small" style={{ fontWeight: 600 }}>
                          {person.fullName} {isSelf ? <span className="muted">(you)</span> : ""}
                        </td>
                        <td className="small">{person.email}</td>
                        <td className="small">
                          <Badge tone={person.role === "MD" ? "brand" : person.role === "LEAD" ? "ok" : "neutral"}>
                            {person.role}
                          </Badge>
                        </td>
                        <td className="small">
                          {person.isActive ? (
                            <Badge tone="ok">Active</Badge>
                          ) : (
                            <Badge tone="danger">Deactivated</Badge>
                          )}
                        </td>
                        <td className="small">{person.mfaEnabled ? "Enrolled" : "Pending"}</td>
                        <td>
                          <form action={updateStaffAction} className="row" style={{ gap: 6, margin: 0 }}>
                            <input type="hidden" name="staffId" value={person.id} />
                            <select
                              name="role"
                              className="select"
                              defaultValue={person.role}
                              style={{ width: "auto", padding: "4px 8px", fontSize: "0.82rem" }}
                              disabled={isSelf}
                            >
                              {STAFF_ROLES.map((r) => (
                                <option key={r} value={r}>{r}</option>
                              ))}
                            </select>
                            <label className="row" style={{ gap: 4, fontSize: "0.78rem", cursor: "pointer", margin: 0 }}>
                              <input
                                type="checkbox"
                                name="isActive"
                                defaultChecked={person.isActive}
                                disabled={isSelf}
                              />
                              Active
                            </label>
                            <button
                              type="submit"
                              className="btn btn-sm"
                              disabled={isSelf}
                              style={{ padding: "4px 8px", fontSize: "0.78rem" }}
                            >
                              Save
                            </button>
                          </form>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            ) : null}

            {/* Invitation-only staff onboarding */}
            <div style={{ marginTop: 20, paddingTop: 18, borderTop: "1px solid var(--line)" }}>
              <h3 style={{ fontSize: "1rem", marginBottom: 6 }}>Invite Staff Member</h3>
              <p className="small muted">
                Staff accounts are invitation-only. The recipient receives a time-limited link to verify their email and set a password.
                {staff.role === "LEAD" ? " As Admin (delegated), you may invite only operational roles." : ""}
              </p>
              <form action={inviteStaffAction} className="grid grid-4" style={{ gap: 12, alignItems: "end" }}>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="invite-name">Full name</label>
                  <input id="invite-name" name="fullName" className="input" placeholder="e.g. Tariqul Islam" required />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="invite-email">Work email</label>
                  <input id="invite-email" name="email" type="email" className="input" placeholder="name@rexyl.net" required />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="invite-role">Role</label>
                  <select id="invite-role" name="role" className="select" defaultValue={invitableRoles(staff.role)[0] ?? "COORDINATOR"}>
                    {invitableRoles(staff.role).map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="invite-expiry">Invitation link</label>
                  <div className="small muted" style={{ padding: "8px 0" }}>Emailed to the recipient · expires in 48 hours</div>
                </div>
                <div style={{ gridColumn: "1 / -1", display: "flex", justifyContent: "flex-end", marginTop: 4 }}>
                  <button type="submit" className="btn btn-primary btn-sm">Send invitation</button>
                </div>
              </form>

              {invitations.length > 0 ? (
                <div className="table-wrap" style={{ marginTop: 16 }}>
                  <table className="table">
                    <thead>
                      <tr>
                        <th scope="col">Invitee</th>
                        <th scope="col">Role</th>
                        <th scope="col">Invited by</th>
                        <th scope="col">Expires</th>
                        <th scope="col">Status</th>
                        <th scope="col">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invitations.slice(0, 12).map((invitation) => {
                        const expired = !invitation.acceptedAt && new Date(invitation.expiresAt).getTime() <= Date.now();
                        const status = invitation.acceptedAt ? "Accepted" : invitation.revokedAt ? "Revoked" : expired ? "Expired" : "Pending";
                        const canRevoke = !invitation.acceptedAt && !invitation.revokedAt && !expired && (staff.role === "MD" || invitation.invitedBy === staff.id);
                        return (
                          <tr key={invitation.id}>
                            <td className="small">
                              <strong>{invitation.fullName}</strong>
                              <div className="muted">{invitation.email}</div>
                            </td>
                            <td className="small"><Badge tone={invitation.role === "MD" ? "brand" : "neutral"}>{invitation.role}</Badge></td>
                            <td className="small">{invitation.invitedByName ?? "—"}</td>
                            <td className="small muted">{formatDateTime(invitation.expiresAt)}</td>
                            <td className="small">
                              <Badge tone={status === "Pending" ? "warn" : status === "Accepted" ? "ok" : "neutral"}>{status}</Badge>
                            </td>
                            <td className="small">
                              {canRevoke ? (
                                <form action={revokeInvitationAction} style={{ margin: 0 }}>
                                  <input type="hidden" name="invitationId" value={invitation.id} />
                                  <input type="hidden" name="returnTo" value="/desk/settings" />
                                  <button type="submit" className="btn btn-sm" style={{ padding: "3px 7px", fontSize: "0.74rem" }}>Revoke</button>
                                </form>
                              ) : (
                                <span className="muted">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : null}

              {canManageUsers ? (
                <details style={{ marginTop: 16 }}>
                  <summary className="small muted" style={{ cursor: "pointer" }}>Legacy direct staff creation (Super Admin only)</summary>
                  <form action={createStaffAction} className="grid grid-4" style={{ gap: 12, alignItems: "end", marginTop: 12 }}>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="label" htmlFor="new-name">Full name</label>
                      <input id="new-name" name="fullName" className="input" placeholder="e.g. Tariqul Islam" required />
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="label" htmlFor="new-email">Work email</label>
                      <input id="new-email" name="email" type="email" className="input" placeholder="name@rexyl.net" required />
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="label" htmlFor="new-role">Role</label>
                      <select id="new-role" name="role" className="select" defaultValue="COORDINATOR">
                        {STAFF_ROLES.map((r) => (
                          <option key={r} value={r}>{r}</option>
                        ))}
                      </select>
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="label" htmlFor="new-password">Initial password</label>
                      <input id="new-password" name="password" type="password" className="input" placeholder="Min 10 chars" required />
                    </div>
                    <div style={{ gridColumn: "1 / -1", display: "flex", justifyContent: "flex-end", marginTop: 4 }}>
                      <button type="submit" className="btn btn-sm">Create account directly</button>
                    </div>
                  </form>
                </details>
              ) : null}
            </div>
          </>
        ) : (
          <p className="hint" style={{ marginTop: 12, marginBottom: 0 }}>
            User management requires the Managing Director role. Sourcing coordinators and leads can view their assigned tasks and pipeline in their respective workspaces.
          </p>
        )}
      </section>

      {/* ------------------------------------------- Approved Knowledge Base Manager */}
      <section className="card" style={{ marginTop: 22 }} aria-labelledby="kb-mgmt-title">
        <div className="between">
          <div>
            <h2 id="kb-mgmt-title" style={{ fontSize: "1.15rem", marginBottom: 2 }}>
              Approved Knowledge Base &amp; Site Retrieval
            </h2>
            <p className="small muted" style={{ margin: 0 }}>
              The grounded AI message assistant answers exclusively from approved sources in this list. Any factual edits or new entries require authorization.
            </p>
          </div>
          <Badge tone={canWriteKnowledge ? "brand" : "neutral"}>
            {canWriteKnowledge ? "Authoring Enabled" : "Read-Only"}
          </Badge>
        </div>

        <div className="table-wrap" style={{ marginTop: 16 }}>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Slug</th>
                <th scope="col">Title</th>
                <th scope="col">Category</th>
                <th scope="col">Version</th>
                <th scope="col">Status</th>
                <th scope="col">Approved</th>
                {canWriteKnowledge ? <th scope="col">Quick Action</th> : null}
              </tr>
            </thead>
            <tbody>
              {sources.map((src) => (
                <tr key={src.id}>
                  <td className="small" style={{ fontFamily: "monospace" }}>{src.slug}</td>
                  <td className="small" style={{ fontWeight: 600 }}>{src.title}</td>
                  <td className="small"><Badge tone="neutral">{src.category}</Badge></td>
                  <td className="small num">v{src.version}</td>
                  <td className="small">
                    <Badge tone={src.status === "APPROVED" ? "ok" : src.status === "DRAFT" ? "warn" : "neutral"}>
                      {src.status}
                    </Badge>
                  </td>
                  <td className="small muted">{src.approvedOn ? formatDate(src.approvedOn) : "—"}</td>
                  {canWriteKnowledge ? (
                    <td className="small">
                      {src.status === "APPROVED" ? (
                        <form action={saveKbSourceAction} style={{ margin: 0 }}>
                          <input type="hidden" name="sourceId" value={src.id} />
                          <input type="hidden" name="slug" value={src.slug} />
                          <input type="hidden" name="title" value={src.title} />
                          <input type="hidden" name="category" value={src.category} />
                          <input type="hidden" name="body" value={src.body} />
                          <input type="hidden" name="status" value="RETIRED" />
                          <button type="submit" className="btn btn-sm" style={{ padding: "3px 7px", fontSize: "0.74rem" }}>
                            Retire
                          </button>
                        </form>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {canWriteKnowledge ? (
          <div style={{ marginTop: 22, paddingTop: 18, borderTop: "1px solid var(--line)" }}>
            <h3 style={{ fontSize: "1rem", marginBottom: 6 }}>Author / Update Knowledge Source</h3>
            <p className="small muted">
              Add a new source or update an existing slug. Publishing with APPROVED status immediately makes it retrievable by the assistant and retires older versions.
            </p>
            <form action={saveKbSourceAction} className="grid" style={{ gap: 12 }}>
              <div className="grid grid-3" style={{ gap: 12 }}>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="kb-slug">Slug (e.g. knit-capabilities)</label>
                  <input id="kb-slug" name="slug" className="input" placeholder="categories-denim" required />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="kb-title">Source title</label>
                  <input id="kb-title" name="title" className="input" placeholder="e.g. Denim manufacturing specifications" required />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="kb-cat">Category</label>
                  <select id="kb-cat" name="category" className="select" defaultValue="categories">
                    {KB_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="kb-body">Factual approved text</label>
                <textarea
                  id="kb-body"
                  name="body"
                  className="textarea"
                  rows={4}
                  placeholder="Approved factual copy. Do not include unverified price or MOQ commitments."
                  required
                />
              </div>
              <div className="between" style={{ alignItems: "center" }}>
                <label className="row" style={{ gap: 6, margin: 0 }}>
                  <span className="small">Publish state:</span>
                  <select name="status" className="select" defaultValue="APPROVED" style={{ width: "auto" }}>
                    <option value="APPROVED">APPROVED (Immediate retrieval)</option>
                    <option value="DRAFT">DRAFT (Review pending)</option>
                  </select>
                </label>
                <button type="submit" className="btn btn-primary btn-sm">Save knowledge source</button>
              </div>
            </form>
          </div>
        ) : null}
      </section>

      {/* ---------------------------------------------------- Immutable Audit Log */}
      <section className="card" id="audit-section" style={{ marginTop: 22 }} aria-labelledby="audit-title">
        <div className="between">
          <div>
            <h2 id="audit-title" style={{ fontSize: "1.15rem", marginBottom: 2 }}>
              Immutable System Audit Log
            </h2>
            <p className="small muted" style={{ margin: 0 }}>
              {canReadAudit
                ? "Every desk mutation, brief transition, reply, requirement update, and telemetry event is timestamped and attributed."
                : "System audit logs are restricted to the MD and Finance & Compliance roles."}
            </p>
          </div>
          <Badge tone={canReadAudit ? "ok" : "neutral"}>
            {canReadAudit ? `${auditLogs.length} Recent Records` : "Restricted"}
          </Badge>
        </div>

        {canReadAudit ? (
          auditLogs.length === 0 ? (
            <p className="small muted" style={{ marginTop: 14 }}>No audit entries recorded yet.</p>
          ) : (
            <div className="table-wrap" style={{ marginTop: 14 }}>
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Time</th>
                    <th scope="col">Actor</th>
                    <th scope="col">Action</th>
                    <th scope="col">Entity</th>
                    <th scope="col">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="small muted num" style={{ whiteSpace: "nowrap" }}>
                        {formatDateTime(log.createdAt)}
                      </td>
                      <td className="small">
                        <strong>{log.actorName ?? log.actorType}</strong>
                        {log.actorId ? <span className="muted" style={{ display: "block", fontSize: "0.72rem" }}>{log.actorId.slice(0, 8)}</span> : null}
                      </td>
                      <td className="small"><code style={{ fontSize: "0.82rem" }}>{log.action}</code></td>
                      <td className="small">
                        <Badge tone="neutral">{log.entityType}</Badge>
                        {log.entityId ? <span className="muted" style={{ display: "block", fontSize: "0.72rem" }}>{log.entityId.slice(0, 8)}</span> : null}
                      </td>
                      <td className="small" style={{ maxWidth: 360, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {log.after ? JSON.stringify(log.after) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : (
          <p className="hint" style={{ marginTop: 12, marginBottom: 0 }}>
            Audit verification requires the MD or FINANCE role per compliance standards.
          </p>
        )}
      </section>

      {/* ---------------------------------------------------- Role Matrix & BRD Access */}
      <section className="card" style={{ marginTop: 22 }} aria-labelledby="roles-title">
        <h2 id="roles-title" style={{ fontSize: "1.15rem" }}>Role Access Directory &amp; Matrix</h2>
        <p className="small muted">
          Alignment across public buyers, business coordinators, sourcing leads, finance auditors, and Managing Director administration.
        </p>

        <div className="grid grid-2" style={{ gap: 14, margin: "16px 0 20px" }}>
          {ROLE_DIRECTORY.map((dir) => (
            <div
              key={dir.code}
              className="card card-flat"
              style={{ borderLeft: "4px solid var(--red)", padding: 14 }}
            >
              <div className="between" style={{ marginBottom: 4 }}>
                <strong style={{ fontSize: "0.92rem" }}>{dir.title}</strong>
                <Badge tone="brand">{dir.brdLabel}</Badge>
              </div>
              <p className="small muted" style={{ margin: 0 }}>{dir.scopeSummary}</p>
            </div>
          ))}
        </div>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Permission Key</th>
                {STAFF_ROLES.map((role) => (
                  <th key={role} scope="col">{role}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PERMISSIONS.map((permission) => (
                <tr key={permission}>
                  <td className="small" style={{ fontFamily: "monospace" }}>{permission}</td>
                  {STAFF_ROLES.map((role) => (
                    <td key={role} className="small">
                      {ROLE_PERMISSIONS[role].includes(permission) ? (
                        <span style={{ color: "var(--ok)", fontWeight: 700 }}>✓</span>
                      ) : (
                        <span style={{ color: "var(--muted)" }}>—</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
