import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { getRepo } from "@/lib/repo-index";
import { can } from "@/domain/permissions";
import { EmptyState } from "@/components/ui";
import { formatMoney, relativeTime } from "@/lib/format";
import { createCompanyAction } from "@/app/desk/actions";
import { noticeFrom, single } from "@/lib/notices";

export const metadata: Metadata = { title: "Companies — Rexyl Desk", robots: { index: false } };

const COUNTRIES = ["US", "GB", "SE", "NO", "DK", "FI", "DE", "FR", "NL", "IT", "ES", "PL", "AE", "SA", "QA", "KW", "JP", "KR", "SG", "HK", "AU", "CA", "IN", "TR", "BR", "MX", "ZA", "CN", "BD"];

export default async function CompaniesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const staff = await requireStaff();
  const params = await searchParams;
  const q = single(params, "q") ?? "";
  const notice = noticeFrom(params);
  const repo = await getRepo();
  const companies = await repo.listCompanies(q || undefined);
  const mayWrite = can(staff.role, "company.write");
  const mayValue = can(staff.role, "value.read");

  return (
    <>
      <div className="desk-head">
        <div>
          <p className="eyebrow" style={{ marginBottom: 4 }}>Accounts</p>
          <h1 style={{ marginBottom: 4 }}>Companies</h1>
          <p className="muted" style={{ margin: 0 }}>{companies.length} account{companies.length === 1 ? "" : "s"} with a brief or manual record.</p>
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
                <label className="label" htmlFor="q">Search companies</label>
                <input id="q" name="q" className="input" defaultValue={q} placeholder="Name or domain" />
              </div>
              <button className="btn btn-primary btn-sm" type="submit">Search</button>
              <Link href="/desk/companies" className="btn btn-ghost btn-sm">Reset</Link>
            </div>
          </form>

          {companies.length === 0 ? (
            <EmptyState title="No companies found." body="A company is created with the first brief, or manually." />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Company</th>
                    <th scope="col">Owner</th>
                    <th scope="col">Contacts</th>
                    <th scope="col">Briefs</th>
                    <th scope="col">Open value</th>
                    <th scope="col">Last activity</th>
                  </tr>
                </thead>
                <tbody>
                  {companies.map((company) => (
                    <tr key={company.id}>
                      <td>
                        <Link href={`/desk/companies/${company.id}`} style={{ fontWeight: 600 }}>{company.name}</Link>
                        <div className="small muted">{company.countryCode}{company.domain ? ` · ${company.domain}` : ""}{company.industry ? ` · ${company.industry}` : ""}</div>
                      </td>
                      <td className="small">{company.ownerName ?? "—"}</td>
                      <td className="small">{company.contactCount}</td>
                      <td className="small">{company.briefCount} <span className="muted">({company.qualifiedCount} qualified)</span></td>
                      <td className="small">{mayValue ? formatMoney(company.openPipelineValue) : "—"}</td>
                      <td className="small muted">{relativeTime(company.lastActivityAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {mayWrite ? (
          <aside className="stack">
            <section className="card" aria-labelledby="new-company-title">
              <h2 id="new-company-title" style={{ fontSize: "1.05rem" }}>Add a company</h2>
              <form action={createCompanyAction}>
                <input type="hidden" name="returnTo" value="/desk/companies" />
                <div className="field">
                  <label className="label" htmlFor="name">Company name</label>
                  <input id="name" name="name" className="input" required minLength={2} maxLength={200} />
                </div>
                <div className="field">
                  <label className="label" htmlFor="countryCode">Country</label>
                  <select id="countryCode" name="countryCode" className="select" required defaultValue="US">
                    {COUNTRIES.map((code) => <option key={code} value={code}>{code}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label className="label" htmlFor="website">Website (optional)</label>
                  <input id="website" name="website" className="input" placeholder="example.com" maxLength={253} />
                </div>
                <div className="field">
                  <label className="label" htmlFor="industry">Industry (optional)</label>
                  <input id="industry" name="industry" className="input" maxLength={120} placeholder="Fashion retail" />
                </div>
                <button className="btn btn-primary btn-sm" type="submit">Create company</button>
              </form>
              <p className="hint" style={{ marginTop: 8, marginBottom: 0 }}>Companies are matched by website domain, so duplicate accounts are avoided where possible.</p>
            </section>
          </aside>
        ) : null}
      </div>
    </>
  );
}
