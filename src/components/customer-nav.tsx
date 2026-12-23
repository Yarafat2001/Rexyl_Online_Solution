"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type CustomerNavItem = { href: string; label: string; exact?: boolean };

export function CustomerNav({ items }: { items: CustomerNavItem[] }) {
  const pathname = usePathname();
  return (
    <nav className="nav customer-nav" aria-label="Customer portal sections">
      {items.map((item) => {
        const active = item.exact
          ? pathname === item.href
          : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined}>
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
