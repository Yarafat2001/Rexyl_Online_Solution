"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type DeskNavItem = { href: string; label: string; exact?: boolean };

export function DeskNav({ items }: { items: DeskNavItem[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Desk sections">
      {items.map((item) => {
        const active = item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined}>
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
