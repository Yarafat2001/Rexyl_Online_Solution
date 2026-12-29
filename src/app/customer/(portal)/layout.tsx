import Link from "next/link";
import { RexylLogo } from "@/components/brand-logo";
import { CustomerNav, type CustomerNavItem } from "@/components/customer-nav";
import { config } from "@/lib/config";
import { requireCustomer } from "@/lib/customer-auth";
import { customerSignOutAction } from "@/app/customer/actions";

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "B";
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("");
}

export default async function CustomerPortalLayout({ children }: { children: React.ReactNode }) {
  const auth = await requireCustomer();
  const financeActive = config.flags.finance;
  const items: CustomerNavItem[] = [
    { href: "/customer/dashboard", label: "Dashboard" },
    { href: "/customer/briefs", label: "My briefs" },
    ...(financeActive
      ? [
          { href: "/customer/quotations", label: "Quotations" },
          { href: "/customer/orders", label: "Orders" },
        ]
      : [{ href: "/customer/orders", label: "Documents" }]),
    { href: "/customer/messages", label: "Messages" },
    { href: "/customer/profile", label: "Profile" },
  ];
  const company = auth.memberships.find((membership) => membership.isActive)?.companyName ?? "Your company";
  const initials = initialsFor(auth.customer.fullName);

  return (
    <div className="cp-shell">
      <div className="site-header cp-header">
        <div className="container">
          <Link href="/customer/dashboard" className="brand" aria-label="Rexyl buyer portal dashboard">
            <RexylLogo variant="dark" height={32} />
          </Link>
          <CustomerNav items={items} />
          <div className="nav-cta cp-header-actions">
            <span className="cp-user-meta">
              {auth.customer.fullName}
              <br />
              <span>{company}</span>
            </span>
            <span className="cp-avatar" aria-hidden="true">{initials}</span>
            <form action={customerSignOutAction} style={{ margin: 0 }}>
              <button type="submit" className="btn btn-sm">Sign out</button>
            </form>
          </div>
        </div>
      </div>
      <main className="section cp-main" id="main">
        <div className="container">{children}</div>
      </main>
      <footer className="site-footer cp-footer">
        <div className="container small muted">
          Rexyl Sourcing Desk · Buyer portal · Your company records are isolated and access is audited.
        </div>
      </footer>
    </div>
  );
}
