import { DismissibleNotice } from "@/components/dismissible-notice";
import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { config } from "@/lib/config";
import { getRepo } from "@/lib/repo-index";
import { getCatalogueStore } from "@/lib/catalogue-store";
import { can } from "@/domain/permissions";
import { Badge, EmptyState, Progress, SlaBadge, StageBadge, Stat } from "@/components/ui";
import { PendingButton } from "@/components/pending-button";
import { formatDateTime, formatMoney, relativeTime } from "@/lib/format";
import { noticeFrom } from "@/lib/notices";
import { markNotificationReadAction } from "@/app/admin/actions";

export const metadata: Metadata = { title: "Dashboard — Rexyl Admin", robots: { index: false, follow: false } };

function greeting(): string {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: "Asia/Dhaka" }).format(new Date()));
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export default async function AdminDashboard({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const staff = await requireStaff("/admin");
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
  const financeActive = config.flags.finance;
  const isSuperAdmin = staff.role === "MD";
  const catalogueReport = getCatalogueStore().report();

  return (
    <div className="desk-dashboard">
      <div className="desk-head">
        <div>
          <h1 style={{ marginBottom: 4 }}>{greeting()}, {staff.fullName.split(" ")[0]}.</h1>
          <p className="muted" style={{ margin: 0 }}>
            {stats.openBriefs} open brief{stats.openBriefs === 1 ? "" : "s"} · {stats.unassigned} unassigned ·{" "}
            {stats.slaBreached > 0 ? `${stats.slaBreached} past response window` : "no response windows missed"}
          </p>
        </div>
        <div className="row">
          <Badge tone={isSuperAdmin ? "brand" : "info"}>
            {isSuperAdmin ? "Super Admin · MD/CEO" : "Admin · Operations"}
          </Badge>
          <Link href="/admin/queue" className="btn btn-primary btn-sm">Open queue</Link>
          <Link href="/admin/briefs" className="btn btn-sm">All briefs</Link>
        </div>
      </div>

      {notice ? (
        <DismissibleNotice message={notice.message} tone={notice.tone === "error" ? "error" : "ok"} style={{ marginBottom: 18 }} />
      ) : null}

      <div className="stat-grid" style={{ marginBottom: 22 }}>
        <Stat label="Open briefs" value={stats.openBriefs} hint={`${stats.newThisWeek} new this week`} href="/admin/queue" />
        <Stat label="SLA at risk" value={stats.slaAtRisk} hint="Under 4 business hours left" tone={stats.slaAtRisk > 0 ? "warn" : undefined} href="/admin/queue" />
        <Stat label="SLA breached" value={stats.slaBreached} hint="Outside committed window" tone={stats.slaBreached > 0 ? "danger" : undefined} href="/admin/queue" />
        <Stat label="Unassigned" value={stats.unassigned} hint="Needs a named owner" tone={stats.unassigned > 0 ? "warn" : undefined} href="/admin/queue" />
        <Stat label="Overdue tasks" value={stats.overdueTasks} hint={`${stats.openTasks} open total`} tone={stats.overdueTasks > 0 ? "danger" : undefined} href="/admin/tasks" />
        <Stat label="Qualified · 30d" value={stats.qualifiedThisMonth} hint="Active sourcing" href="/admin/pipeline" />
        <Stat label="Completed · 30d" value={stats.wonThisMonth} tone="ok" href="/admin/reports" />
        <Stat
          label="Commercial value"
          value={!financeActive ? "Inactive" : canViewValue ? formatMoney(stats.openPipelineValue) : "Restricted"}
          hint={!financeActive ? "Finance staged for future" : canViewValue ? `${formatMoney(stats.weightedPipelineValue)} weighted` : "Super Admin only"}
          href={isSuperAdmin ? "/admin/finance" : undefined}
        />
      </div>

      <div className="desk-grid">
        <div className="stack">
          <section className="card" aria-labelledby="queue-title" style={{ padding: 0 }}>
            <div className="between" style={{ padding: "16px 18px", borderBottom: "1px solid var(--line)" }}>
              <div>
                <h2 id="queue-title" style={{ fontSize: "1.08rem", marginBottom: 2 }}>Needs attention</h2>
                <p className="small muted" style={{ margin: 0 }}>Breached first, then at risk, then newest activity.</p>
              </div>
              <Link href="/admin/queue" className="btn btn-sm">Full queue</Link>
            </div>
            {queue.length === 0 ? (
              <EmptyState title="The queue is clear." body="New briefs appear here as soon as a buyer submits one." />
            ) : (
              <div>
                {queue.slice(0, 8).map((brief) => (
                  <Link key={brief.id} href={`/admin/briefs/${brief.id}`} className="queue-row">
                    <div style={{ minWidth: 0 }}>
                      <p style={{ margin: 0, fontWeight: 600 }}>{brief.companyName ?? "Unknown company"}</p>
                      <p className="small muted num" style={{ margin: 0 }}>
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
              <h2 id="pipeline-title" style={{ fontSize: "1.08rem", marginBottom: 0 }}>Operational pipeline</h2>
              <Link href="/admin/pipeline" className="btn btn-ghost btn-sm">Open board</Link>
            </div>
            <div className="stack" style={{ gap: 10 }}>
              {pipeline.filter((row) => row.briefCount > 0).map((row) => (
                <div key={row.code}>
                  <div className="between small" style={{ marginBottom: 2 }}>
                    <span>{row.label} · <strong className="num">{row.briefCount}</strong></span>
                    <span className="muted num">
                      {!financeActive
                        ? `${Math.round((row.briefCount / Math.max(1, stats.openBriefs)) * 100)}% of open`
                        : canViewValue
                          ? `${formatMoney(row.totalValue)} · ${formatMoney(row.weightedValue)} weighted`
                          : "Value restricted"}
                    </span>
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

          <section className="card" aria-labelledby="catalogue-ops-title">
            <div className="between" style={{ marginBottom: 12, gap: 10, flexWrap: "wrap" }}>
              <div>
                <h2 id="catalogue-ops-title" style={{ fontSize: "1.08rem", marginBottom: 2 }}>
                  {isSuperAdmin ? "Catalogue governance & structure" : "Catalogue operations"}
                </h2>
                <p className="small muted" style={{ margin: 0 }}>
                  {isSuperAdmin
                    ? `${catalogueReport.totalCategories} taxonomy nodes · ${catalogueReport.totalBrands} brands · ${catalogueReport.totalFilters} filters · ${catalogueReport.pendingRequests} pending request${catalogueReport.pendingRequests === 1 ? "" : "s"}`
                    : `${catalogueReport.totalProducts} products · ${catalogueReport.totalVariants} SKU variants · ${catalogueReport.lowOrOutOfStockProducts} low/out of stock`}
                </p>
              </div>
              <Link href="/admin/catalogue" className="btn btn-primary btn-sm">Open catalogue</Link>
            </div>
            <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              {isSuperAdmin ? (
                <>
                  <Link href="/admin/catalogue?tab=categories" className="btn btn-sm">Category &amp; Subcategory Tree</Link>
                  <Link href="/admin/catalogue?tab=brands" className="btn btn-sm">Brand Management</Link>
                  <Link href="/admin/catalogue?tab=filters" className="btn btn-sm">Category Filters</Link>
                  <Link href="/admin/catalogue?tab=requests" className="btn btn-sm">
                    Pending Requests {catalogueReport.pendingRequests > 0 ? `(${catalogueReport.pendingRequests})` : ""}
                  </Link>
                  <Link href="/admin/catalogue?tab=audit" className="btn btn-sm">Catalogue Audit Logs</Link>
                </>
              ) : (
                <>
                  <Link href="/admin/catalogue?tab=products" className="btn btn-sm">Product &amp; SKU Management</Link>
                  <Link href="/admin/catalogue?tab=categories" className="btn btn-sm">Active Categories</Link>
                  <Link href="/admin/catalogue?tab=requests" className="btn btn-sm">Submit Category Request</Link>
                  <Link href="/admin/catalogue?tab=reports" className="btn btn-sm">Catalogue Reports</Link>
                </>
              )}
            </div>
          </section>
        </div>

        <aside className="stack">
          <section className="card" aria-labelledby="tasks-title">
            <div className="between" style={{ marginBottom: 8 }}>
              <h2 id="tasks-title" style={{ fontSize: "1.05rem", marginBottom: 0 }}>My tasks</h2>
              <Link href="/admin/tasks" className="btn btn-ghost btn-sm">All tasks</Link>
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
                        <Link href={`/admin/briefs/${task.briefId}`} className="small num">{task.briefReference}</Link>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="card" aria-labelledby="notifications-title">
            <div className="between" style={{ marginBottom: 8 }}>
              <h2 id="notifications-title" style={{ fontSize: "1.05rem", marginBottom: 0 }}>Notifications</h2>
              {unread.length > 0 ? <Badge tone="brand">{unread.length} new</Badge> : null}
            </div>
            {notifications.length === 0 ? (
              <p className="small muted" style={{ margin: 0 }}>No notifications yet.</p>
            ) : (
              <ul className="stack" style={{ listStyle: "none", padding: 0, margin: 0, gap: 10 }}>
                {notifications.map((notification) => {
                  const actionUrl = notification.actionUrl?.startsWith("/desk")
                    ? notification.actionUrl.replace(/^\/desk/, "/admin")
                    : notification.actionUrl;
                  return (
                    <li key={notification.id} style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
                      <div className="between" style={{ gap: 8, alignItems: "flex-start" }}>
                        <div>
                          {actionUrl ? (
                            <Link href={actionUrl} className="small" style={{ fontWeight: 600 }}>{notification.title}</Link>
                          ) : (
                            <span className="small" style={{ fontWeight: 600 }}>{notification.title}</span>
                          )}
                          {notification.body ? <p className="hint" style={{ margin: "2px 0 0" }}>{notification.body}</p> : null}
                          <p className="hint num" style={{ margin: 0 }}>{relativeTime(notification.createdAt)}</p>
                        </div>
                        {!notification.readAt ? (
                          <form action={markNotificationReadAction}>
                            <input type="hidden" name="notificationId" value={notification.id} />
                            <PendingButton className="btn btn-ghost btn-sm" pendingText="…">Mark read</PendingButton>
                          </form>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <div className="card card-flat">
            <h2 style={{ fontSize: "1.02rem" }}>Desk standard</h2>
            <p className="small" style={{ marginBottom: 6 }}>Every first response is written, attributed and inside the SLA window.</p>
            <p className="hint" style={{ margin: 0 }}>Dhaka business hours: Sunday–Thursday, 09:00–18:00.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
