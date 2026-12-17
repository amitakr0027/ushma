import type { ButtonHTMLAttributes, ReactNode } from "react";
import { ArrowRight, Database, Inbox } from "lucide-react";

export function DemoBanner({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`demo-banner${compact ? " demo-banner-compact" : ""}`} role="note">
      <Database size={15} aria-hidden="true" />
      <span><strong>DEMO WORKSPACE</strong> · Sample data stays in this browser session and resets when you reload. No account or real donations are connected.</span>
    </div>
  );
}

export function PageHeading({ kicker, title, description, action }: { kicker?: string; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="app-page-heading">
      <div>{kicker && <div className="section-kicker">{kicker}</div>}<h1>{title}</h1>{description && <p>{description}</p>}</div>
      {action && <div className="app-heading-action">{action}</div>}
    </div>
  );
}

export function Panel({ id, title, description, action, children, className = "" }: { id?: string; title: string; description?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section id={id} className={`app-panel ${className}`}>
      <div className="app-panel-heading"><div><h2>{title}</h2>{description && <p>{description}</p>}</div>{action}</div>
      {children}
    </section>
  );
}

export function StatCard({ label, value, detail, icon, tone = "orange" }: { label: string; value: string | number; detail: string; icon: ReactNode; tone?: "orange" | "green" | "blue" | "cream" }) {
  return (
    <article className="app-stat-card"><span className={`app-stat-icon tone-${tone}`} aria-hidden="true">{icon}</span><span className="app-stat-label">{label}</span><strong>{value}</strong><small>{detail}</small></article>
  );
}

export function StatusBadge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "green" | "orange" | "blue" | "red" }) {
  return <span className={`status-badge status-${tone}`}><span aria-hidden="true" />{children}</span>;
}

export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className="app-empty-state"><span className="empty-icon"><Inbox size={20} aria-hidden="true" /></span><h3>{title}</h3><p>{description}</p>{action}</div>;
}

export function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "success" | "error" }) {
  return <div className={`app-notice notice-${tone}`} role={tone === "error" ? "alert" : "status"}>{children}</div>;
}

export function Button({ children, variant = "primary", className = "", type = "button", disabled = false, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "quiet" }) {
  return <button className={`app-button button-${variant} ${className}`} type={type} disabled={disabled} {...props}>{children}</button>;
}

export function LinkButton({ href, children, variant = "secondary" }: { href: string; children: ReactNode; variant?: "primary" | "secondary" }) {
  return <a className={`app-button button-${variant}`} href={href}>{children}<ArrowRight size={15} aria-hidden="true" /></a>;
}
