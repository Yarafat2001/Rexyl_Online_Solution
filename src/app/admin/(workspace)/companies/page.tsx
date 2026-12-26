import { DismissibleNotice } from "@/components/dismissible-notice";
import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { config } from "@/lib/config";
import { getRepo } from "@/lib/repo-index";
import { can } from "@/domain/permissions";
import { EmptyState } from "@/components/ui";
import { PendingButton } from "@/components/pending-button";
import { formatMoney, relativeTime } from "@/lib/format";
import { createCompanyAction } from "@/app/admin/actions";
import { noticeFrom, single } from "@/lib/notices";

export const metadata: Metadata = { title: "Companies — Rexyl Admin", robots: { index: false, follow: false } };

const COUNTRIES = ["US", "GB", "SE", "NO", "DK", "FI", "DE", "FR", "NL", "IT", "ES", "PL", "AE", "SA", "QA", "KW", "JP", "KR", "SG", "HK", "AU", "CA", "IN", "TR", "BR", "MX", "ZA", "CN", "BD"];

export default async function CompaniesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const staff = await requireStaff("/admin/companies");
  const params = await searchParams;
  const q = single(params, "q") ?? "";
  const notice = noticeFrom(params);
  const repo = await getRepo();
  const companies = await repo.listCompanies(q || undefined);
  const mayWrite = can(staff.role, "company.write");
  const mayValue = can(staff.role, "value.read") && config.flags.finance;

  return (
    <>
      <div className="desk-head">
        <div>
          <h1 style={{ marginBottom: 4 }}>Companies</h1>
          <p className="muted num" style={{ margin: 0 }}>{companies.length} account{companies.length === 1 ? "" : "s"} with a brief or manual record.</p>
        </div>
      </div>

      {notice ? (
        <DismissibleNotice message={notice.message} tone={notice.tone === "error" ? "error" : "ok"} style={{ marginBottom: 16 }} />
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
              <Link href="/admin/companies" className="btn btn-ghost btn-sm">Reset</Link>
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
                    {mayValue ? <th scope="col">Open value</th> : null}
                    <th scope="col">Last activity</th>
                  </tr>
                </thead>
                <tbody>
                  {companies.map((company) => (
                    <tr key={company.id}>
                      <td>
                        <Link href={`/admin/companies/${company.id}`} style={{ fontWeight: 600 }}>{company.name}</Link>
                        <div className="small muted">{company.countryCode}{company.domain ? ` · ${company.domain}` : ""}{company.industry ? ` · ${company.industry}` : ""}</div>
                      </td>
                      <td className="small">{company.ownerName ?? "—"}</td>
                      <td className="small num">{company.contactCount}</td>
                      <td className="small num">{company.briefCount} <span className="muted">({company.qualifiedCount} qualified)</span></td>
                      {mayValue ? <td className="small num">{formatMoney(company.openPipelineValue)}</td> : null}
                      <td className="small muted num">{relativeTime(company.lastActivityAt)}</td>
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
                <input type="hidden" name="returnTo" value="/admin/companies" />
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
                <PendingButton pendingText="Creating…">Create company</PendingButton>
              </form>
              <p className="hint" style={{ marginTop: 8, marginBottom: 0 }}>Companies are matched by website domain to avoid duplicates.</p>
            </section>
          </aside>
        ) : null}
      </div>
    </>
  );
}
