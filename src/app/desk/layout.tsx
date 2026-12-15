import Link from "next/link";
import { signOutAction } from "@/app/desk/actions";
import { DeskNav, type DeskNavItem } from "@/components/desk-nav";
import { Badge } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { can } from "@/domain/permissions";
import { getRepo } from "@/lib/repo-index";
import { site } from "@/content/site";

export default async function DeskLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff();
  const repo = await getRepo();
  const tasks = can(staff.role, "task.read") ? await repo.listTasks({ assigneeId: staff.id }) : [];
  const overdue = tasks.filter((t) => (t.status === "OPEN" || t.status === "IN_PROGRESS") && t.dueAt && new Date(t.dueAt).getTime() < Date.now()).length;

  const items: DeskNavItem[] = [];
  if (can(staff.role, "brief.read")) items.push({ href: "/desk", label: "Dashboard", exact: true });
  if (can(staff.role, "brief.read")) items.push({ href: "/desk/queue", label: "Queue" });
  if (can(staff.role, "brief.read")) items.push({ href: "/desk/briefs", label: "Briefs" });
  if (can(staff.role, "brief.read")) items.push({ href: "/desk/pipeline", label: "Pipeline" });
  if (can(staff.role, "company.read")) items.push({ href: "/desk/companies", label: "Companies" });
  if (can(staff.role, "contact.read")) items.push({ href: "/desk/contacts", label: "Contacts" });
  if (can(staff.role, "task.read")) items.push({ href: "/desk/tasks", label: overdue > 0 ? `Tasks · ${overdue} overdue` : "Tasks" });
  if (can(staff.role, "report.read")) items.push({ href: "/desk/reports", label: "Reports" });
  items.push({ href: "/desk/settings", label: "Settings" });

  return (
    <div className="desk-shell">
      <aside className="desk-side">
        <Link href="/desk" className="brand" style={{ color: "#fff" }}>
          <span className="brand-mark" aria-hidden="true">RX</span>
          <span>Rexyl Desk</span>
        </Link>
        <DeskNav items={items} />
        <div style={{ marginTop: "auto", paddingTop: 18, borderTop: "1px solid rgba(255,255,255,0.12)" }}>
          <p style={{ margin: "0 0 2px", fontSize: "0.86rem", color: "#fff", fontWeight: 600 }}>{staff.fullName}</p>
          <p style={{ margin: "0 0 10px", fontSize: "0.76rem", color: "#9fb1a8" }}>{staff.role} · {staff.email}</p>
          <div style={{ marginBottom: 10 }}>
            {staff.mfaEnabled ? <Badge tone="ok">MFA on</Badge> : <Badge tone="warn">MFA not enrolled</Badge>}
          </div>
          <form action={signOutAction}>
            <button className="btn btn-sm" type="submit" style={{ width: "100%", background: "transparent", color: "#d7e2dc", borderColor: "rgba(255,255,255,0.25)" }}>
              Sign out
            </button>
          </form>
          <p style={{ margin: "12px 0 0", fontSize: "0.72rem", color: "#8fa299" }}>{site.hours}</p>
        </div>
      </aside>
      <main className="desk-main" id="main">{children}</main>
    </div>
  );
}
