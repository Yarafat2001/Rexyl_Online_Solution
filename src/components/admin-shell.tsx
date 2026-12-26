"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { RexylLogo } from "@/components/brand-logo";
import { NavIcon, type DeskNavItem } from "@/components/desk-nav";

const SIDEBAR_STORAGE_KEY = "rexyl_admin_rail_collapsed_v1";

function RailToggleIcon({ collapsed }: { collapsed: boolean }) {
  return (
    <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2.75" y="3.25" width="14.5" height="13.5" rx="2" />
      <path d="M7.5 3.25v13.5" />
      {collapsed ? <path d="m11 8 2.25 2L11 12" /> : <path d="m13.25 8L11 10l2.25 2" />}
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="9" cy="9" r="5.5" />
      <path d="m13.2 13.2 3.8 3.8" />
    </svg>
  );
}

function BoltIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11.2 2.5 4.8 11h5l-1 6.5L15.2 9h-5l1-6.5Z" />
    </svg>
  );
}

function SignOutIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7.5 16.5H4.5a1.5 1.5 0 0 1-1.5-1.5V5a1.5 1.5 0 0 1 1.5-1.5h3" />
      <path d="m12.5 13.5 3.5-3.5-3.5-3.5M16 10H7.5" />
    </svg>
  );
}

function ExternalIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 4h5v5M16 4l-6.5 6.5M14.5 11.5V15a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 15V7A1.5 1.5 0 0 1 5 5.5h3.5" />
    </svg>
  );
}

export function AdminShell({
  items,
  staff,
  signOutSlot,
  children,
}: {
  items: DeskNavItem[];
  staff: { fullName: string; email: string; role: "MD" | "ADMIN"; mfaEnabled: boolean };
  signOutSlot: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const isSuperAdmin = staff.role === "MD";

  // Default to compact icon rail (like NineCube reference) on desktop; user can expand anytime
  const [collapsed, setCollapsed] = useState(true);
  const [hoveredTip, setHoveredTip] = useState<{
    label: string;
    group?: string;
    badge?: string;
    badgeTone?: "danger" | "muted";
    top: number;
  } | null>(null);
  const [jumpOpen, setJumpOpen] = useState(false);
  const [jumpQuery, setJumpQuery] = useState("");
  const [quickOpen, setQuickOpen] = useState(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  const quickRef = useRef<HTMLDivElement>(null);
  const jumpInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === "0") setCollapsed(false);
      else if (saved === "1") setCollapsed(true);
    } catch {}
  }, []);

  useEffect(() => {
    setPendingHref(null);
    setJumpOpen(false);
    setQuickOpen(false);
  }, [pathname]);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      setHoveredTip(null);
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
      } catch {}
      return next;
    });
  }

  // Global keyboard shortcuts: Ctrl+K / Cmd+K (Jump to) and Alt+Q (Quick actions)
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQuickOpen(false);
        setJumpQuery("");
        setJumpOpen((open) => !open);
      } else if (e.altKey && e.key.toLowerCase() === "q") {
        e.preventDefault();
        setJumpOpen(false);
        setQuickOpen((open) => !open);
      } else if (e.key === "Escape") {
        setJumpOpen(false);
        setQuickOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (jumpOpen) {
      requestAnimationFrame(() => jumpInputRef.current?.focus());
    }
  }, [jumpOpen]);

  useEffect(() => {
    if (!quickOpen) return;
    function onDown(e: PointerEvent) {
      if (!quickRef.current?.contains(e.target as Node)) setQuickOpen(false);
    }
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [quickOpen]);

  const groups = useMemo(() => {
    const out: Array<{ name: string | null; items: DeskNavItem[] }> = [];
    for (const item of items) {
      const g = item.group ?? null;
      const cur = out[out.length - 1];
      if (!cur || cur.name !== g) out.push({ name: g, items: [item] });
      else cur.items.push(item);
    }
    return out;
  }, [items]);

  const activeNav = useMemo(() => {
    return (
      items.find((item) =>
        item.exact
          ? pathname === item.href
          : pathname === item.href || pathname.startsWith(`${item.href}/`),
      ) ?? items[0]
    );
  }, [items, pathname]);

  const jumpResults = useMemo(() => {
    const q = jumpQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) => i.label.toLowerCase().includes(q) || (i.group ?? "").toLowerCase().includes(q),
    );
  }, [items, jumpQuery]);

  const quickActions = useMemo(
    () => [
      { label: "Manage products & SKUs", href: "/admin/catalogue?tab=products", hint: "Add or update styles" },
      ...(isSuperAdmin
        ? [
            { label: "Category & hierarchy tree", href: "/admin/catalogue?tab=categories", hint: "6 divisions & children" },
            { label: "Review category requests", href: "/admin/catalogue?tab=requests", hint: "Approve or reject" },
          ]
        : [{ label: "Submit category request", href: "/admin/catalogue?tab=requests", hint: "Request MD review" }]),
      { label: "Open working queue", href: "/admin/queue", hint: "Triage incoming briefs" },
      { label: "Public product catalogue", href: "/catalogue", hint: "Inspect live storefront", external: true },
    ],
    [isSuperAdmin],
  );

  return (
    <div className={`adm-shell${collapsed ? " is-collapsed" : ""}`}>
      {/* Top Utility Bar — matched to public Rexyl navbar palette */}
      <header className="adm-topbar">
        <div className="adm-topbar-left">
          <button
            type="button"
            className="adm-rail-toggle"
            onClick={toggleCollapsed}
            aria-label={collapsed ? "Expand navigation sidebar" : "Minimize navigation sidebar"}
            aria-expanded={!collapsed}
            title={collapsed ? "Expand sidebar" : "Minimize to icon rail"}
          >
            <RailToggleIcon collapsed={collapsed} />
          </button>

          <Link href="/admin" prefetch={true} className="adm-brand" aria-label="Rexyl Admin Dashboard">
            <RexylLogo variant="dark" height={25} />
          </Link>
          <span className="adm-portal-pill">Admin Console</span>
        </div>

        <div className="adm-topbar-right">
          <button
            type="button"
            className="adm-jump-btn"
            onClick={() => {
              setJumpQuery("");
              setJumpOpen(true);
            }}
            aria-label="Jump to section (Ctrl+K)"
          >
            <SearchIcon />
            <span>Jump to…</span>
            <kbd className="adm-kbd">Ctrl K</kbd>
          </button>

          <div className="adm-quick-wrap" ref={quickRef}>
            <button
              type="button"
              className="adm-quick-btn"
              aria-expanded={quickOpen}
              aria-haspopup="menu"
              onClick={() => setQuickOpen((o) => !o)}
            >
              <BoltIcon />
              <span>Quick actions</span>
              <kbd className="adm-kbd adm-kbd-on-accent">Alt+Q</kbd>
            </button>
            {quickOpen ? (
              <div className="adm-quick-menu" role="menu">
                {quickActions.map((act) =>
                  act.external ? (
                    <a
                      key={act.href}
                      href={act.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="adm-quick-item"
                      role="menuitem"
                      onClick={() => setQuickOpen(false)}
                    >
                      <div>
                        <strong>{act.label}</strong>
                        <span>{act.hint}</span>
                      </div>
                      <ExternalIcon />
                    </a>
                  ) : (
                    <Link
                      key={act.href}
                      href={act.href}
                      prefetch={true}
                      className="adm-quick-item"
                      role="menuitem"
                      onClick={() => setQuickOpen(false)}
                    >
                      <div>
                        <strong>{act.label}</strong>
                        <span>{act.hint}</span>
                      </div>
                    </Link>
                  ),
                )}
              </div>
            ) : null}
          </div>

          <span className={`adm-role-chip${isSuperAdmin ? " is-super" : ""}`} title={`${staff.fullName} · ${staff.email}`}>
            {isSuperAdmin ? "Super Admin" : "Admin"}
          </span>

          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="adm-top-icon-link"
            title="Open public website"
            aria-label="Open public website"
          >
            <ExternalIcon />
          </a>

          <div className="adm-signout-wrap" title="Sign out">
            {signOutSlot}
          </div>
        </div>
      </header>

      {/* Body Grid: Collapsible Left Icon Rail + Calm Warm Linen Main Canvas */}
      <div className="adm-body">
        <aside className="adm-rail" aria-label="Primary admin navigation">
          <nav className="adm-rail-nav">
            {groups.map((group, idx) => (
              <div key={group.name ?? idx} className="adm-rail-group">
                {group.name && !collapsed ? (
                  <div className="adm-rail-group-label">{group.name}</div>
                ) : idx > 0 ? (
                  <div className="adm-rail-divider" aria-hidden="true" />
                ) : null}

                {group.items.map((item) => {
                  const isActive = item.exact
                    ? pathname === item.href
                    : pathname === item.href || pathname.startsWith(`${item.href}/`);
                  const isPending = pendingHref === item.href && !isActive;

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      prefetch={true}
                      aria-current={isActive ? "page" : undefined}
                      aria-label={item.label}
                      className={`adm-rail-link${isActive ? " is-active" : ""}${isPending ? " is-pending" : ""}`}
                      onClick={() => {
                        if (!isActive) setPendingHref(item.href);
                      }}
                      onMouseEnter={(e) => {
                        if (!collapsed) return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        setHoveredTip({
                          label: item.label,
                          group: item.group,
                          badge: item.badge,
                          badgeTone: item.badgeTone,
                          top: rect.top + rect.height / 2,
                        });
                      }}
                      onMouseLeave={() => setHoveredTip(null)}
                      onFocus={(e) => {
                        if (!collapsed) return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        setHoveredTip({
                          label: item.label,
                          group: item.group,
                          badge: item.badge,
                          badgeTone: item.badgeTone,
                          top: rect.top + rect.height / 2,
                        });
                      }}
                      onBlur={() => setHoveredTip(null)}
                    >
                      <span className="adm-rail-icon">
                        <NavIcon icon={item.icon} />
                        {collapsed && item.badge && item.badgeTone === "danger" ? (
                          <span className="adm-rail-dot" aria-hidden="true" />
                        ) : null}
                      </span>
                      {!collapsed ? (
                        <>
                          <span className="adm-rail-label">{item.label}</span>
                          {item.badge ? (
                            <span className={`adm-rail-badge${item.badgeTone === "danger" ? " is-danger" : ""}`}>
                              {item.badge}
                            </span>
                          ) : null}
                        </>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>

          {!collapsed ? (
            <div className="adm-rail-foot">
              <div className="adm-rail-user">
                <strong>{staff.fullName}</strong>
                <span>{staff.email}</span>
              </div>
            </div>
          ) : null}
        </aside>

        {/* Floating Hover Details Tooltip for Minimized Icon Rail (never clipped by sidebar scroll!) */}
        {collapsed && hoveredTip ? (
          <div
            className="adm-rail-tooltip"
            style={{ top: hoveredTip.top }}
            role="tooltip"
          >
            <div className="adm-rail-tooltip-head">
              <strong>{hoveredTip.label}</strong>
              {hoveredTip.badge ? (
                <span className={`adm-rail-badge${hoveredTip.badgeTone === "danger" ? " is-danger" : ""}`}>
                  {hoveredTip.badge}
                </span>
              ) : null}
            </div>
            {hoveredTip.group ? <span className="adm-rail-tooltip-sub">{hoveredTip.group}</span> : null}
          </div>
        ) : null}

        {/* Main Workspace Canvas */}
        <main className="desk-main adm-main" id="main">
          <nav className="adm-breadcrumb" aria-label="Workspace location">
            <Link href="/admin">Rexyl Textile Ltd.</Link>
            {activeNav?.group ? (
              <>
                <span aria-hidden="true">›</span>
                <span>{activeNav.group}</span>
              </>
            ) : null}
            {activeNav ? (
              <>
                <span aria-hidden="true">›</span>
                <strong aria-current="page">{activeNav.label}</strong>
              </>
            ) : null}
          </nav>

          {children}
        </main>
      </div>

      {/* Ctrl+K Jump Command Palette */}
      {jumpOpen ? (
        <div
          className="admin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Jump to section"
          onClick={() => setJumpOpen(false)}
        >
          <div className="adm-jump-modal" onClick={(e) => e.stopPropagation()}>
            <div className="adm-jump-input-row">
              <SearchIcon />
              <input
                ref={jumpInputRef}
                type="search"
                value={jumpQuery}
                onChange={(e) => setJumpQuery(e.target.value)}
                placeholder="Jump to any section…"
                aria-label="Filter admin sections"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && jumpResults[0]) {
                    router.push(jumpResults[0].href);
                    setJumpOpen(false);
                  }
                }}
              />
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setJumpOpen(false)}>
                Esc
              </button>
            </div>
            <div className="adm-jump-list">
              {jumpResults.length === 0 ? (
                <p className="small muted" style={{ padding: "14px 16px", margin: 0 }}>No matching sections.</p>
              ) : (
                jumpResults.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="adm-jump-item"
                    onClick={() => setJumpOpen(false)}
                  >
                    <span className="adm-jump-item-left">
                      <NavIcon icon={item.icon} />
                      <span>{item.label}</span>
                    </span>
                    <span className="adm-jump-item-right">
                      {item.badge ? (
                        <span className={`adm-rail-badge${item.badgeTone === "danger" ? " is-danger" : ""}`}>
                          {item.badge}
                        </span>
                      ) : null}
                      {item.group ? <span className="small muted">{item.group}</span> : null}
                    </span>
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export { SignOutIcon };
