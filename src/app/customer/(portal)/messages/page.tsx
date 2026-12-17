import { DismissibleNotice } from "@/components/dismissible-notice";
import type { Metadata } from "next";
import Link from "next/link";
import { requireCustomer } from "@/lib/customer-auth";
import { getRepo } from "@/lib/repo-index";
import { customerBriefDtos, customerMessageDtos } from "@/lib/customer-data";
import { formatDateTime } from "@/lib/format";
import { PendingButton } from "@/components/pending-button";
import { noticeFrom } from "@/lib/notices";
import { sendCustomerMessageAction } from "@/app/customer/actions";

export const metadata: Metadata = { title: "Messages — Rexyl Customer Portal", robots: { index: false } };

export default async function CustomerMessagesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const auth = await requireCustomer("/customer/messages");
  const repo = await getRepo();
  const params = await searchParams;
  const notice = noticeFrom(params);
  const selectedBriefId = typeof params.briefId === "string" ? params.briefId : "";
  const [briefs, messages] = await Promise.all([
    customerBriefDtos(repo, auth),
    customerMessageDtos(repo, auth),
  ]);

  const filtered = selectedBriefId ? messages.filter((message) => message.briefId === selectedBriefId) : messages;
  const selectedBrief = briefs.find((brief) => brief.id === selectedBriefId);

  return (
    <>
      <div className="desk-head">
        <div>
          <p className="eyebrow" style={{ marginBottom: 4 }}>Customer portal</p>
          <h1 style={{ marginBottom: 4 }}>Messages</h1>
          <p className="muted" style={{ margin: 0 }}>Correspondence with the Rexyl desk about your briefs and orders.</p>
        </div>
      </div>
      {notice ? (
        <DismissibleNotice message={notice.message} tone={notice.tone === "error" ? "error" : "ok"} style={{ marginBottom: 18 }} />
      ) : null}

      <div className="desk-grid">
        <div className="stack">
          {briefs.length > 0 ? (
            <div className="row" style={{ flexWrap: "wrap" }}>
              <Link href="/customer/messages" className={selectedBriefId ? "btn btn-sm" : "btn btn-sm btn-primary"}>All briefs</Link>
              {briefs.map((brief) => (
                <Link
                  key={brief.id}
                  href={`/customer/messages?briefId=${brief.id}`}
                  className={selectedBriefId === brief.id ? "btn btn-sm btn-primary" : "btn btn-sm"}
                >
                  {brief.reference}
                </Link>
              ))}
            </div>
          ) : null}
          <section className="card" aria-labelledby="thread-heading">
            <h2 id="thread-heading" style={{ fontSize: "1.1rem" }}>
              {selectedBrief ? `Thread · ${selectedBrief.reference}` : "All conversations"}
            </h2>
            {filtered.length === 0 ? (
              <p className="small muted" style={{ margin: 0 }}>No messages yet.</p>
            ) : (
              <ul className="stack" style={{ listStyle: "none", padding: 0, margin: "12px 0 0" }}>
                {filtered.map((message) => (
                  <li key={message.id} className="card card-flat" style={{ padding: 14, borderLeft: message.direction === "OUTBOUND" ? "3px solid var(--red)" : "3px solid var(--ink)" }}>
                    <div className="between small muted" style={{ marginBottom: 4 }}>
                      <span>{message.author} · {message.briefReference ?? "Brief"}</span>
                      <span className="num">{formatDateTime(message.sentAt ?? message.createdAt)}</span>
                    </div>
                    {message.subject ? <p style={{ fontWeight: 600, marginBottom: 4 }}>{message.subject}</p> : null}
                    <p className="small" style={{ whiteSpace: "pre-wrap", margin: 0 }}>{message.bodyText}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="stack">
          <section className="card card-ink-top" aria-labelledby="compose-heading">
            <h2 id="compose-heading" style={{ fontSize: "1.05rem" }}>Write to the desk</h2>
            {briefs.length === 0 ? (
              <p className="small muted" style={{ margin: 0 }}>
                No briefs are linked to your account yet. <Link href="/brief">Start an inquiry</Link>.
              </p>
            ) : (
              <form action={sendCustomerMessageAction} className="stack" style={{ gap: 10 }}>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="msg-brief">About brief</label>
                  <select id="msg-brief" name="briefId" className="select" defaultValue={selectedBriefId || briefs[0]?.id}>
                    {briefs.map((brief) => (
                      <option key={brief.id} value={brief.id}>{brief.reference} — {brief.categoryLabel}</option>
                    ))}
                  </select>
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="msg-subject">Subject</label>
                  <input id="msg-subject" name="subject" className="input" placeholder="Question about my brief" />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="msg-body">Message</label>
                  <textarea id="msg-body" name="body" className="textarea" rows={4} minLength={10} required />
                </div>
                <PendingButton pendingText="Sending…">Send message</PendingButton>
              </form>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}
