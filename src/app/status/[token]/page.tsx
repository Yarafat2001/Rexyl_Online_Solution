import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { StatusActions } from "@/components/status-actions";
import { Badge, Callout } from "@/components/ui";
import { buyerView, resolveBriefToken } from "@/lib/brief-access";
import { formatDate, formatDateTime, buyerTypeLabel, categoriesDisplay, categoryLabel, quantityLabel, timelineLabel, fabricLabel } from "@/lib/format";
import { site } from "@/content/site";
import type { Stage } from "@/domain/stages";

export const metadata: Metadata = {
  title: "Your brief status",
  robots: { index: false, follow: false },
};

const HAPPY_PATH: Stage[] = [
  "SUBMITTED", "TRIAGE", "NEEDS_INFO", "UNDER_REVIEW", "QUALIFIED",
  "SAMPLING", "COSTING", "COMMITTED", "IN_PRODUCTION", "COMPLETED",
];

const LABELS: Record<string, string> = {
  SUBMITTED: "Submitted",
  TRIAGE: "Triage",
  NEEDS_INFO: "Information needed",
  UNDER_REVIEW: "Under review",
  QUALIFIED: "Qualified",
  SAMPLING: "Sampling",
  COSTING: "Costing",
  COMMITTED: "Committed",
  IN_PRODUCTION: "In production",
  COMPLETED: "Completed",
  DECLINED: "Declined",
  WITHDRAWN: "Withdrawn",
  ABANDONED: "Closed",
  SPAM_REJECTED: "Closed",
  ARCHIVED: "Archived",
};

function position(stage: Stage): number {
  const index = HAPPY_PATH.indexOf(stage);
  return index === -1 ? 0 : index;
}

export default async function StatusPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const resolved = await resolveBriefToken(token);

  if (!resolved) {
    return (
      <div className="public-home content-page-shell">
        <SiteHeader />
        <main className="section" id="main">
          <div className="container" style={{ maxWidth: 640 }}>
            <div className="card card-accent" style={{ textAlign: "center" }}>
              <p className="eyebrow" style={{ justifyContent: "center" }}>Link not valid</p>
              <h1 style={{ fontSize: "1.8rem" }}>This brief link has expired.</h1>
              <p className="muted">
                Status links are signed and expire after 30 days. Email {site.email} and the team will resend your status.
              </p>
              <div className="row" style={{ justifyContent: "center" }}>
                <Link href="/brief" className="btn btn-primary">Start a new brief</Link>
                <a href={`mailto:${site.email}`} className="btn">Email the team</a>
              </div>
            </div>
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  const { brief, repo } = resolved;
  const buyer = buyerView(brief);
  const events = (await repo.listStageEvents(brief.id)).slice().reverse();
  const messages = (await repo.listMessages(brief.id)).filter((m) => m.direction !== "INTERNAL");
  const current = position(brief.stage);
  const closed = !buyer.canWithdraw;

  return (
    <div className="public-home content-page-shell">
      <SiteHeader />
      <main className="section" id="main">
        <div className="container">
          <div className="between" style={{ alignItems: "flex-start", marginBottom: 20 }}>
            <div>
              <p className="eyebrow" style={{ marginBottom: 6 }}>Sourcing brief</p>
              <h1 className="num" style={{ marginBottom: 4 }}>{brief.reference}</h1>
              <p className="muted" style={{ margin: 0 }}>
                {brief.companyName ?? "Your company"} · submitted {formatDate(brief.submittedAt ?? brief.createdAt)}
              </p>
            </div>
            <div className="row">
              <Badge tone={closed ? "neutral" : "brand"}>{buyer.stageLabel}</Badge>
              {brief.ownerName ? <Badge tone="info">Owner: {brief.ownerName}</Badge> : null}
            </div>
          </div>

          {brief.stage === "NEEDS_INFO" ? (
            <div style={{ marginBottom: 18 }}>
              <Callout tone="warn" title="The desk needs something from you">
                Reply to the latest email, or write to <a href={`mailto:${site.email}`}>{site.email}</a> quoting {brief.reference}. The response clock restarts when you reply.
              </Callout>
            </div>
          ) : null}
          {brief.stage === "DECLINED" ? (
            <div style={{ marginBottom: 18 }}>
              <Callout tone="danger" title="This brief was declined">
                The desk will have written to you with the reason. If you believe the requirement was misunderstood, reply to that email.
              </Callout>
            </div>
          ) : null}

          <div className="desk-grid">
            <div className="stack">
              <section className="card card-accent" aria-labelledby="progress-title">
                <h2 id="progress-title" style={{ fontSize: "1.15rem" }}>Where your brief is</h2>
                <ol style={{ listStyle: "none", padding: 0, margin: "12px 0 0", display: "grid", gap: 0 }}>
                  {HAPPY_PATH.map((stage, index) => {
                    const reached = current >= index && !["DECLINED", "WITHDRAWN", "ARCHIVED"].includes(brief.stage);
                    const isCurrent = brief.stage === stage;
                    return (
                      <li key={stage} style={{ display: "grid", gridTemplateColumns: "26px 1fr", gap: 10, alignItems: "start", paddingBottom: 12 }}>
                        <span
                          aria-hidden="true"
                          className="num"
                          style={{
                            width: 22, height: 22, borderRadius: 2, display: "grid", placeItems: "center",
                            fontSize: "0.7rem", fontWeight: 700,
                            background: reached ? "var(--brand)" : "var(--surface-2)",
                            color: reached ? "#fff" : "var(--muted)",
                            border: "1px solid " + (reached ? "var(--brand)" : "var(--line)"),
                          }}
                        >
                          {reached ? "✓" : index + 1}
                        </span>
                        <div>
                          <p style={{ margin: 0, fontWeight: isCurrent ? 700 : 500, color: isCurrent ? "var(--brand)" : undefined }}>
                            {LABELS[stage]}
                          </p>
                          {isCurrent ? <p className="hint" style={{ margin: 0 }}>You are here</p> : null}
                        </div>
                      </li>
                    );
                  })}
                </ol>
                {["DECLINED", "WITHDRAWN", "ABANDONED", "SPAM_REJECTED", "ARCHIVED"].includes(brief.stage) ? (
                  <p className="small muted" style={{ marginTop: 6 }}>The brief closed at <strong>{LABELS[brief.stage]}</strong>.</p>
                ) : null}
              </section>

              <section className="card" aria-labelledby="correspondence-title">
                <h2 id="correspondence-title" style={{ fontSize: "1.15rem" }}>Correspondence</h2>
                {messages.length === 0 ? (
                  <p className="small muted">No messages yet. The desk replies in writing — you will get an email at {brief.contactEmail}.</p>
                ) : (
                  <ul className="stack" style={{ listStyle: "none", padding: 0, margin: 0 }}>
                    {messages.map((message) => (
                      <li
                        key={message.id}
                        className="card card-flat"
                        style={{
                          padding: 16,
                          borderTop: message.direction === "OUTBOUND" ? "3px solid var(--red)" : "3px solid var(--ink)",
                        }}
                      >
                        <div className="between small muted" style={{ marginBottom: 6 }}>
                          <span>{message.direction === "OUTBOUND" ? "Rexyl desk" : "You"}</span>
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
              <div className="card card-ink-top">
                <h2 style={{ fontSize: "1.05rem" }}>Response commitment</h2>
                <p className="small">
                  {brief.slaDueAt ? (
                    <>The desk aims to respond by <strong className="num">{formatDateTime(brief.slaDueAt)}</strong> (Dhaka time).</>
                  ) : (
                    <>No response window is open on this brief right now.</>
                  )}
                </p>
                <p className="hint">Response times are measured in Dhaka business hours ({site.hours}).</p>
                <hr style={{ margin: "14px 0" }} />
                <p className="small" style={{ marginBottom: 0 }}>
                  Questions? Email <a href={`mailto:${site.email}`}>{site.email}</a> and quote {brief.reference}.
                </p>
              </div>

              <div className="card">
                <h2 style={{ fontSize: "1.05rem" }}>Your requirement</h2>
                <dl className="small" style={{ display: "grid", gridTemplateColumns: "110px minmax(0, 1fr)", gap: "8px 10px", margin: 0 }}>
                  <dt className="muted">Categories</dt>
                  <dd style={{ margin: 0 }}>
                    {categoriesDisplay(brief.requirements).length > 0 ? (
                      <div className="row" style={{ gap: 6 }}>
                        {categoriesDisplay(brief.requirements).map((cat) => (
                          <Badge key={cat} tone="info">{cat}</Badge>
                        ))}
                      </div>
                    ) : (
                      categoryLabel(brief.requirements.category)
                    )}
                  </dd>
                  {brief.requirements.buyerType ? (
                    <><dt className="muted">Buyer type</dt><dd style={{ margin: 0 }}>{buyerTypeLabel(brief.requirements.buyerType)}</dd></>
                  ) : null}
                  <dt className="muted">Quantity</dt><dd style={{ margin: 0 }}>{quantityLabel(brief.requirements.quantityBand)}</dd>
                  <dt className="muted">Timeline</dt><dd style={{ margin: 0 }}>{timelineLabel(brief.requirements.timeline)}</dd>
                  <dt className="muted">Fabric</dt><dd style={{ margin: 0 }}>{fabricLabel(brief.requirements.fabricSourcing)}</dd>
                  <dt className="muted">Destination</dt><dd style={{ margin: 0 }}>{brief.requirements.destinationCountry ?? "—"}</dd>
                  <dt className="muted">Completeness</dt><dd className="num" style={{ margin: 0 }}>{brief.completenessScore}%</dd>
                </dl>
                {brief.requirements.notes ? (
                  <>
                    <hr style={{ margin: "12px 0" }} />
                    <p className="small" style={{ whiteSpace: "pre-wrap", margin: 0 }}>{brief.requirements.notes}</p>
                  </>
                ) : null}
              </div>

              <div className="card card-flat">
                <h2 style={{ fontSize: "1.05rem" }}>Brief history</h2>
                <ul className="timeline" style={{ gap: 10 }}>
                  {events.slice(-6).map((event) => (
                    <li key={event.id} style={{ display: "grid", gap: 2 }}>
                      <time dateTime={event.createdAt}>{formatDateTime(event.createdAt)}</time>
                      <span className="small">
                        {LABELS[event.toStage] ?? event.toStage}
                        {event.actorType === "BUYER" ? " · you" : event.actorType === "SYSTEM" ? " · automatic" : " · Rexyl desk"}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <StatusActions token={token} canWithdraw={buyer.canWithdraw} />
            </aside>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
