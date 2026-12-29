import Link from "next/link";
import { RexylLogo } from "@/components/brand-logo";
import { SiteFooter } from "@/components/site-chrome";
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
            <RexylLogo variant="dark" height={36} />
          </Link>
          <CustomerNav items={items} />
          <div className="nav-cta cp-header-actions">
            <div className="cp-user">
              <span className="cp-avatar" aria-hidden="true">{initials}</span>
              <span className="cp-user-meta">
                <strong>{auth.customer.fullName}</strong>
                <span>{company}</span>
              </span>
            </div>
            <form action={customerSignOutAction} style={{ margin: 0 }}>
              <button type="submit" className="btn btn-primary btn-sm">Sign out</button>
            </form>
          </div>
        </div>
      </div>
      <main className="section cp-main" id="main">
        <div className="container">{children}</div>
      </main>
      <SiteFooter buyerPortal />
    </div>
  );
}
