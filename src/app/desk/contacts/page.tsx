import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { getRepo } from "@/lib/repo-index";
import { can } from "@/domain/permissions";
import { EmptyState } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { createContactAction, updateContactAction } from "@/app/desk/actions";
import { noticeFrom, single } from "@/lib/notices";

export const metadata: Metadata = { title: "Contacts — Rexyl Desk", robots: { index: false } };

export default async function ContactsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const staff = await requireStaff();
  const params = await searchParams;
  const q = single(params, "q") ?? "";
  const notice = noticeFrom(params);
  const repo = await getRepo();
  const [contacts, companies] = await Promise.all([repo.listContacts(q || undefined), repo.listCompanies()]);
  const mayWrite = can(staff.role, "contact.write");

  return (
    <>
      <div className="desk-head">
        <div>
          <p className="eyebrow" style={{ marginBottom: 4 }}>People</p>
          <h1 style={{ marginBottom: 4 }}>Contacts</h1>
          <p className="muted num" style={{ margin: 0 }}>{contacts.length} contact{contacts.length === 1 ? "" : "s"} across {new Set(contacts.map((c) => c.companyId)).size} companies.</p>
        </div>
      </div>

      {notice ? (
        <div className={notice.tone === "error" ? "callout callout-danger" : "callout callout-ok"} role="status" style={{ marginBottom: 16 }}>
          <p className="small" style={{ margin: 0 }}>{notice.message}</p>
        </div>
      ) : null}

      <div className="desk-grid">
        <div className="stack">
          <form method="get" className="card card-flat" style={{ padding: 14 }}>
            <div className="row" style={{ alignItems: "end" }}>
              <div className="field" style={{ flex: "1 1 240px", marginBottom: 0 }}>
                <label className="label" htmlFor="q">Search contacts</label>
                <input id="q" name="q" className="input" defaultValue={q} placeholder="Name, email or company" />
              </div>
              <button className="btn btn-primary btn-sm" type="submit">Search</button>
              <Link href="/desk/contacts" className="btn btn-ghost btn-sm">Reset</Link>
            </div>
          </form>

          {contacts.length === 0 ? (
            <EmptyState title="No contacts found." body="Contacts are created with the first brief, or manually on a company." />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr><th scope="col">Name</th><th scope="col">Company</th><th scope="col">Email</th><th scope="col">Role</th><th scope="col">Created</th></tr>
                </thead>
                <tbody>
                  {contacts.map((contact) => (
                    <tr key={contact.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>
                          {contact.fullName}{contact.isPrimary ? <span className="small muted"> · primary</span> : null}
                        </div>
                        {mayWrite ? (
                          <details style={{ marginTop: 4 }}>
                            <summary className="small muted" style={{ cursor: "pointer" }}>Edit</summary>
                            <form action={updateContactAction} style={{ marginTop: 8, minWidth: 260 }}>
                              <input type="hidden" name="contactId" value={contact.id} />
                              <input type="hidden" name="returnTo" value="/desk/contacts" />
                              <div className="field" style={{ marginBottom: 8 }}>
                                <label className="label" htmlFor={`edit-fn-${contact.id}`}>Name</label>
                                <input id={`edit-fn-${contact.id}`} name="fullName" className="input" defaultValue={contact.fullName} required minLength={2} maxLength={200} />
                              </div>
                              <div className="field" style={{ marginBottom: 8 }}>
                                <label className="label" htmlFor={`edit-em-${contact.id}`}>Email</label>
                                <input id={`edit-em-${contact.id}`} name="email" className="input" type="email" defaultValue={contact.email} required maxLength={254} />
                              </div>
                              <div className="grid grid-2" style={{ gap: 8 }}>
                                <div className="field" style={{ marginBottom: 8 }}>
                                  <label className="label" htmlFor={`edit-rt-${contact.id}`}>Role</label>
                                  <input id={`edit-rt-${contact.id}`} name="roleTitle" className="input" defaultValue={contact.roleTitle ?? ""} maxLength={120} />
                                </div>
                                <div className="field" style={{ marginBottom: 8 }}>
                                  <label className="label" htmlFor={`edit-ph-${contact.id}`}>Phone</label>
                                  <input id={`edit-ph-${contact.id}`} name="phone" className="input" defaultValue={contact.phone ?? ""} maxLength={40} />
                                </div>
                              </div>
                              <label className="check" style={{ margin: "0 0 8px" }}>
                                <input type="checkbox" name="isPrimary" defaultChecked={contact.isPrimary} />
                                <span className="small">Primary contact</span>
                              </label>
                              <button className="btn btn-primary btn-sm" type="submit">Save</button>
                            </form>
                          </details>
                        ) : null}
                      </td>
                      <td className="small">{contact.companyId ? <Link href={`/desk/companies/${contact.companyId}`}>{contact.companyName ?? "Company"}</Link> : "—"}</td>
                      <td className="small"><a href={`mailto:${contact.email}`}>{contact.email}</a></td>
                      <td className="small">{contact.roleTitle ?? "—"}</td>
                      <td className="small muted num">{formatDate(contact.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {mayWrite ? (
          <aside>
            <section className="card">
              <h2 style={{ fontSize: "1.05rem" }}>Add a contact</h2>
              <form action={createContactAction}>
                <input type="hidden" name="returnTo" value="/desk/contacts" />
                <div className="field">
                  <label className="label" htmlFor="companyId">Company</label>
                  <select id="companyId" name="companyId" className="select" defaultValue="">
                    <option value="">No company</option>
                    {companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label className="label" htmlFor="fullName">Name</label>
                  <input id="fullName" name="fullName" className="input" required minLength={2} maxLength={200} />
                </div>
                <div className="field">
                  <label className="label" htmlFor="email">Email</label>
                  <input id="email" name="email" className="input" type="email" required maxLength={254} />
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
                <button className="btn btn-primary btn-sm" type="submit">Add contact</button>
              </form>
            </section>
          </aside>
        ) : null}
      </div>
    </>
  );
}
