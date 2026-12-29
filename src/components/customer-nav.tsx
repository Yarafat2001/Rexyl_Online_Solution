"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

export type CustomerNavItem = { href: string; label: string; exact?: boolean };

export function CustomerNav({ items }: { items: CustomerNavItem[] }) {
  const pathname = usePathname();

  useEffect(() => {
    const active = document.querySelector<HTMLElement>(".customer-nav a[aria-current='page']");
    if (active?.scrollIntoView) {
      active.scrollIntoView({ block: "nearest", inline: "center" });
    }
  }, [pathname]);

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
