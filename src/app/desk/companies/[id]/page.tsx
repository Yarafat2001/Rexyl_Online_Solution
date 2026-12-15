import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { getRepo } from "@/lib/repo-index";
import { can } from "@/domain/permissions";
import { Badge, Progress, StageBadge } from "@/components/ui";
import { formatDate, formatDateTime, formatMoney, relativeTime, requirementSummary } from "@/lib/format";
import { createContactAction, logActivityAction, updateCompanyAction, updateCompanyOwnerAction, updateContactAction } from "@/app/desk/actions";
import { noticeFrom } from "@/lib/notices";

export const metadata: Metadata = { title: "Company — Rexyl Desk", robots: { index: false } };

export default async function CompanyDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const staff = await requireStaff();
  const { id } = await params;
  const query = await searchParams;
  const notice = noticeFrom(query);
  const repo = await getRepo();

  const company = await repo.getCompany(id);
  if (!company) notFound();

  const [contacts, briefs, activities, tasks, people] = await Promise.all([
    repo.listContacts(),
    repo.listBriefs({ limit: 200 }),
    repo.listActivities({ companyId: id, limit: 20 }),
    repo.listTasks({ companyId: id, limit: 20 }),
    repo.listStaff(),
  ]);
  const companyContacts = contacts.filter((contact) => contact.companyId === id);
  const companyBriefs = briefs.items.filter((brief) => brief.companyId === id);
  const mayValue = can(staff.role, "value.read");
  const mayWrite = can(staff.role, "company.write");
  const mayContact = can(staff.role, "contact.write");
  const mayNote = can(staff.role, "activity.write");

  return (
    <>
      <div className="desk-head">
        <div>
          <p className="eyebrow" style={{ marginBottom: 4 }}><Link href="/desk/companies">Companies</Link> / {company.name}</p>
          <h1 style={{ marginBottom: 4 }}>{company.name}</h1>
          <p className="muted" style={{ margin: 0 }}>
            {company.countryCode}{company.website ? ` · ${company.website}` : ""}{company.industry ? ` · ${company.industry}` : ""} · created {formatDate(company.createdAt)}
          </p>
        </div>
        <div className="row">
          <Badge tone="info">{company.contactCount} contacts</Badge>
          <Badge>{company.briefCount} briefs</Badge>
          <Badge tone="ok">{company.qualifiedCount} qualified</Badge>
        </div>
      </div>

      {notice ? (
        <div className={notice.tone === "error" ? "callout callout-danger" : "callout callout-ok"} role="status" style={{ marginBottom: 16 }}>
          <p className="small" style={{ margin: 0 }}>{notice.message}</p>
        </div>
      ) : null}

      <div className="stat-grid" style={{ marginBottom: 20 }}>
        <div className="stat"><div className="stat-label">Open pipeline</div><div className="stat-value">{mayValue ? formatMoney(company.openPipelineValue) : "—"}</div></div>
        <div className="stat"><div className="stat-label">Total briefs</div><div className="stat-value">{company.briefCount}</div></div>
        <div className="stat"><div className="stat-label">Qualified</div><div className="stat-value">{company.qualifiedCount}</div></div>
        <div className="stat"><div className="stat-label">Last activity</div><div className="stat-value" style={{ fontSize: "1.05rem" }}>{relativeTime(company.lastActivityAt)}</div></div>
      </div>

      <div className="desk-grid">
        <div className="stack">
          <section className="card" aria-labelledby="briefs-title">
            <h2 id="briefs-title" style={{ fontSize: "1.1rem" }}>Briefs</h2>
            {companyBriefs.length === 0 ? <p className="small muted">No briefs yet.</p> : (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th scope="col">Reference</th><th scope="col">Requirement</th><th scope="col">Stage</th><th scope="col">Owner</th><th scope="col">Updated</th></tr></thead>
                  <tbody>
                    {companyBriefs.map((brief) => (
                      <tr key={brief.id}>
                        <td><Link href={`/desk/briefs/${brief.id}`} style={{ fontWeight: 600 }}>{brief.reference}</Link></td>
                        <td className="small">{requirementSummary(brief.requirements)}</td>
                        <td><StageBadge stage={brief.stage} /></td>
                        <td className="small">{brief.ownerName ?? "—"}</td>
                        <td className="small muted">{relativeTime(brief.lastActivityAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="card" aria-labelledby="contacts-title">
            <div className="between" style={{ marginBottom: 8 }}>
              <h2 id="contacts-title" style={{ fontSize: "1.1rem", marginBottom: 0 }}>Contacts</h2>
              <Link href="/desk/contacts" className="small">All contacts</Link>
            </div>
            {companyContacts.length === 0 ? <p className="small muted">No contacts recorded.</p> : (
              <ul className="stack" style={{ listStyle: "none", padding: 0, margin: 0 }}>
                {companyContacts.map((contact) => (
                  <li key={contact.id} style={{ borderBottom: "1px solid var(--line)", paddingBottom: 10 }}>
                    <div className="between">
                      <div>
                        <p className="small" style={{ margin: 0, fontWeight: 600 }}>{contact.fullName} {contact.isPrimary ? <Badge tone="brand">Primary</Badge> : null}</p>
                        <p className="hint" style={{ margin: 0 }}>{contact.roleTitle ?? "—"} · {contact.email}{contact.phone ? ` · ${contact.phone}` : ""}</p>
                      </div>
                    </div>
                    {mayContact ? (
                      <details style={{ marginTop: 6 }}>
                        <summary className="small muted" style={{ cursor: "pointer" }}>Edit contact</summary>
                        <form action={updateContactAction} style={{ marginTop: 8 }}>
                          <input type="hidden" name="contactId" value={contact.id} />
                          <input type="hidden" name="returnTo" value={`/desk/companies/${company.id}`} />
                          <div className="grid grid-2">
                            <div className="field">
                              <label className="label" htmlFor={`c-name-${contact.id}`}>Name</label>
                              <input id={`c-name-${contact.id}`} name="fullName" className="input" defaultValue={contact.fullName} required minLength={2} maxLength={200} />
                            </div>
                            <div className="field">
                              <label className="label" htmlFor={`c-email-${contact.id}`}>Email</label>
                              <input id={`c-email-${contact.id}`} name="email" className="input" type="email" defaultValue={contact.email} required maxLength={254} />
                            </div>
                            <div className="field">
                              <label className="label" htmlFor={`c-role-${contact.id}`}>Role</label>
                              <input id={`c-role-${contact.id}`} name="roleTitle" className="input" defaultValue={contact.roleTitle ?? ""} maxLength={120} />
                            </div>
                            <div className="field">
                              <label className="label" htmlFor={`c-phone-${contact.id}`}>Phone</label>
                              <input id={`c-phone-${contact.id}`} name="phone" className="input" defaultValue={contact.phone ?? ""} maxLength={40} />
                            </div>
                          </div>
                          <label className="check" style={{ margin: "0 0 8px" }}>
                            <input type="checkbox" name="isPrimary" defaultChecked={contact.isPrimary} />
                            <span className="small">Primary contact</span>
                          </label>
                          <button className="btn btn-sm" type="submit">Save contact</button>
                        </form>
                      </details>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}

            {mayContact ? (
              <form action={createContactAction} style={{ marginTop: 12, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
                <input type="hidden" name="companyId" value={company.id} />
                <input type="hidden" name="returnTo" value={`/desk/companies/${company.id}`} />
                <div className="grid grid-2">
                  <div className="field">
                    <label className="label" htmlFor="fullName">Name</label>
                    <input id="fullName" name="fullName" className="input" required minLength={2} maxLength={200} />
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="email">Email</label>
                    <input id="email" name="email" className="input" type="email" required maxLength={254} />
                  </div>
                </div>
                <div className="grid grid-2">
                  <div className="field">
                    <label className="label" htmlFor="roleTitle">Role</label>
                    <input id="roleTitle" name="roleTitle" className="input" maxLength={120} />
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="phone">Phone</label>
                    <input id="phone" name="phone" className="input" maxLength={40} />
                  </div>
                </div>
                <button className="btn btn-sm" type="submit">Add contact</button>
              </form>
            ) : null}
          </section>

          <section className="card" aria-labelledby="activity-title">
            <h2 id="activity-title" style={{ fontSize: "1.1rem" }}>Activity</h2>
            {activities.length === 0 ? <p className="small muted">No activity recorded.</p> : (
              <ul className="timeline">
                {activities.map((activity) => (
                  <li key={activity.id}>
                    <time dateTime={activity.occurredAt}>{formatDateTime(activity.occurredAt)}</time>
                    <div>
                      <p className="small" style={{ margin: 0 }}><strong>{activity.type}</strong> · {activity.ownerName ?? "Unknown"}</p>
                      {activity.subject ? <p className="small" style={{ margin: 0 }}>{activity.subject}</p> : null}
                      {activity.body ? <p className="small muted" style={{ margin: 0 }}>{activity.body}</p> : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {mayNote ? (
              <form action={logActivityAction} style={{ marginTop: 12, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
                <input type="hidden" name="companyId" value={company.id} />
                <input type="hidden" name="returnTo" value={`/desk/companies/${company.id}`} />
                <div className="field">
                  <label className="label" htmlFor="subject">Subject</label>
                  <input id="subject" name="subject" className="input" maxLength={200} />
                </div>
                <div className="field">
                  <label className="label" htmlFor="body">Note</label>
                  <textarea id="body" name="body" className="textarea" maxLength={20000} />
                </div>
                <button className="btn btn-sm" type="submit">Save note</button>
              </form>
            ) : null}
          </section>
        </div>

        <aside className="stack">
          <section className="card">
            <h2 style={{ fontSize: "1.05rem" }}>Account owner</h2>
            <p className="small">Current: <strong>{company.ownerName ?? "unassigned"}</strong></p>
            {mayWrite ? (
              <>
                <form action={updateCompanyOwnerAction}>
                  <input type="hidden" name="companyId" value={company.id} />
                  <input type="hidden" name="returnTo" value={`/desk/companies/${company.id}`} />
                  <div className="field">
                    <label className="label" htmlFor="ownerId">Owner</label>
                    <select id="ownerId" name="ownerId" className="select" defaultValue={company.ownerId ?? ""}>
                      <option value="">Unassigned</option>
                      {people.map((person) => <option key={person.id} value={person.id}>{person.fullName}</option>)}
                    </select>
                  </div>
                  <button className="btn btn-sm" type="submit">Update owner</button>
                </form>
                <details style={{ marginTop: 14, borderTop: "1px solid var(--line)", paddingTop: 10 }}>
                  <summary className="small" style={{ cursor: "pointer", fontWeight: 600 }}>Edit company details</summary>
                  <form action={updateCompanyAction} style={{ marginTop: 10 }}>
                    <input type="hidden" name="companyId" value={company.id} />
                    <input type="hidden" name="returnTo" value={`/desk/companies/${company.id}`} />
                    <div className="field">
                      <label className="label" htmlFor="co-name">Company name</label>
                      <input id="co-name" name="name" className="input" defaultValue={company.name} required minLength={2} maxLength={200} />
                    </div>
                    <div className="field">
                      <label className="label" htmlFor="co-country">Country code</label>
                      <input id="co-country" name="countryCode" className="input" defaultValue={company.countryCode} required maxLength={2} />
                    </div>
                    <div className="field">
                      <label className="label" htmlFor="co-website">Website</label>
                      <input id="co-website" name="website" className="input" defaultValue={company.website ?? ""} maxLength={253} />
                    </div>
                    <div className="field">
                      <label className="label" htmlFor="co-industry">Industry</label>
                      <input id="co-industry" name="industry" className="input" defaultValue={company.industry ?? ""} maxLength={120} />
                    </div>
                    <button className="btn btn-primary btn-sm" type="submit">Save details</button>
                  </form>
                </details>
              </>
            ) : null}
          </section>

          <section className="card">
            <h2 style={{ fontSize: "1.05rem" }}>Open tasks</h2>
            {tasks.filter((task) => task.status !== "DONE" && task.status !== "CANCELLED").length === 0 ? (
              <p className="small muted" style={{ margin: 0 }}>No open tasks for this account.</p>
            ) : (
              <ul className="stack" style={{ listStyle: "none", padding: 0, margin: 0, gap: 8 }}>
                {tasks.filter((task) => task.status !== "DONE" && task.status !== "CANCELLED").map((task) => (
                  <li key={task.id} className="small" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 6 }}>
                    {task.title}
                    <span className="hint" style={{ display: "block" }}>{task.assigneeName ?? "Unassigned"}{task.dueAt ? ` · due ${formatDate(task.dueAt)}` : ""}</span>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/desk/tasks" className="small">Open task board →</Link>
          </section>

          <section className="card card-flat">
            <h2 style={{ fontSize: "1.05rem" }}>Record quality</h2>
            <Progress value={company.contactCount > 0 && company.ownerId ? 100 : company.contactCount > 0 ? 60 : 25} label="Account completeness" />
            <p className="hint" style={{ marginTop: 6 }}>A complete account has a named owner and at least one primary contact.</p>
          </section>
        </aside>
      </div>
    </>
  );
}
