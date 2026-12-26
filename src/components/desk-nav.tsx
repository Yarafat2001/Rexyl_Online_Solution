"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavIconKey =
  | "dashboard"
  | "queue"
  | "briefs"
  | "pipeline"
  | "catalogue"
  | "companies"
  | "contacts"
  | "activities"
  | "tasks"
  | "reports"
  | "finance"
  | "dpp"
  | "settings";

export type DeskNavItem = {
  href: string;
  label: string;
  exact?: boolean;
  group?: "Operations" | "Directory" | "Insights" | "Governance";
  icon?: NavIconKey;
  badge?: string;
  badgeTone?: "danger" | "muted";
};

export function NavIcon({ icon }: { icon?: NavIconKey }) {
  const common = {
    width: 16,
    height: 16,
    viewBox: "0 0 20 20",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
    focusable: false,
  };

  switch (icon) {
    case "dashboard":
      return (
        <svg {...common}>
          <rect x="2.75" y="2.75" width="6" height="6" rx="1" />
          <rect x="11.25" y="2.75" width="6" height="6" rx="1" />
          <rect x="2.75" y="11.25" width="6" height="6" rx="1" />
          <rect x="11.25" y="11.25" width="6" height="6" rx="1" />
        </svg>
      );
    case "queue":
      return (
        <svg {...common}>
          <path d="M3 5.5h14M3 10h10M3 14.5h14" />
          <circle cx="16" cy="10" r="1.5" fill="currentColor" stroke="none" />
        </svg>
      );
    case "briefs":
      return (
        <svg {...common}>
          <path d="M5 2.75h7l3 3v11.5H5z" />
          <path d="M12 2.75v3h3M7.5 9.5h5M7.5 12.75h5" />
        </svg>
      );
    case "pipeline":
      return (
        <svg {...common}>
          <rect x="2.75" y="3.5" width="3.75" height="12" rx="1" />
          <rect x="8.125" y="3.5" width="3.75" height="8.5" rx="1" />
          <rect x="13.5" y="3.5" width="3.75" height="10.5" rx="1" />
        </svg>
      );
    case "catalogue":
      return (
        <svg {...common}>
          <path d="M3 5.5 10 2.5l7 3-7 3-7-3z" />
          <path d="M3 10l7 3 7-3M3 14.5l7 3 7-3" />
        </svg>
      );
    case "companies":
      return (
        <svg {...common}>
          <path d="M3.5 17V4.5l6-1.75V17M9.5 8h7v9M2 17h16" />
          <path d="M6.5 7v.01M6.5 10v.01M6.5 13v.01M13 11v.01M13 14v.01" />
        </svg>
      );
    case "contacts":
      return (
        <svg {...common}>
          <circle cx="8.5" cy="6.75" r="2.75" />
          <path d="M3.25 16.25c.6-2.5 2.5-4 5.25-4s4.65 1.5 5.25 4" />
          <path d="M14.25 5.25a2.25 2.25 0 0 1 0 4.25M15.5 12.5c1.5.5 2.25 1.6 2.5 3.75" />
        </svg>
      );
    case "activities":
      return (
        <svg {...common}>
          <path d="M3 10.5h3l2-5 3.5 9 2-4H17" />
        </svg>
      );
    case "tasks":
      return (
        <svg {...common}>
          <rect x="3" y="3" width="14" height="14" rx="2" />
          <path d="m7 10.2 2.2 2.2 4-4.4" />
        </svg>
      );
    case "reports":
      return (
        <svg {...common}>
          <path d="M3.5 16.5h13" />
          <path d="M6 16.5V11M10 16.5V6.5M14 16.5V9" />
        </svg>
      );
    case "finance":
      return (
        <svg {...common}>
          <rect x="2.75" y="4.5" width="14.5" height="11" rx="1.5" />
          <path d="M2.75 8.25h14.5M6 12.25h3" />
        </svg>
      );
    case "dpp":
      return (
        <svg {...common}>
          <path d="M10 2.75 16.5 5.5v4.75c0 3.75-2.75 6.25-6.5 7.25-3.75-1-6.5-3.5-6.5-7.25V5.5z" />
          <path d="m7.5 10.2 1.8 1.8 3.5-3.8" />
        </svg>
      );
    case "settings":
      return (
        <svg {...common}>
          <circle cx="10" cy="10" r="2.75" />
          <path d="M10 3v2M10 15v2M3 10h2M15 10h2M5.05 5.05l1.4 1.4M13.55 13.55l1.4 1.4M14.95 5.05l-1.4 1.4M6.45 13.55l-1.4 1.4" />
        </svg>
      );
    default:
      return null;
  }
}

export function DeskNav({ items }: { items: DeskNavItem[] }) {
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  useEffect(() => {
    setPendingHref(null);
    const nav = navRef.current;
    if (!nav) return;
    const active = nav.querySelector<HTMLElement>('[aria-current="page"]');
    if (!active) return;
    const navRect = nav.getBoundingClientRect();
    const activeRect = active.getBoundingClientRect();
    if (activeRect.left < navRect.left) {
      nav.scrollLeft += activeRect.left - navRect.left - 8;
    } else if (activeRect.right > navRect.right) {
      nav.scrollLeft += activeRect.right - navRect.right + 8;
    }
  }, [pathname]);

  const groups: Array<{ name: string | null; items: DeskNavItem[] }> = [];
  for (const item of items) {
    const groupName = item.group ?? null;
    const current = groups[groups.length - 1];
    if (!current || current.name !== groupName) {
      groups.push({ name: groupName, items: [item] });
    } else {
      current.items.push(item);
    }
  }

  return (
    <nav aria-label="Admin sections" ref={navRef} className="desk-nav">
      {groups.map((group, idx) => (
        <div key={group.name ?? idx} className="desk-nav-group">
          {group.name ? <div className="desk-nav-group-label">{group.name}</div> : null}
          {group.items.map((item) => {
            const isActive = item.exact
              ? pathname === item.href
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
            const isPending = pendingHref === item.href && !isActive;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={isPending ? "desk-nav-link is-pending" : "desk-nav-link"}
                onClick={() => {
                  if (!isActive) setPendingHref(item.href);
                }}
              >
                <span className="desk-nav-link-main">
                  <NavIcon icon={item.icon} />
                  <span>{item.label}</span>
                </span>
                {item.badge ? (
                  <span className={`desk-nav-pill${item.badgeTone === "danger" ? " is-danger" : ""}`}>
                    {item.badge}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
