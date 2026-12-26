import Link from "next/link";
import { RexylLogo } from "@/components/brand-logo";
import { CustomerNav, type CustomerNavItem } from "@/components/customer-nav";
import { config } from "@/lib/config";
import { requireCustomer } from "@/lib/customer-auth";
import { customerSignOutAction } from "@/app/customer/actions";
import { Badge } from "@/components/ui";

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

  return (
    <>
      <div className="site-header">
        <div className="container">
          <Link href="/customer/dashboard" className="brand">
            <RexylLogo variant="dark" height={32} />
          </Link>
          <CustomerNav items={items} />
          <div className="nav-cta">
            <span className="small muted" style={{ maxWidth: 180, textAlign: "right" }}>
              {auth.customer.fullName}
              <br />
              <span style={{ fontSize: "0.72rem" }}>{company}</span>
            </span>
            <Badge tone="info">Customer</Badge>
            <form action={customerSignOutAction} style={{ margin: 0 }}>
              <button type="submit" className="btn btn-sm">Sign out</button>
            </form>
          </div>
        </div>
      </div>
      <main className="section" id="main">
        <div className="container">{children}</div>
      </main>
      <footer className="site-footer">
        <div className="container small muted">
          Rexyl Sourcing Desk · Customer portal · Your company records are isolated and access is audited.
        </div>
      </footer>
    </>
  );
}
