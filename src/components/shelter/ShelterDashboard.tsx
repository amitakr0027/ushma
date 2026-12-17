"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight, Boxes, ClipboardList, HeartHandshake, Plus, Truck } from "lucide-react";
import { useWorkspace } from "@/hooks/useWorkspace";
import { formatUtcDate } from "@/lib/utils/format";
import { Button, EmptyState, Notice, PageHeading, Panel, StatCard, StatusBadge } from "@/components/ui/Ui";
import { validateRequest } from "@/lib/validations/workflows";
import { ITEM_CATEGORIES, type ItemCategory, type RequestUrgency } from "@/types";
import type { CreateRequestInput } from "@/lib/services/contracts";

const categoryLabels: Record<ItemCategory, string> = { BLANKETS: "Blankets", JACKETS: "Jackets", SWEATERS: "Sweaters", OTHER: "Other winter essentials" };
const urgencyLabels: Record<RequestUrgency, string> = { LOW: "Low", MEDIUM: "Medium", HIGH: "High", CRITICAL: "Critical" };

export function ShelterDashboard() {
  const { workspace, addRequest, confirmReceipt } = useWorkspace();
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const openRequests = workspace.requests.filter((request) => !["FULFILLED", "CANCELLED"].includes(request.status)).length;
  const matchedRequests = workspace.requests.filter((request) => request.requestedQuantity > request.reservedQuantity + request.fulfilledQuantity && workspace.inventory.some((item) => item.itemType === request.itemType && item.availableQuantity > 0)).length;
  const delivered = workspace.deliveries.filter((delivery) => delivery.deliveryStatus === "DELIVERED").length;

  function submitRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const input: CreateRequestInput = {
      itemType: String(data.get("itemType")) as ItemCategory,
      requestedQuantity: Number(data.get("requestedQuantity")),
      urgency: String(data.get("urgency")) as RequestUrgency,
      beneficiaryCount: Number(data.get("beneficiaryCount")),
      location: { serviceArea: String(data.get("location") ?? "") },
    };
    const result = validateRequest(input);
    if (!result.ok) { setError(result.message); setFeedback(""); return; }
    const action = addRequest(result.value);
    event.currentTarget.reset();
    setError("");
    setFeedback(action.message);
  }

  function handleConfirm(deliveryId: string) {
    const result = confirmReceipt(deliveryId);
    setFeedback(result.message);
    setError(result.ok ? "" : result.message);
  }

  return (
    <>
      <PageHeading kicker="SHELTER PREVIEW · DEMO DATA" title="Request what your community needs." description="Review sample availability, request winter essentials and follow the demo delivery flow." action={<a className="app-button button-primary" href="#create-request"><Plus size={16} /> New request</a>} />
      <div className="organization-summary"><div className="organization-avatar"><HeartHandshake size={23} /></div><div><span className="section-kicker">SAMPLE ORGANIZATION</span><h2>Shanti Community Shelter</h2><p>Indiranagar · Bengaluru · Demo profile</p></div><StatusBadge tone="blue">Preview profile</StatusBadge></div>
      <div className="app-stat-grid"><StatCard label="Open requests" value={openRequests} detail="In this browser session" icon={<ClipboardList size={18} />} /><StatCard label="Matched inventory" value={matchedRequests} detail="Sample category matches" icon={<Boxes size={18} />} tone="green" /><StatCard label="Ready to confirm" value={delivered} detail="Demo deliveries marked delivered" icon={<Truck size={18} />} tone="blue" /></div>
      <div className="app-dashboard-grid donor-grid">
        <Panel title="Create a supply request" description="The demo matcher checks item category and available quantity only." className="form-panel">
          <form id="create-request" className="app-form" onSubmit={submitRequest}>
            <div className="app-form-grid"><label>Item category<select name="itemType" defaultValue="BLANKETS" required>{ITEM_CATEGORIES.map((category) => <option key={category} value={category}>{categoryLabels[category]}</option>)}</select></label><label>Quantity needed<input name="requestedQuantity" type="number" inputMode="numeric" min="1" max="999" step="1" defaultValue="6" required /></label><label>Urgency<select name="urgency" defaultValue="MEDIUM" required>{Object.entries(urgencyLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>People to support<input name="beneficiaryCount" type="number" inputMode="numeric" min="1" max="10000" step="1" defaultValue="10" required /></label><label className="form-span-all">Shelter location<input name="location" autoComplete="street-address" maxLength={120} placeholder="Shelter name and neighbourhood" required /></label></div>
            {error && <Notice tone="error">{error}</Notice>}{feedback && <Notice tone="success">{feedback}</Notice>}
            <Button type="submit"><Plus size={15} /> Add demo request</Button>
          </form>
        </Panel>
      <Panel id="matched-inventory" title="Inventory matches" description="Matches are for preview purposes and are not reserved until a volunteer claims them in the demo flow.">
          {workspace.inventory.length === 0 ? <EmptyState title="No sample stock yet" description="A donor can add inventory in this same tab’s workspace." action={<a className="inline-app-link" href="/dashboard/donor">Visit donor preview <ArrowRight size={14} /></a>} /> : <div className="match-list">{workspace.inventory.map((item) => <div className="match-row" key={item.id}><div className="match-icon"><Boxes size={17} /></div><div className="match-info"><strong>{categoryLabels[item.itemType]}</strong><span>{item.pickupLocation.serviceArea} · {item.condition.replaceAll("_", " ")}</span></div><div className="match-stock"><strong>{item.availableQuantity}</strong><small>available</small></div></div>)}</div>}
          <p className="app-muted-copy">No distance, urgency or beneficiary scoring is used in this frontend preview.</p>
        </Panel>
      </div>
      <Panel id="request-history" title="Request history" description="Requests created by this sample shelter profile." className="table-panel">
        {workspace.requests.length === 0 ? <EmptyState title="No sample requests" description="Create a supply request to see its preview status here." /> : <div className="responsive-table-wrap"><table className="app-table"><thead><tr><th>Item</th><th>Quantity</th><th>Reserved</th><th>Fulfilled</th><th>Urgency</th><th>Beneficiaries</th><th>Match</th><th>Status</th></tr></thead><tbody>{workspace.requests.map((request) => { const hasMatch = workspace.inventory.some((item) => item.itemType === request.itemType && item.availableQuantity > 0); return <tr key={request.id}><td data-label="Item">{categoryLabels[request.itemType]}</td><td data-label="Quantity">{request.requestedQuantity} requested</td><td data-label="Reserved">{request.reservedQuantity}</td><td data-label="Fulfilled">{request.fulfilledQuantity}</td><td data-label="Urgency"><StatusBadge tone={request.urgency === "CRITICAL" || request.urgency === "HIGH" ? "orange" : "neutral"}>{urgencyLabels[request.urgency]}</StatusBadge></td><td data-label="Beneficiaries">{request.beneficiaryCount}</td><td data-label="Match">{hasMatch ? "Category match" : "Waiting for stock"}</td><td data-label="Status"><StatusBadge tone={request.status === "FULFILLED" ? "green" : request.status === "OPEN" ? "neutral" : "blue"}>{request.status.replaceAll("_", " ")}</StatusBadge></td></tr>; })}</tbody></table></div>}
      </Panel>
      <Panel title="Confirm a delivery" description="A shelter receipt confirmation appears only after a volunteer marks a demo delivery complete.">
        {workspace.deliveries.filter((delivery) => delivery.deliveryStatus === "DELIVERED").length === 0 ? <EmptyState title="Nothing ready to confirm" description="When a volunteer preview marks a sample assignment delivered, it will appear here." /> : <div className="confirm-list">{workspace.deliveries.filter((delivery) => delivery.deliveryStatus === "DELIVERED").map((delivery) => <div className="confirm-row" key={delivery.id}><div><strong>Sample delivery</strong><span>Received goods · {delivery.completedAt ? formatUtcDate(delivery.completedAt) : "Today"}</span></div><Button variant="secondary" onClick={() => handleConfirm(delivery.id)}>Confirm receipt <ArrowRight size={14} /></Button></div>)}</div>}
        {error && <Notice tone="error">{error}</Notice>}{feedback && <Notice tone="success">{feedback}</Notice>}
      </Panel>
    </>
  );
}
