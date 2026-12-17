"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight, Boxes, Heart, PackageCheck, Plus, Truck } from "lucide-react";
import { useWorkspace } from "@/hooks/useWorkspace";
import { Button, EmptyState, Notice, PageHeading, Panel, StatCard, StatusBadge } from "@/components/ui/Ui";
import { validateDonation } from "@/lib/validations/workflows";
import { ITEM_CATEGORIES, type Donation, type DonationCondition, type ItemCategory } from "@/types";
import type { CreateDonationInput } from "@/lib/services/contracts";

const categoryLabels: Record<ItemCategory, string> = { BLANKETS: "Blankets", JACKETS: "Jackets", SWEATERS: "Sweaters", OTHER: "Other winter essentials" };
const conditionLabels: Record<DonationCondition, string> = { NEW: "New", GOOD: "Good condition", GENTLY_USED: "Gently used" };

export function DonorDashboard() {
  const { workspace, addDonation } = useWorkspace();
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const allocated = workspace.donations.reduce((total, donation) => total + donation.allocatedQuantity, 0);
  const totalItems = workspace.donations.reduce((total, donation) => total + donation.quantity, 0);

  function deliveryLabel(donation: Donation) {
    const inventoryIds = workspace.inventory.filter((item) => item.donationId === donation.id).map((item) => item.id);
    const reservationIds = workspace.reservations.filter((item) => inventoryIds.includes(item.inventoryId)).map((item) => item.id);
    const statuses = workspace.deliveries.filter((item) => reservationIds.includes(item.reservationId)).map((item) => item.deliveryStatus);
    if (statuses.includes("IN_TRANSIT")) return "On the way";
    if (statuses.includes("PICKED_UP")) return "Picked up";
    if (statuses.includes("DELIVERED")) return "Awaiting shelter receipt";
    if (statuses.length > 0 && statuses.every((status) => status === "CONFIRMED")) return "Receipt confirmed";
    return donation.allocatedQuantity > 0 ? "Allocated" : "Not allocated";
  }

  function submitDonation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const input: CreateDonationInput = {
      itemType: String(data.get("itemType")) as ItemCategory,
      quantity: Number(data.get("quantity")),
      condition: String(data.get("condition")) as DonationCondition,
      pickupLocation: { serviceArea: String(data.get("pickupLocation") ?? "") },
    };
    const result = validateDonation(input);
    if (!result.ok) { setError(result.message); setFeedback(""); return; }
    addDonation(result.value);
    event.currentTarget.reset();
    setError("");
    setFeedback("Added to the shared demo workspace. This is not a real donation or pickup booking.");
  }

  return (
    <>
      <PageHeading kicker="DONOR PREVIEW · DEMO DATA" title="Share a little warmth." description="List winter essentials for the sample community and follow their preview status." action={<a className="app-button button-primary" href="#create-donation"><Plus size={16} /> Add a donation</a>} />
      <div className="app-stat-grid"><StatCard label="Items listed" value={totalItems} detail="Sample items in this session" icon={<Boxes size={18} />} /><StatCard label="Allocated" value={allocated} detail="Preview allocations" icon={<PackageCheck size={18} />} tone="green" /><StatCard label="Donation entries" value={workspace.donations.length} detail="Not persisted" icon={<Heart size={18} />} tone="blue" /></div>
      <div className="app-dashboard-grid donor-grid">
        <Panel title="List winter essentials" description="Add a sample item to the in-memory workspace." className="form-panel" >
          <form id="create-donation" className="app-form" onSubmit={submitDonation}>
            <div className="app-form-grid"><label>Item category<select name="itemType" defaultValue="BLANKETS" required>{ITEM_CATEGORIES.map((category) => <option key={category} value={category}>{categoryLabels[category]}</option>)}</select></label><label>Quantity<input name="quantity" type="number" inputMode="numeric" min="1" max="999" step="1" defaultValue="1" required /></label><label>Item condition<select name="condition" defaultValue="GOOD" required>{Object.entries(conditionLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label className="form-span-all">Pickup location<input name="pickupLocation" autoComplete="street-address" maxLength={120} placeholder="Neighbourhood or collection point" required /></label></div>
            {error && <Notice tone="error">{error}</Notice>}{feedback && <Notice tone="success">{feedback}</Notice>}
            <Button type="submit"><Plus size={15} /> Add to demo inventory</Button>
          </form>
        </Panel>
        <Panel title="Donation journey" description="A sample view of allocations and delivery progress.">
          <div className="journey-summary"><span className="journey-step done"><Heart size={15} /> Listed</span><ArrowRight size={15} /><span className={allocated > 0 ? "journey-step done" : "journey-step"}><Boxes size={15} /> Matched</span><ArrowRight size={15} /><span className="journey-step"><Truck size={15} /> Delivered</span></div>
          <p className="app-muted-copy">New items become visible to the shelter preview in this tab. Allocations and deliveries shown here are sample workflow states, not confirmed logistics.</p>
          <a className="inline-app-link" href="/dashboard/shelter">View shelter matches <ArrowRight size={14} /></a>
        </Panel>
      </div>
      <Panel title="Your donation history" description="Demo records reset when the page reloads." className="table-panel" >
        {workspace.donations.length === 0 ? <EmptyState title="No demo donations yet" description="Add a winter item above to start the preview workflow." /> : <div className="responsive-table-wrap"><table className="app-table"><thead><tr><th>Item</th><th>Quantity</th><th>Condition</th><th>Pickup location</th><th>Allocation</th><th>Delivery</th></tr></thead><tbody>{workspace.donations.map((donation) => { const currentDelivery = deliveryLabel(donation); return <tr key={donation.id}><td data-label="Item">{categoryLabels[donation.itemType]}</td><td data-label="Quantity">{donation.quantity} <span className="table-secondary">({donation.allocatedQuantity} allocated)</span></td><td data-label="Condition">{conditionLabels[donation.condition]}</td><td data-label="Pickup location">{donation.pickupLocation.serviceArea}</td><td data-label="Allocation"><StatusBadge tone={donation.allocatedQuantity > 0 ? "orange" : "green"}>{donation.status.replaceAll("_", " ")}</StatusBadge></td><td data-label="Delivery"><StatusBadge tone={currentDelivery === "Receipt confirmed" ? "green" : "blue"}>{currentDelivery}</StatusBadge></td></tr>; })}</tbody></table></div>}
      </Panel>
      <Panel title="Inventory created from donations" description="Sample inventory only. A real service must reserve quantities atomically on the server." className="table-panel" >
        {workspace.inventory.length === 0 ? <EmptyState title="Inventory is empty" description="Add a donor preview item to see it listed here." /> : <div className="responsive-table-wrap"><table className="app-table"><thead><tr><th>Category</th><th>Available</th><th>Condition</th><th>Pickup point</th><th>Inventory status</th></tr></thead><tbody>{workspace.inventory.map((item) => <tr key={item.id}><td data-label="Category">{categoryLabels[item.itemType]}</td><td data-label="Available">{item.availableQuantity} of {item.totalQuantity}</td><td data-label="Condition">{conditionLabels[item.condition]}</td><td data-label="Pickup point">{item.pickupLocation.serviceArea}</td><td data-label="Status"><StatusBadge tone={item.availableQuantity ? "green" : "neutral"}>{item.status.replaceAll("_", " ")}</StatusBadge></td></tr>)}</tbody></table></div>}
      </Panel>
    </>
  );
}
