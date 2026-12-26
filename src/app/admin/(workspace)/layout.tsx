import type { Metadata } from "next";
import { signOutAction } from "@/app/admin/actions";
import type { DeskNavItem } from "@/components/desk-nav";
import { AdminShell, SignOutIcon } from "@/components/admin-shell";
import { requireStaff } from "@/lib/auth";
import { config } from "@/lib/config";
import { can, canAccessFinance } from "@/domain/permissions";
import { getCatalogueStore } from "@/lib/catalogue-store";
import { getCachedOverdueCount } from "@/lib/admin-cache";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function AdminWorkspaceLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff("/admin");
  const overdue = can(staff.role, "task.read") ? await getCachedOverdueCount(staff.id) : 0;
  const pendingCatRequests = can(staff.role, "catalogue.request.review")
    ? getCatalogueStore().countPendingRequests()
    : 0;

  const items: DeskNavItem[] = [];
  if (can(staff.role, "brief.read")) {
    items.push({ href: "/admin", label: "Dashboard", exact: true, group: "Operations", icon: "dashboard" });
    items.push({ href: "/admin/queue", label: "Queue", group: "Operations", icon: "queue" });
    items.push({ href: "/admin/briefs", label: "Briefs", group: "Operations", icon: "briefs" });
    items.push({ href: "/admin/pipeline", label: "Pipeline", group: "Operations", icon: "pipeline" });
  }
  if (can(staff.role, "catalogue.read")) {
    items.push({
      href: "/admin/catalogue",
      label: "Catalogue",
      group: "Operations",
      icon: "catalogue",
      badge: pendingCatRequests > 0 ? `${pendingCatRequests}` : undefined,
      badgeTone: pendingCatRequests > 0 ? "danger" : undefined,
    });
  }
  if (can(staff.role, "company.read")) {
    items.push({ href: "/admin/companies", label: "Companies", group: "Directory", icon: "companies" });
  }
  if (can(staff.role, "contact.read")) {
    items.push({ href: "/admin/contacts", label: "Contacts", group: "Directory", icon: "contacts" });
  }
  if (can(staff.role, "activity.read")) {
    items.push({ href: "/admin/activities", label: "Activities", group: "Directory", icon: "activities" });
  }
  if (can(staff.role, "task.read")) {
    items.push({
      href: "/admin/tasks",
      label: "Tasks",
      group: "Directory",
      icon: "tasks",
      badge: overdue > 0 ? `${overdue}` : undefined,
      badgeTone: overdue > 0 ? "danger" : undefined,
    });
  }
  if (can(staff.role, "report.read")) {
    items.push({ href: "/admin/reports", label: "Reports", group: "Insights", icon: "reports" });
  }
  if (process.env.NEXT_PUBLIC_EXPERIMENT === "1" && can(staff.role, "dpp.read")) {
    items.push({ href: "/admin/dpp", label: "Digital Passports", group: "Insights", icon: "dpp" });
  }
  if (canAccessFinance(staff.role)) {
    items.push({
      href: "/admin/finance",
      label: "Finance",
      group: "Governance",
      icon: "finance",
      badge: config.flags.finance ? undefined : "Inactive",
      badgeTone: "muted",
    });
  }
  items.push({ href: "/admin/settings", label: "Settings", group: "Governance", icon: "settings" });

  return (
    <AdminShell
      items={items}
      staff={{
        fullName: staff.fullName,
        email: staff.email,
        role: staff.role,
        mfaEnabled: staff.mfaEnabled,
      }}
      signOutSlot={
        <form action={signOutAction} style={{ margin: 0 }}>
          <button className="adm-top-signout" type="submit">
            <SignOutIcon />
            <span>Sign out</span>
          </button>
        </form>
      }
    >
      {children}
    </AdminShell>
  );
}
