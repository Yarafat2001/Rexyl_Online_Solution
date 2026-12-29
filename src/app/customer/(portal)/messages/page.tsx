import { DismissibleNotice } from "@/components/dismissible-notice";
import type { Metadata } from "next";
import Link from "next/link";
import { requireCustomer } from "@/lib/customer-auth";
import { getRepo } from "@/lib/repo-index";
import { customerBriefDtos, customerMessageDtos } from "@/lib/customer-data";
import { formatDateTime } from "@/lib/format";
import { Badge, EmptyState } from "@/components/ui";
import { PendingButton } from "@/components/pending-button";
import { noticeFrom } from "@/lib/notices";
import { sendCustomerMessageAction } from "@/app/customer/actions";

export const metadata: Metadata = { title: "Messages — Rexyl Customer Portal", robots: { index: false } };

function MessageIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 6h16v10H9l-5 4V6Z" />
      <path d="M8 10h8M8 13h5" />
    </svg>
  );
}

export default async function CustomerMessagesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const auth = await requireCustomer("/customer/messages");
  const repo = await getRepo();
  const params = await searchParams;
  const notice = noticeFrom(params);
  const requestedBriefId = typeof params.briefId === "string" ? params.briefId : "";
  const [briefs, messages] = await Promise.all([
    customerBriefDtos(repo, auth),
    customerMessageDtos(repo, auth),
  ]);

  // Only honor a briefId that belongs to the buyer's company; fall back to all messages.
  const selectedBrief = requestedBriefId ? briefs.find((brief) => brief.id === requestedBriefId) : undefined;
  const selectedBriefId = selectedBrief?.id ?? "";
  const filtered = selectedBriefId ? messages.filter((message) => message.briefId === selectedBriefId) : messages;

  return (
    <>
      <div className="desk-head">
        <div style={{ minWidth: 0 }}>
          <p className="eyebrow" style={{ marginBottom: 4 }}>Buyer workspace</p>
          <h1 style={{ marginBottom: 4 }}>Messages</h1>
          <p className="muted" style={{ margin: 0 }}>
            Direct written correspondence with your Rexyl sourcing coordinator.
          </p>
        </div>
        {briefs.length > 0 ? (
          <div className="row">
            <Badge tone="info">{filtered.length} {filtered.length === 1 ? "message" : "messages"}</Badge>
            {selectedBrief ? (
              <Link href={`/customer/briefs/${selectedBrief.id}`} prefetch={true} className="btn btn-sm">
                Open {selectedBrief.reference} →
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>

      {notice ? (
        <DismissibleNotice message={notice.message} tone={notice.tone === "error" ? "error" : "ok"} style={{ marginBottom: 18 }} />
      ) : null}

      {briefs.length === 0 ? (
        <div className="card cp-empty-card">
          <EmptyState
            icon={<MessageIcon />}
            title="Messages start with a sourcing brief"
            body="Once you have an active brief, you can write to your Rexyl coordinator here. Every reply is logged against the brief with a timestamp so nothing is lost."
            action={
              <div className="row" style={{ justifyContent: "center" }}>
                <Link href="/brief" className="btn btn-primary btn-sm">Start a sourcing brief</Link>
                <Link href="/customer/dashboard" className="btn btn-sm">Back to dashboard</Link>
              </div>
            }
          />
        </div>
      ) : (
        <div className="desk-grid">
          <div className="stack">
            <div className="row cp-filter-pills" role="navigation" aria-label="Filter messages by brief">
              <Link href="/customer/messages" prefetch={true} className={selectedBriefId ? "btn btn-sm" : "btn btn-primary btn-sm"}>
                All briefs ({messages.length})
              </Link>
              {briefs.map((brief) => {
                const count = messages.filter((m) => m.briefId === brief.id).length;
                return (
                  <Link
                    key={brief.id}
                    href={`/customer/messages?briefId=${brief.id}`}
                    prefetch={true}
                    className={selectedBriefId === brief.id ? "btn btn-primary btn-sm" : "btn btn-sm"}
                  >
                    {brief.reference}{count > 0 ? ` (${count})` : ""}
                  </Link>
                );
              })}
            </div>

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
                <EmptyState
                  icon={<MessageIcon />}
                  title={selectedBrief ? "No messages in this thread yet" : "No messages yet"}
                  body={
                    selectedBrief
                      ? "Use the form to write to your Rexyl coordinator. Messages are logged against this brief and notify the assigned coordinator."
                      : "Write to the desk using the form, or open a brief and reply from its thread."
                  }
                />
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
                <PendingButton className="btn btn-primary" pendingText="Sending…">Send message</PendingButton>
              </form>
            </section>
          </aside>
        </div>
      )}
    </>
  );
}
