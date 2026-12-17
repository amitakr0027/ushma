"use client";

import { useMemo } from "react";
import { Activity, Boxes, HandHeart, Heart, PackageCheck, Users } from "lucide-react";
import { useWorkspace } from "@/hooks/useWorkspace";
import { DEMO_ACTIVITIES, DEMO_ADMIN_STATS } from "@/lib/demo-data";
import { EmptyState, PageHeading, Panel, StatCard, StatusBadge } from "@/components/ui/Ui";
import type { ItemCategory } from "@/types";

const categoryLabels: Record<ItemCategory, string> = { BLANKETS: "Blankets", JACKETS: "Jackets", SWEATERS: "Sweaters", OTHER: "Other essentials" };

export function AdminDashboard() {
  const { workspace } = useWorkspace();
  const allocatedItems = useMemo(() => workspace.inventory.reduce((total, item) => total + item.totalQuantity - item.availableQuantity, 0), [workspace.inventory]);

  return (
    <>
      <PageHeading kicker="ADMIN OVERVIEW · DEMO DATA" title="A community coming together." description="This dashboard contains illustrative figures and sample records only. It is not connected to an admin account or a live community." />
      <div id="community-stats" className="app-stat-grid admin-stat-grid"><StatCard label="Registered donors" value={DEMO_ADMIN_STATS.donors} detail="Illustrative demo count" icon={<Heart size={18} />} /><StatCard label="Shelters & NGOs" value={DEMO_ADMIN_STATS.shelters} detail="Illustrative demo count" icon={<HandHeart size={18} />} tone="green" /><StatCard label="Volunteers" value={DEMO_ADMIN_STATS.volunteers} detail="Illustrative demo count" icon={<Users size={18} />} tone="blue" /><StatCard label="Available items" value={workspace.inventory.reduce((sum, item) => sum + item.availableQuantity, 0)} detail="Sample inventory only" icon={<Boxes size={18} />} tone="cream" /></div>
      <div className="app-stat-grid app-stat-grid-secondary"><StatCard label="Pending requests" value={DEMO_ADMIN_STATS.pendingRequests} detail="Sample aggregate" icon={<Activity size={18} />} tone="orange" /><StatCard label="Active deliveries" value={DEMO_ADMIN_STATS.activeDeliveries} detail="Sample aggregate" icon={<PackageCheck size={18} />} tone="green" /><StatCard label="Items allocated" value={allocatedItems} detail="Derived from demo inventory" icon={<Boxes size={18} />} tone="blue" /></div>
      <div className="app-dashboard-grid admin-grid">
        <Panel id="inventory-monitor" title="Inventory monitor" description="Session-only sample inventory. Server-side reservations are not implemented in this phase." className="table-panel">
          {workspace.inventory.length === 0 ? <EmptyState title="No demo inventory" description="Sample donor items appear here when added in the donor preview." /> : <div className="responsive-table-wrap"><table className="app-table"><thead><tr><th>Category</th><th>Total</th><th>Available</th><th>Allocated</th><th>Condition</th><th>Status</th></tr></thead><tbody>{workspace.inventory.map((item) => <tr key={item.id}><td data-label="Category">{categoryLabels[item.itemType]}</td><td data-label="Total">{item.totalQuantity}</td><td data-label="Available">{item.availableQuantity}</td><td data-label="Allocated">{item.totalQuantity - item.availableQuantity}</td><td data-label="Condition">{item.condition.replaceAll("_", " ")}</td><td data-label="Status"><StatusBadge tone={item.availableQuantity > 0 ? "green" : "neutral"}>{item.status.replaceAll("_", " ")}</StatusBadge></td></tr>)}</tbody></table></div>}
        </Panel>
        <Panel id="recent-activity" title="Recent activity" description="Illustrative sample entries · no real people are represented.">
          <div className="activity-list">{DEMO_ACTIVITIES.map((activity) => <article className="activity-row" key={activity.title}><span className="activity-icon"><Activity size={15} /></span><div><strong>{activity.title}</strong><p>{activity.detail}</p><small>{activity.time}</small></div></article>)}</div>
        </Panel>
      </div>
      <Panel title="Allocation overview" description="A transparent look at what the demo data shows at this moment.">
        {workspace.inventory.length === 0 ? <EmptyState title="No allocations in the preview" description="Add demo inventory and follow it through the shelter and volunteer workspaces." /> : <div className="allocation-list">{workspace.inventory.map((item) => { const allocated = item.totalQuantity - item.availableQuantity; const percent = item.totalQuantity ? Math.min(100, Math.round(allocated / item.totalQuantity * 100)) : 0; return <div className="allocation-row" key={item.id}><div><span>{categoryLabels[item.itemType]}</span><strong>{allocated} of {item.totalQuantity} allocated</strong></div><div className="allocation-track" role="progressbar" aria-label={`${categoryLabels[item.itemType]} demo allocation`} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${percent}%` }} /></div><small>{percent}% · preview only</small></div>; })}</div>}
      </Panel>
    </>
  );
}
