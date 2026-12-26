import { DismissibleNotice } from "@/components/dismissible-notice";
import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { getRepo } from "@/lib/repo-index";
import { can } from "@/domain/permissions";
import { Badge, EmptyState, PriorityBadge } from "@/components/ui";
import { PendingButton } from "@/components/pending-button";
import { formatDateTime } from "@/lib/format";
import { createTaskAction, updateTaskAction } from "@/app/admin/actions";
import { noticeFrom, single } from "@/lib/notices";
import type { TaskStatus } from "@/lib/types";

export const metadata: Metadata = { title: "Tasks — Rexyl Admin", robots: { index: false, follow: false } };

const STATUSES: TaskStatus[] = ["OPEN", "IN_PROGRESS", "DONE", "CANCELLED"];

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const staff = await requireStaff("/admin/tasks");
  const params = await searchParams;
  const notice = noticeFrom(params);
  const mine = single(params, "mine") === "1";
  const statusParam = single(params, "status") as TaskStatus | undefined;
  const status = statusParam && STATUSES.includes(statusParam) ? statusParam : undefined;
  const repo = await getRepo();

  const [tasks, briefs, people] = await Promise.all([
    repo.listTasks({ assigneeId: mine ? staff.id : undefined, status, limit: 200 }),
    repo.listBriefs({ limit: 200 }),
    repo.listStaff(),
  ]);
  const openBriefs = briefs.items.filter((brief) => !["DRAFT", "COMPLETED", "DECLINED", "WITHDRAWN", "ABANDONED", "SPAM_REJECTED", "ARCHIVED"].includes(brief.stage));
  const mayWrite = can(staff.role, "task.write");
  const now = Date.now();
  const openCount = tasks.filter((t) => t.status === "OPEN" || t.status === "IN_PROGRESS").length;
  const overdue = tasks.filter((t) => (t.status === "OPEN" || t.status === "IN_PROGRESS") && t.dueAt && new Date(t.dueAt).getTime() < now).length;

  return (
    <>
      <div className="desk-head">
        <div>
          <h1 style={{ marginBottom: 4 }}>Tasks</h1>
          <p className="muted num" style={{ margin: 0 }}>{openCount} open · {overdue} overdue · every task belongs to a brief or account.</p>
        </div>
        <div className="row">
          <Link href={mine ? "/admin/tasks" : "/admin/tasks?mine=1"} className={mine ? "btn btn-sm" : "btn btn-primary btn-sm"}>
            {mine ? "Show everyone" : "Only mine"}
          </Link>
        </div>
      </div>

      {notice ? (
        <DismissibleNotice message={notice.message} tone={notice.tone === "error" ? "error" : "ok"} style={{ marginBottom: 16 }} />
      ) : null}

      <form method="get" className="card card-flat" style={{ padding: 14, marginBottom: 16 }}>
        <div className="row" style={{ alignItems: "end" }}>
          <div className="field" style={{ marginBottom: 0, minWidth: 180 }}>
            <label className="label" htmlFor="status">Status</label>
            <select id="status" name="status" className="select" defaultValue={status ?? ""}>
              <option value="">All statuses</option>
              {STATUSES.map((value) => <option key={value} value={value}>{value.toLowerCase()}</option>)}
            </select>
          </div>
          <label className="check" style={{ marginBottom: 0 }}>
            <input type="checkbox" name="mine" value="1" defaultChecked={mine} />
            <span className="small">Only mine</span>
          </label>
          <button className="btn btn-primary btn-sm" type="submit">Filter</button>
          <Link href="/admin/tasks" className="btn btn-ghost btn-sm">Reset</Link>
        </div>
      </form>

      <div className="desk-grid">
        <div className="stack">
          {tasks.length === 0 ? (
            <EmptyState title="No tasks in this view." body="Create a task from a brief, or clear the filters." />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr><th scope="col">Task</th><th scope="col">Brief / company</th><th scope="col">Assignee</th><th scope="col">Due</th><th scope="col">Priority</th><th scope="col">Status</th><th scope="col">Action</th></tr>
                </thead>
                <tbody>
                  {tasks.map((task) => {
                    const isOverdue = (task.status === "OPEN" || task.status === "IN_PROGRESS") && task.dueAt && new Date(task.dueAt).getTime() < now;
                    return (
                      <tr key={task.id}>
                        <td>
                          <span style={{ fontWeight: 600 }}>{task.title}</span>
                          {task.description ? <div className="hint">{task.description}</div> : null}
                        </td>
                        <td className="small">{task.briefId ? <Link href={`/admin/briefs/${task.briefId}`} className="num">{task.briefReference ?? "Brief"}</Link> : "—"}</td>
                        <td className="small">{task.assigneeName ?? "Unassigned"}</td>
                        <td className="small num">
                          {task.dueAt ? <span style={{ color: isOverdue ? "var(--danger)" : undefined, fontWeight: isOverdue ? 600 : undefined }}>{formatDateTime(task.dueAt)}</span> : "—"}
                        </td>
                        <td><PriorityBadge priority={task.priority} /></td>
                        <td><Badge tone={task.status === "DONE" ? "ok" : task.status === "CANCELLED" ? "neutral" : isOverdue ? "danger" : "info"}>{task.status.toLowerCase()}</Badge></td>
                        <td>
                          {mayWrite && task.status !== "DONE" ? (
                            <form action={updateTaskAction} className="row" style={{ flexWrap: "nowrap" }}>
                              <input type="hidden" name="taskId" value={task.id} />
                              <input type="hidden" name="returnTo" value="/admin/tasks" />
                              <select name="status" className="select" style={{ width: 110, padding: "5px 6px", fontSize: "0.8rem" }} defaultValue={task.status}>
                                {STATUSES.map((value) => <option key={value} value={value}>{value.toLowerCase()}</option>)}
                              </select>
                              <PendingButton className="btn btn-ghost btn-sm" pendingText="…">Save</PendingButton>
                            </form>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {mayWrite ? (
          <aside>
            <section className="card">
              <h2 style={{ fontSize: "1.05rem" }}>New task</h2>
              <form action={createTaskAction}>
                <input type="hidden" name="returnTo" value="/admin/tasks" />
                <div className="field">
                  <label className="label" htmlFor="briefId">Brief</label>
                  <select id="briefId" name="briefId" className="select" required defaultValue="">
                    <option value="" disabled>Choose an open brief</option>
                    {openBriefs.map((brief) => (
                      <option key={brief.id} value={brief.id}>{brief.reference} · {brief.companyName ?? "Unknown"}</option>
                    ))}
                  </select>
                  {openBriefs.length === 0 ? <p className="hint">No open briefs. A task must belong to a record.</p> : null}
                </div>
                <div className="field">
                  <label className="label" htmlFor="title">Title</label>
                  <input id="title" name="title" className="input" required minLength={3} maxLength={200} placeholder="What needs doing?" />
                </div>
                <div className="field">
                  <label className="label" htmlFor="description">Detail (optional)</label>
                  <textarea id="description" name="description" className="textarea" maxLength={5000} style={{ minHeight: 80 }} />
                </div>
                <div className="grid grid-2">
                  <div className="field">
                    <label className="label" htmlFor="dueAt">Due</label>
                    <input id="dueAt" name="dueAt" className="input" type="datetime-local" />
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="assigneeId">Assignee</label>
                    <select id="assigneeId" name="assigneeId" className="select" defaultValue={staff.id}>
                      {people.map((person) => <option key={person.id} value={person.id}>{person.fullName}</option>)}
                    </select>
                  </div>
                </div>
                <div className="field">
                  <label className="label" htmlFor="priority">Priority</label>
                  <select id="priority" name="priority" className="select" defaultValue="NORMAL">
                    {["LOW", "NORMAL", "HIGH", "URGENT"].map((priority) => <option key={priority} value={priority}>{priority.toLowerCase()}</option>)}
                  </select>
                </div>
                <PendingButton disabled={openBriefs.length === 0} pendingText="Creating…">Create task</PendingButton>
              </form>
            </section>
          </aside>
        ) : null}
      </div>
    </>
  );
}
