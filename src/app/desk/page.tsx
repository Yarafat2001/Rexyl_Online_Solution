import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { getRepo } from "@/lib/repo-index";
import { can } from "@/domain/permissions";
import { Badge, EmptyState, Progress, SlaBadge, StageBadge, Stat } from "@/components/ui";
import { formatDateTime, formatMoney, relativeTime } from "@/lib/format";
import { noticeFrom } from "@/lib/notices";
import { markNotificationReadAction } from "@/app/desk/actions";

export const metadata: Metadata = { title: "Dashboard — Rexyl Desk", robots: { index: false } };

function greeting(): string {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: "Asia/Dhaka" }).format(new Date()));
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export default async function DeskDashboard({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const staff = await requireStaff();
  const params = await searchParams;
  const notice = noticeFrom(params);
  const repo = await getRepo();

  const [stats, queue, myTasks, notifications, pipeline] = await Promise.all([
    repo.dashboard(),
    repo.deskQueue(12),
    repo.listTasks({ assigneeId: staff.id, limit: 20 }),
    repo.listNotifications(staff.id, 8),
    repo.pipeline(),
  ]);

  const openTasks = myTasks.filter((task) => task.status === "OPEN" || task.status === "IN_PROGRESS");
  const unread = notifications.filter((n) => !n.readAt);
  const canViewValue = can(staff.role, "value.read");

  return (
    <div className="desk-dashboard">
      <div className="desk-head">
        <div>
          <p className="eyebrow" style={{ marginBottom: 4 }}>Rexyl Sourcing Desk</p>
          <h1 style={{ marginBottom: 4 }}>{greeting()}, {staff.fullName.split(" ")[0]}.</h1>
          <p className="muted" style={{ margin: 0 }}>
            {stats.openBriefs} open brief{stats.openBriefs === 1 ? "" : "s"} · {stats.unassigned} unassigned ·{" "}
            {stats.slaBreached > 0 ? `${stats.slaBreached} past the response window` : "no response windows missed"}
          </p>
        </div>
        <div className="row">
          <Link href="/desk/queue" className="btn btn-primary">Open the queue</Link>
          <Link href="/desk/briefs" className="btn">All briefs</Link>
        </div>
      </div>

      {notice ? (
        <div className={notice.tone === "error" ? "callout callout-danger" : "callout callout-ok"} role="status" style={{ marginBottom: 18 }}>
          <p className="small" style={{ margin: 0 }}>{notice.message}</p>
        </div>
      ) : null}

      <div className="stat-grid" style={{ marginBottom: 22 }}>
        <Stat label="Open briefs" value={stats.openBriefs} hint={`${stats.newThisWeek} new this week`} />
        <Stat label="SLA at risk" value={stats.slaAtRisk} hint="Under four business hours left" tone={stats.slaAtRisk > 0 ? "warn" : undefined} />
        <Stat label="SLA breached" value={stats.slaBreached} hint="Outside the committed window" tone={stats.slaBreached > 0 ? "danger" : undefined} />
        <Stat label="Unassigned" value={stats.unassigned} hint="Needs a named owner" />
        <Stat label="Overdue tasks" value={stats.overdueTasks} hint={`${stats.openTasks} open in total`} tone={stats.overdueTasks > 0 ? "danger" : undefined} />
        <Stat label="Qualified · 30 days" value={stats.qualifiedThisMonth} />
        <Stat label="Completed · 30 days" value={stats.wonThisMonth} />
        <Stat
          label="Open pipeline"
          value={canViewValue ? formatMoney(stats.openPipelineValue) : "Restricted"}
          hint={canViewValue ? `${formatMoney(stats.weightedPipelineValue)} weighted` : "Value permission"}
        />
      </div>

      <div className="desk-grid">
        <div className="stack">
          <section className="card" aria-labelledby="queue-title" style={{ padding: 0 }}>
            <div className="between" style={{ padding: "16px 18px", borderBottom: "1px solid var(--line)" }}>
              <div>
                <h2 id="queue-title" style={{ fontSize: "1.1rem", marginBottom: 2 }}>Needs attention</h2>
                <p className="small muted" style={{ margin: 0 }}>Breached first, then at risk, then newest activity.</p>
              </div>
              <Link href="/desk/queue" className="btn btn-sm">Full queue</Link>
            </div>
            {queue.length === 0 ? (
              <EmptyState title="The queue is clear." body="New briefs appear here as soon as a buyer submits one." />
            ) : (
              <div>
                {queue.slice(0, 8).map((brief) => (
                  <Link key={brief.id} href={`/desk/briefs/${brief.id}`} className="queue-row">
                    <div style={{ minWidth: 0 }}>
                      <p style={{ margin: 0, fontWeight: 600 }}>{brief.companyName ?? "Unknown company"}</p>
                      <p className="small muted" style={{ margin: 0 }}>
                        {brief.reference} · {brief.contactName ?? "No contact"} · updated {relativeTime(brief.lastActivityAt)}
                      </p>
                    </div>
                    <div className="row" style={{ justifyContent: "flex-end" }}>
                      <StageBadge stage={brief.stage} />
                      <SlaBadge state={brief.slaState} hours={brief.hoursRemaining} />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className="card" aria-labelledby="pipeline-title">
            <div className="between" style={{ marginBottom: 12 }}>
              <h2 id="pipeline-title" style={{ fontSize: "1.1rem", marginBottom: 0 }}>Pipeline</h2>
              <Link href="/desk/pipeline" className="btn btn-ghost btn-sm">Open board</Link>
            </div>
            <div className="stack" style={{ gap: 10 }}>
              {pipeline.filter((row) => row.briefCount > 0).map((row) => (
                <div key={row.code}>
                  <div className="between small" style={{ marginBottom: 2 }}>
                    <span>{row.label} · {row.briefCount}</span>
                    <span className="muted">{canViewValue ? `${formatMoney(row.totalValue)} · ${formatMoney(row.weightedValue)} weighted` : "Value restricted"}</span>
                  </div>
                  <Progress
                    value={Math.min(100, (row.briefCount / Math.max(1, stats.openBriefs)) * 100)}
                    label={row.label}
                  />
                </div>
              ))}
              {pipeline.every((row) => row.briefCount === 0) ? (
                <p className="small muted" style={{ margin: 0 }}>No briefs in the pipeline yet.</p>
              ) : null}
            </div>
          </section>
        </div>

        <aside className="stack">
          <section className="card" aria-labelledby="tasks-title">
            <div className="between" style={{ marginBottom: 8 }}>
              <h2 id="tasks-title" style={{ fontSize: "1.05rem", marginBottom: 0 }}>My tasks</h2>
              <Link href="/desk/tasks" className="btn btn-ghost btn-sm">All tasks</Link>
            </div>
            {openTasks.length === 0 ? (
              <p className="small muted" style={{ margin: 0 }}>Nothing due. A clear desk is a good desk.</p>
            ) : (
              <ul className="stack" style={{ listStyle: "none", padding: 0, margin: 0, gap: 10 }}>
                {openTasks.slice(0, 5).map((task) => {
                  const overdue = task.dueAt ? new Date(task.dueAt).getTime() < Date.now() : false;
                  return (
                    <li key={task.id} style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
                      <div className="between" style={{ alignItems: "flex-start", gap: 8 }}>
                        <span className="small" style={{ fontWeight: 600 }}>{task.title}</span>
                        <Badge tone={overdue ? "danger" : task.priority === "URGENT" ? "warn" : "neutral"}>
                          {task.dueAt ? formatDateTime(task.dueAt) : "No date"}
                        </Badge>
                      </div>
                      {task.briefReference ? (
                        <Link href={`/desk/briefs/${task.briefId}`} className="small">{task.briefReference}</Link>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="card" aria-labelledby="notifications-title">
            <h2 id="notifications-title" style={{ fontSize: "1.05rem" }}>Notifications {unread.length > 0 ? <Badge tone="brand">{unread.length} new</Badge> : null}</h2>
            {notifications.length === 0 ? (
              <p className="small muted" style={{ margin: 0 }}>No notifications yet.</p>
            ) : (
              <ul className="stack" style={{ listStyle: "none", padding: 0, margin: 0, gap: 10 }}>
                {notifications.map((notification) => (
                  <li key={notification.id} style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
                    <div className="between" style={{ gap: 8, alignItems: "flex-start" }}>
                      <div>
                        {notification.actionUrl ? (
                          <Link href={notification.actionUrl} className="small" style={{ fontWeight: 600 }}>{notification.title}</Link>
                        ) : (
                          <span className="small" style={{ fontWeight: 600 }}>{notification.title}</span>
                        )}
                        {notification.body ? <p className="hint" style={{ margin: "2px 0 0" }}>{notification.body}</p> : null}
                        <p className="hint" style={{ margin: 0 }}>{relativeTime(notification.createdAt)}</p>
                      </div>
                      {!notification.readAt ? (
                        <form action={markNotificationReadAction}>
                          <input type="hidden" name="notificationId" value={notification.id} />
                          <button className="btn btn-ghost btn-sm" type="submit">Mark read</button>
                        </form>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="card card-flat">
            <h2 style={{ fontSize: "1.05rem" }}>Desk standard</h2>
            <p className="small" style={{ marginBottom: 6 }}>Every first response is written, attributed and inside the SLA window.</p>
            <p className="hint" style={{ margin: 0 }}>Dhaka business hours: Sunday–Thursday, 09:00–18:00.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
