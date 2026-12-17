import Link from "next/link";
import { ArrowUpRight, Heart, PackageCheck, Users, HandHeart } from "lucide-react";
import { PageHeading, Panel } from "@/components/ui/Ui";
import type { UserRole } from "@/types";

const workspaces: { role: UserRole; label: string; description: string; href: string; icon: typeof Heart; tone: string }[] = [
  { role: "DONOR", label: "Donor", description: "Add warm essentials and follow how they move through the community preview.", href: "/dashboard/donor", icon: Heart, tone: "orange" },
  { role: "SHELTER", label: "Shelter / NGO", description: "Create a supply request and review sample inventory matches.", href: "/dashboard/shelter", icon: HandHeart, tone: "green" },
  { role: "VOLUNTEER", label: "Volunteer", description: "Browse sample assignments and preview delivery status updates.", href: "/dashboard/volunteer", icon: PackageCheck, tone: "blue" },
  { role: "ADMIN", label: "Administrator", description: "Review clearly labelled sample activity and inventory totals.", href: "/dashboard/admin", icon: Users, tone: "cream" },
];

export function DashboardHome() {
  return (
    <>
      <PageHeading kicker="COMMUNITY WORKSPACE" title="Choose your way to help." description="Explore each part of Ushma using sample data. No role is signed in and each preview stays in this browser session." />
      <Panel title="Explore a role preview" description="The donor-to-shelter-to-volunteer journey can be followed across these pages during this session.">
        <div className="workspace-grid">{workspaces.map(({ role, label, description, href, icon: Icon, tone }) => <Link className="workspace-card" href={href} key={role}><span className={`app-stat-icon tone-${tone}`}><Icon size={19} aria-hidden="true" /></span><span className="workspace-card-arrow"><ArrowUpRight size={17} /></span><h3>{label}</h3><p>{description}</p><span className="workspace-card-link">Open {label.toLowerCase()} preview <ArrowUpRight size={14} /></span></Link>)}</div>
      </Panel>
      <div className="app-note-grid"><div className="app-note-card"><strong>No account is signed in</strong><p>Opening a role page is just a frontend preview. Authorization starts only after Cognito and backend role checks are connected.</p></div><div className="app-note-card"><strong>Safe to explore with sample data</strong><p>Changes appear only in this tab’s in-memory demo workspace and are discarded on reload.</p></div></div>
    </>
  );
}
