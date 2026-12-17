"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Activity, ArrowRight, Bell, Boxes, ClipboardList, Heart, Home, LogOut, Menu, PackageCheck, Settings, ShieldCheck, Users, X } from "lucide-react";
import { DemoBanner } from "@/components/ui/Ui";
import type { UserRole } from "@/types";

type AppRole = UserRole | "WORKSPACES";
type NavItem = { label: string; href: string; icon: typeof Home };

const roleMeta: Record<UserRole, { label: string; greeting: string; nav: NavItem[] }> = {
  DONOR: { label: "Donor", greeting: "Donor preview", nav: [
    { label: "Overview", href: "/dashboard/donor", icon: Home }, { label: "My donations", href: "/dashboard/donor#donation-history", icon: Heart }, { label: "Available inventory", href: "/dashboard/donor#inventory", icon: Boxes },
  ] },
  SHELTER: { label: "Shelter / NGO", greeting: "Shelter preview", nav: [
    { label: "Overview", href: "/dashboard/shelter", icon: Home }, { label: "Supply requests", href: "/dashboard/shelter#request-history", icon: ClipboardList }, { label: "Matched inventory", href: "/dashboard/shelter#matched-inventory", icon: Boxes },
  ] },
  VOLUNTEER: { label: "Volunteer", greeting: "Volunteer preview", nav: [
    { label: "Overview", href: "/dashboard/volunteer", icon: Home }, { label: "Assignments", href: "/dashboard/volunteer#assignments", icon: PackageCheck }, { label: "Delivery history", href: "/dashboard/volunteer#delivery-history", icon: Activity },
  ] },
  ADMIN: { label: "Administrator", greeting: "Admin preview", nav: [
    { label: "Overview", href: "/dashboard/admin", icon: Home }, { label: "Inventory", href: "/dashboard/admin#inventory-monitor", icon: Boxes }, { label: "Activity", href: "/dashboard/admin#recent-activity", icon: Activity }, { label: "People", href: "/dashboard/admin#community-stats", icon: Users },
  ] },
};

function roleFromPath(pathname: string): AppRole {
  if (pathname === "/dashboard") return "WORKSPACES";
  const segment = pathname.split("/")[2]?.toUpperCase();
  return segment in roleMeta ? segment as UserRole : "WORKSPACES";
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const role = roleFromPath(pathname);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [message, setMessage] = useState("");
  const sidebarRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerWasOpenRef = useRef(false);
  const roleInfo = role === "WORKSPACES" ? null : roleMeta[role];
  const navItems: NavItem[] = roleInfo?.nav ?? [
    { label: "Choose a workspace", href: "/dashboard", icon: Home },
    ...Object.entries(roleMeta).map(([key, value]) => ({ label: `${value.label} preview`, href: `/dashboard/${key.toLowerCase()}`, icon: key === "ADMIN" ? ShieldCheck : key === "SHELTER" ? Boxes : key === "VOLUNTEER" ? PackageCheck : Heart })),
  ];

  useEffect(() => {
    if (!drawerOpen) {
      if (drawerWasOpenRef.current) {
        drawerWasOpenRef.current = false;
        menuButtonRef.current?.focus();
      }
      return;
    }

    drawerWasOpenRef.current = true;
    const sidebar = sidebarRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    sidebar?.querySelector<HTMLElement>("a[href]")?.focus();

    function handleDrawerKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setDrawerOpen(false);
        return;
      }
      if (event.key !== "Tab" || !sidebar) return;
      const focusable = Array.from(sidebar.querySelectorAll<HTMLElement>("a[href], button:not([disabled])"));
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && (document.activeElement === first || !sidebar.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !sidebar.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleDrawerKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleDrawerKeyDown);
    };
  }, [drawerOpen]);

  function logoutPlaceholder() {
    setMessage("Cognito is not connected. This preview has no account session to sign out of.");
    window.setTimeout(() => setMessage(""), 4000);
  }

  return (
    <div className="app-shell">
      {drawerOpen && <button className="app-drawer-backdrop" aria-label="Close navigation" onClick={() => setDrawerOpen(false)} />}
      <aside id="dashboard-sidebar" ref={sidebarRef} className={`app-sidebar${drawerOpen ? " app-sidebar-open" : ""}`} aria-label="Workspace navigation" role={drawerOpen ? "dialog" : undefined} aria-modal={drawerOpen || undefined}>
        <Link className="brand app-brand" href="/" onClick={() => setDrawerOpen(false)}><span className="brand-mark"><Heart size={16} /></span><span>ushma</span></Link>
        <div className="sidebar-workspace"><span className="sidebar-workspace-icon"><Heart size={16} /></span><span><strong>Winter warmth</strong><small>{roleInfo?.label ?? "Community preview"}</small></span></div>
        <span className="sidebar-label">WORKSPACE</span>
        <nav className="sidebar-nav" aria-label="Dashboard pages">{navItems.map((item) => { const Icon = item.icon; const isCurrent = pathname === item.href.split("#")[0]; return <Link key={item.href} href={item.href} onClick={() => setDrawerOpen(false)} aria-current={isCurrent ? "page" : undefined} className={isCurrent ? "nav-current" : ""}><Icon size={17} aria-hidden="true" /><span>{item.label}</span></Link>; })}</nav>
        <div className="sidebar-bottom"><div className="sidebar-demo-note"><span className="demo-note-dot" /><span>Preview mode<small>Data resets on reload</small></span></div><button className="sidebar-settings" onClick={() => setMessage("Settings will be available after Cognito is connected.")}><Settings size={16} />Settings</button><button className="sidebar-logout" onClick={logoutPlaceholder}><LogOut size={16} />Sign out <span>preview</span></button></div>
      </aside>
      <div className="app-main-column">
        <header className="app-topbar">
          <button ref={menuButtonRef} className="app-menu-toggle" onClick={() => setDrawerOpen(!drawerOpen)} aria-label={drawerOpen ? "Close dashboard navigation" : "Open dashboard navigation"} aria-controls="dashboard-sidebar" aria-expanded={drawerOpen}>{drawerOpen ? <X size={20} /> : <Menu size={20} />}</button>
          <div className="app-breadcrumb"><span>Ushma</span><span aria-hidden="true">/</span><strong>{roleInfo?.label ?? "Workspaces"}</strong></div>
          <div className="app-topbar-actions">
            <div className="notification-wrap"><button className="notification-button" aria-label="Demo notifications" aria-expanded={notificationsOpen} onClick={() => setNotificationsOpen(!notificationsOpen)}><Bell size={18} /><span /></button>{notificationsOpen && <div className="notification-popover" role="region" aria-label="Demo notifications"><strong>Preview notifications</strong><p>A blanket request is ready for volunteer pickup.</p><small>Sample notification · today</small></div>}</div>
            <div className="profile-chip"><span className="profile-avatar">U</span><span><strong>Demo visitor</strong><small>{roleInfo?.label ?? "No account"}</small></span></div>
            <button className="topbar-signout" onClick={logoutPlaceholder} aria-label="Sign out placeholder"><LogOut size={17} /></button>
          </div>
        </header>
        <main className="app-content"><DemoBanner compact />{children}</main>
        <footer className="app-footer"><span>USHMA · WARMTH THAT REACHES EVERYONE</span><Link href="/">Back to the public page <ArrowRight size={13} /></Link></footer>
      </div>
      {message && <div className="app-toast" role="status">{message}</div>}
    </div>
  );
}
