import { DismissibleNotice } from "@/components/dismissible-notice";
import type { Metadata } from "next";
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
} from "@/domain/permissions";
import { KB_CATEGORIES } from "@/lib/types";
import { Badge, Callout } from "@/components/ui";
import { AdminEmailTestForm } from "@/components/admin-email-test-form";
import { getCatalogueStoreReady } from "@/lib/catalogue-store";
import { PendingButton } from "@/components/pending-button";
import { formatDate, formatDateTime } from "@/lib/format";
import { noticeFrom } from "@/lib/notices";
import { createStaffAction, inviteStaffAction, revokeInvitationAction, saveKbSourceAction, updateStaffAction } from "@/app/admin/actions";

export const metadata: Metadata = { title: "Settings & Governance — Rexyl Admin", robots: { index: false, follow: false } };

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const staff = await requireStaff("/admin/settings");
  const params = await searchParams;
  const notice = noticeFrom(params);
  const repo = await getRepo();
  const cataloguePersistence = (await getCatalogueStoreReady()).persistenceInfo;
  const catalogueModeLabel =
    cataloguePersistence.mode === "postgres"
      ? "PostgreSQL snapshot"
      : cataloguePersistence.mode === "local-disk"
        ? "Local durable JSON"
        : "In-memory (test mode)";

  const canManageUsers = can(staff.role, "user.manage");
  const canInvite = canInviteStaff(staff.role);
  const canWriteKnowledge = can(staff.role, "knowledge.write");
  const canReadAudit = can(staff.role, "audit.read");

  const [people, invitations, bootstrap, sources, auditLogs] = await Promise.all([
    canManageUsers ? repo.listAllStaff() : Promise.resolve([]),
    canInvite ? repo.listStaffInvitations() : Promise.resolve([]),
    canManageUsers ? repo.getBootstrapState() : Promise.resolve(null),
    can(staff.role, "knowledge.read")
      ? canWriteKnowledge
        ? repo.listAllKbSources()
        : repo.listApprovedSources()
      : Promise.resolve([]),
    canReadAudit ? repo.listAuditLogs(30) : Promise.resolve([]),
  ]);

  return (
    <>
      <div className="desk-head">
        <div>
          <h1 style={{ marginBottom: 4 }}>Settings &amp; governance</h1>
          <p className="muted" style={{ margin: 0 }}>
            Two-role access control, runtime state, approved knowledge sources{canReadAudit ? ", and immutable audit logs" : ""}.
          </p>
        </div>
        <div className="row">
          <a href="/api/health" className="btn btn-sm" target="_blank" rel="noopener noreferrer">API health</a>
          {staff.role === "MD" && can(staff.role, "export.run") ? (
            <a href="/api/admin/backup" className="btn btn-sm" download>Download backup (JSON)</a>
          ) : null}
          {canReadAudit ? <a href="#audit-section" className="btn btn-sm">Audit log</a> : null}
        </div>
      </div>

      {notice ? (
        <DismissibleNotice message={notice.message} tone={notice.tone === "error" ? "error" : "ok"} style={{ marginBottom: 18 }} />
      ) : null}

      <div className="grid grid-2">
        <section className="card" aria-labelledby="runtime-title">
          <h2 id="runtime-title" style={{ fontSize: "1.08rem" }}>Runtime &amp; security state</h2>
          <ul className="stack" style={{ listStyle: "none", padding: 0, margin: "14px 0 0" }}>
            <li className="between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
              <span className="small">Storage adapter</span>
              <Badge tone={repo.kind === "postgres" ? "ok" : "info"}>
                {repo.kind === "postgres" ? "PostgreSQL (Production)" : "Local Durable Store (REXYL_DATA_DIR / .rexyl-data)"}
              </Badge>
            </li>
            <li className="between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
              <span className="small">Catalogue persistence</span>
              <Badge tone={cataloguePersistence.mode === "postgres" ? "ok" : cataloguePersistence.mode === "local-disk" ? "info" : "warn"}>
                {catalogueModeLabel}
              </Badge>
            </li>
            <li className="between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
              <span className="small">Finance &amp; commercial billing</span>
              <Badge tone={config.flags.finance ? "ok" : "neutral"} dot>
                {config.flags.finance ? "Active" : "Inactive (Staged)"}
              </Badge>
            </li>
            <li className="between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
              <span className="small">Assistant retrieval</span>
              <Badge tone={config.flags.assistant ? "ok" : "neutral"}>
                {!config.flags.assistant ? "Disabled" : config.assistant.apiKey ? "AI + approved retrieval" : "Approved retrieval only"}
              </Badge>
            </li>
            <li className="between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
              <span className="small">Current session</span>
              <Badge tone={staff.role === "MD" ? "brand" : "info"}>
                {staff.fullName} ({staff.role === "MD" ? "Super Admin" : "Admin"})
              </Badge>
            </li>
            <li className="between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
              <span className="small">Email delivery</span>
              <Badge tone={config.email.provider && config.email.apiKey ? "ok" : "warn"}>
                {config.email.provider && config.email.apiKey
                  ? `${config.email.provider.toUpperCase()} (${config.email.from})`
                  : "Console log (set EMAIL_PROVIDER + EMAIL_API_KEY)"}
              </Badge>
            </li>
            <li className="between" style={{ borderBottom: bootstrap ? "1px solid var(--line)" : undefined, paddingBottom: 8 }}>
              <span className="small">MFA enforcement</span>
              <Badge tone={staff.mfaEnabled ? "ok" : "warn"}>{staff.mfaEnabled ? "Enrolled" : "Not enrolled"}</Badge>
            </li>
            {bootstrap ? (
              <li className="between" style={{ paddingBottom: 8 }}>
                <span className="small">Super Admin bootstrap</span>
                <Badge tone={bootstrap.enabled ? "warn" : "ok"}>
                  {bootstrap.enabled ? "Awaiting provisioning" : bootstrap.completedAt ? "Completed & locked" : "Locked"}
                </Badge>
              </li>
            ) : null}
          </ul>
          {repo.kind === "memory" ? (
            <div style={{ marginTop: 12 }}>
              <Callout tone="info" title="Local durable persistence active (.rexyl-data/)">
                Submitted briefs, companies, registered buyers, approvals and catalogue edits are written atomically to <code>.rexyl-data/</code> (override with <code>REXYL_DATA_DIR</code>) with a rolling <code>.bak</code> backup, so they survive local restarts and reboots. For multi-user cloud production, configure <code>DATABASE_URL</code> (PostgreSQL) and run <code>npm run db:migrate</code>.
              </Callout>
            </div>
          ) : (
            <div style={{ marginTop: 12 }}>
              <Callout tone="info" title="PostgreSQL persistence active">
                Desk records use relational tables and catalogue edits are saved to the durable <code>catalogue_state_snapshots</code> table (migration 0022), so both survive redeploys and container restarts.
              </Callout>
            </div>
          )}
          {cataloguePersistence.lastError ? (
            <div style={{ marginTop: 10 }}>
              <Callout tone="warn" title="Catalogue persistence warning">
                {cataloguePersistence.lastError}
              </Callout>
            </div>
          ) : null}
          {staff.role === "MD" ? (
            <AdminEmailTestForm
              defaultEmail={staff.email}
              providerConfigured={Boolean(config.email.provider && config.email.apiKey)}
            />
          ) : null}
        </section>

        <section className="card" aria-labelledby="governance-title">
          <h2 id="governance-title" style={{ fontSize: "1.08rem" }}>Two-role permission architecture</h2>
          <p className="small muted">
            Every mutation is enforced server-side via session validation and role policy. Confidential governance, finance, audit logs, and value analytics stay strictly at the Super Admin (MD/CEO) level.
          </p>
          <div className="stack" style={{ gap: 10, marginTop: 12 }}>
            {ROLE_DIRECTORY.filter((dir) => dir.code !== "PUBLIC_BUYER").map((dir) => (
              <div key={dir.code} className="role-summary-item">
                <div className="between" style={{ marginBottom: 4 }}>
                  <strong className="small">{dir.title}</strong>
                  <Badge tone={dir.code === "MD" ? "brand" : "info"}>
                    {dir.code === "MD" ? "Super Admin" : "Admin"}
                  </Badge>
                </div>
                <p className="small muted" style={{ margin: 0 }}>{dir.scopeSummary}</p>
              </div>
            ))}
            <p className="hint" style={{ margin: 0 }}>
              Finance and interconnected commercial billing remain inactive (<code>FINANCE_ENABLED=false</code>) and accessible only to Super Admin (MD/CEO) when staged or activated.
            </p>
          </div>
        </section>
      </div>

      {/* Staff & Role Management */}
      <section className="card" style={{ marginTop: 22 }} aria-labelledby="staff-mgmt-title">
        <div className="between">
          <div>
            <h2 id="staff-mgmt-title" style={{ fontSize: "1.12rem", marginBottom: 2 }}>Staff &amp; role management</h2>
            <p className="small muted" style={{ margin: 0 }}>
              {canManageUsers
                ? "Invite staff, assign Super Admin or Admin roles, or deactivate accounts. Onboarding is invitation-only and audited."
                : "Staff directory, invitations and role changes are restricted to the Super Admin (MD/CEO)."}
            </p>
          </div>
          {!canManageUsers && !canInvite ? (
            <Badge tone="neutral">Super Admin only</Badge>
          ) : (
            <Badge tone="brand">{people.length} accounts</Badge>
          )}
        </div>

        {canManageUsers || canInvite ? (
          <>
            {canManageUsers ? (
              <div className="table-wrap" style={{ marginTop: 16 }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">Name</th>
                      <th scope="col">Email</th>
                      <th scope="col">Role</th>
                      <th scope="col">Status</th>
                      <th scope="col">MFA</th>
                      <th scope="col">Update role / status</th>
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
                            <Badge tone={person.role === "MD" ? "brand" : "info"}>
                              {person.role === "MD" ? "Super Admin (MD)" : "Admin"}
                            </Badge>
                          </td>
                          <td className="small">
                            {person.isActive ? <Badge tone="ok">Active</Badge> : <Badge tone="danger">Deactivated</Badge>}
                          </td>
                          <td className="small">{person.mfaEnabled ? "Enrolled" : "Pending"}</td>
                          <td>
                            <form action={updateStaffAction} className="row" style={{ gap: 6, margin: 0 }}>
                              <input type="hidden" name="staffId" value={person.id} />
                              <input type="hidden" name="returnTo" value="/admin/settings" />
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
                                <input type="checkbox" name="isActive" defaultChecked={person.isActive} disabled={isSelf} />
                                Active
                              </label>
                              <PendingButton
                                className="btn btn-sm"
                                disabled={isSelf}
                                pendingText="…"
                                style={{ padding: "4px 8px", fontSize: "0.78rem" }}
                              >
                                Save
                              </PendingButton>
                            </form>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : null}

            <div style={{ marginTop: 20, paddingTop: 18, borderTop: "1px solid var(--line)" }}>
              <h3 style={{ fontSize: "1rem", marginBottom: 6 }}>Invite staff member</h3>
              <p className="small muted">
                Staff accounts are invitation-only. Only the Super Admin (MD/CEO) can invite staff and assign either <code>MD</code> (Super Admin) or <code>ADMIN</code> (Admin).
              </p>
              <form action={inviteStaffAction} className="grid grid-4" style={{ gap: 12, alignItems: "end" }}>
                <input type="hidden" name="returnTo" value="/admin/settings" />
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
                  <select id="invite-role" name="role" className="select" defaultValue={invitableRoles(staff.role)[0] ?? "ADMIN"}>
                    {invitableRoles(staff.role).map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label">Invitation link</label>
                  <div className="small muted" style={{ padding: "8px 0" }}>Emailed · expires in 48 hours</div>
                </div>
                <div style={{ gridColumn: "1 / -1", display: "flex", justifyContent: "flex-end", marginTop: 4 }}>
                  <PendingButton pendingText="Sending invitation…">Send invitation</PendingButton>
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
                            <td className="small muted num">{formatDateTime(invitation.expiresAt)}</td>
                            <td className="small">
                              <Badge tone={status === "Pending" ? "warn" : status === "Accepted" ? "ok" : "neutral"}>{status}</Badge>
                            </td>
                            <td className="small">
                              {canRevoke ? (
                                <form action={revokeInvitationAction} style={{ margin: 0 }}>
                                  <input type="hidden" name="invitationId" value={invitation.id} />
                                  <input type="hidden" name="returnTo" value="/admin/settings" />
                                  <PendingButton className="btn btn-sm" pendingText="…" style={{ padding: "3px 7px", fontSize: "0.74rem" }}>Revoke</PendingButton>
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
                  <summary className="small muted" style={{ cursor: "pointer" }}>Direct staff creation (Super Admin only)</summary>
                  <form action={createStaffAction} className="grid grid-4" style={{ gap: 12, alignItems: "end", marginTop: 12 }}>
                    <input type="hidden" name="returnTo" value="/admin/settings" />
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
                      <select id="new-role" name="role" className="select" defaultValue="ADMIN">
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
                      <PendingButton className="btn btn-sm" pendingText="Creating…">Create account directly</PendingButton>
                    </div>
                  </form>
                </details>
              ) : null}
            </div>
          </>
        ) : (
          <p className="hint" style={{ marginTop: 12, marginBottom: 0 }}>
            User management requires the Super Admin (MD/CEO) role. Admin staff operate the desk while invitations, role changes and audit logs stay restricted to Super Admin.
          </p>
        )}
      </section>

      {/* Approved Knowledge Base Manager */}
      <section className="card" style={{ marginTop: 22 }} aria-labelledby="kb-mgmt-title">
        <div className="between">
          <div>
            <h2 id="kb-mgmt-title" style={{ fontSize: "1.12rem", marginBottom: 2 }}>
              Approved knowledge base &amp; site retrieval
            </h2>
            <p className="small muted" style={{ margin: 0 }}>
              The grounded message assistant answers exclusively from approved sources in this list.
            </p>
          </div>
          <Badge tone={canWriteKnowledge ? "brand" : "neutral"}>
            {canWriteKnowledge ? "Authoring enabled" : "Read-only"}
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
                {canWriteKnowledge ? <th scope="col">Action</th> : null}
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
                          <input type="hidden" name="returnTo" value="/admin/settings" />
                          <input type="hidden" name="sourceId" value={src.id} />
                          <input type="hidden" name="slug" value={src.slug} />
                          <input type="hidden" name="title" value={src.title} />
                          <input type="hidden" name="category" value={src.category} />
                          <input type="hidden" name="body" value={src.body} />
                          <input type="hidden" name="status" value="RETIRED" />
                          <PendingButton className="btn btn-sm" pendingText="…" style={{ padding: "3px 7px", fontSize: "0.74rem" }}>
                            Retire
                          </PendingButton>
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
            <h3 style={{ fontSize: "1rem", marginBottom: 6 }}>Author / update knowledge source</h3>
            <form action={saveKbSourceAction} className="grid" style={{ gap: 12 }}>
              <input type="hidden" name="returnTo" value="/admin/settings" />
              <div className="grid grid-3" style={{ gap: 12 }}>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="kb-slug">Slug</label>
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
                <PendingButton pendingText="Saving…">Save knowledge source</PendingButton>
              </div>
            </form>
          </div>
        ) : null}
      </section>

      {/* Immutable Audit Log */}
      <section className="card" id="audit-section" style={{ marginTop: 22 }} aria-labelledby="audit-title">
        <div className="between">
          <div>
            <h2 id="audit-title" style={{ fontSize: "1.12rem", marginBottom: 2 }}>
              Immutable system audit log
            </h2>
            <p className="small muted" style={{ margin: 0 }}>
              {canReadAudit
                ? "Every desk mutation, brief transition, reply, requirement update, and telemetry event is timestamped and attributed."
                : "System audit logs are restricted to the Super Admin (MD/CEO) role."}
            </p>
          </div>
          <Badge tone={canReadAudit ? "ok" : "neutral"}>
            {canReadAudit ? `${auditLogs.length} recent records` : "Restricted"}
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
            Audit verification requires the Super Admin (MD/CEO) role.
          </p>
        )}
      </section>

      {/* Role Matrix */}
      <section className="card" style={{ marginTop: 22 }} aria-labelledby="roles-title">
        <h2 id="roles-title" style={{ fontSize: "1.12rem" }}>Role access directory &amp; matrix</h2>
        <p className="small muted">
          Alignment across public buyers, Admin operations, and Super Admin (MD/CEO) governance.
        </p>

        <div className="grid grid-2" style={{ gap: 14, margin: "16px 0 20px" }}>
          {ROLE_DIRECTORY.map((dir) => (
            <div key={dir.code} className="role-summary-item">
              <div className="between" style={{ marginBottom: 4 }}>
                <strong style={{ fontSize: "0.92rem" }}>{dir.title}</strong>
                <Badge tone={dir.code === "MD" ? "brand" : dir.code === "ADMIN" ? "info" : "neutral"}>{dir.brdLabel}</Badge>
              </div>
              <p className="small muted" style={{ margin: 0 }}>{dir.scopeSummary}</p>
            </div>
          ))}
        </div>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Permission key</th>
                {STAFF_ROLES.map((role) => (
                  <th key={role} scope="col">{role === "MD" ? "Super Admin (MD)" : "Admin"}</th>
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
