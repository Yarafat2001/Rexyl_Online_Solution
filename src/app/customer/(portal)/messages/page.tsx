import { DismissibleNotice } from "@/components/dismissible-notice";
import type { Metadata } from "next";
import Link from "next/link";
import { requireCustomer } from "@/lib/customer-auth";
import { getRepo } from "@/lib/repo-index";
import { customerBriefDtos, customerMessageDtos } from "@/lib/customer-data";
import { formatDateTime } from "@/lib/format";
import { Badge } from "@/components/ui";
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
        <div style={{ minWidth: 0 }}>
          <p className="eyebrow" style={{ marginBottom: 4 }}>Customer portal</p>
          <h1 style={{ marginBottom: 4 }}>Messages</h1>
          <p className="muted" style={{ margin: 0 }}>Direct written correspondence with your Rexyl sourcing coordinator.</p>
        </div>
        <div className="row">
          <Badge tone="info">{filtered.length} {filtered.length === 1 ? "message" : "messages"}</Badge>
          {selectedBrief ? (
            <Link href={`/customer/briefs/${selectedBrief.id}`} prefetch={true} className="btn btn-sm">
              Open {selectedBrief.reference} →
            </Link>
          ) : null}
        </div>
      </div>

      {notice ? (
        <DismissibleNotice message={notice.message} tone={notice.tone === "error" ? "error" : "ok"} style={{ marginBottom: 18 }} />
      ) : null}

      <div className="desk-grid">
        <div className="stack">
          {briefs.length > 0 ? (
            <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
              <Link href="/customer/messages" prefetch={true} className={selectedBriefId ? "btn btn-sm" : "btn btn-sm btn-primary"}>
                All briefs ({messages.length})
              </Link>
              {briefs.map((brief) => {
                const count = messages.filter((m) => m.briefId === brief.id).length;
                return (
                  <Link
                    key={brief.id}
                    href={`/customer/messages?briefId=${brief.id}`}
                    prefetch={true}
                    className={selectedBriefId === brief.id ? "btn btn-sm btn-primary" : "btn btn-sm"}
                  >
                    {brief.reference}{count > 0 ? ` (${count})` : ""}
                  </Link>
                );
              })}
            </div>
          ) : null}

          <section className="card" aria-labelledby="thread-heading">
            <div className="between" style={{ marginBottom: 4 }}>
              <h2 id="thread-heading" style={{ fontSize: "1.1rem", marginBottom: 0 }}>
                {selectedBrief ? `Thread · ${selectedBrief.reference}` : "All conversations"}
              </h2>
              {selectedBrief ? (
                <span className="small muted">{selectedBrief.categoryLabel}</span>
              ) : null}
            </div>

            {filtered.length === 0 ? (
              <div className="callout" style={{ marginTop: 12 }}>
                <strong style={{ display: "block", marginBottom: 4 }}>No messages in this thread yet</strong>
                <p className="small" style={{ margin: 0 }}>
                  Send a message using the form on the right — it is logged straight to your brief and notifies your assigned Rexyl coordinator.
                </p>
              </div>
            ) : (
              <ul className="cp-msg-list">
                {filtered.map((message) => {
                  const isDesk = message.direction === "OUTBOUND";
                  return (
                    <li key={message.id} className={`cp-msg-item ${isDesk ? "is-desk" : "is-buyer"}`}>
                      <div className="cp-msg-head">
                        <div className="row" style={{ gap: 8 }}>
                          <Badge tone={isDesk ? "brand" : "info"}>{isDesk ? "Rexyl Desk" : "You"}</Badge>
                          <span className="small" style={{ fontWeight: 600 }}>{message.author}</span>
                          {message.briefReference ? (
                            <Link href={`/customer/briefs/${message.briefId}`} prefetch={true} className="small muted num">
                              {message.briefReference}
                            </Link>
                          ) : null}
                        </div>
                        <span className="small muted num">{formatDateTime(message.sentAt ?? message.createdAt)}</span>
                      </div>
                      {message.subject ? (
                        <p style={{ fontWeight: 600, margin: "0 0 4px" }}>{message.subject}</p>
                      ) : null}
                      <p className="small" style={{ whiteSpace: "pre-wrap", margin: 0, overflowWrap: "anywhere" }}>
                        {message.bodyText}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <aside className="stack">
          <section className="card card-ink-top" aria-labelledby="compose-heading">
            <h2 id="compose-heading" style={{ fontSize: "1.05rem", marginBottom: 4 }}>Write to the desk</h2>
            <p className="hint" style={{ marginTop: 0, marginBottom: 14 }}>
              Replies are recorded against your brief with written timestamps.
            </p>
            {briefs.length === 0 ? (
              <p className="small muted" style={{ margin: 0 }}>
                No briefs are linked to your account yet. <Link href="/brief">Start an inquiry</Link>.
              </p>
            ) : (
              <form action={sendCustomerMessageAction} className="stack" style={{ gap: 12 }}>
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
                  <input id="msg-subject" name="subject" className="input" placeholder="Question about specs, sample or lead time" maxLength={200} />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="msg-body">Message</label>
                  <textarea id="msg-body" name="body" className="textarea" rows={5} minLength={10} placeholder="Write your message clearly for your Rexyl coordinator…" required />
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
