"use client";

import { useState, type ChangeEvent } from "react";
import { ArrowRight, Check, MapPin, PackageCheck, ShieldAlert, Truck } from "lucide-react";
import { useWorkspace } from "@/hooks/useWorkspace";
import { formatUtcDate } from "@/lib/utils/format";
import { Button, EmptyState, Notice, PageHeading, Panel, StatCard, StatusBadge } from "@/components/ui/Ui";
import type { DeliveryStatus, ItemCategory } from "@/types";

const categoryLabels: Record<ItemCategory, string> = { BLANKETS: "Blankets", JACKETS: "Jackets", SWEATERS: "Sweaters", OTHER: "Other winter essentials" };

function nextDeliveryAction(status: DeliveryStatus): { label: string; next: Exclude<DeliveryStatus, "PENDING" | "CONFIRMED"> } | null {
  if (status === "PENDING") return { label: "Mark picked up", next: "PICKED_UP" };
  if (status === "PICKED_UP") return { label: "Start delivery", next: "IN_TRANSIT" };
  if (status === "IN_TRANSIT") return { label: "Mark delivered", next: "DELIVERED" };
  return null;
}

export function VolunteerDashboard() {
  const { workspace, claimAssignment, updateDelivery } = useWorkspace();
  const [notice, setNotice] = useState("");
  const [noticeIsError, setNoticeIsError] = useState(false);
  const [proofFileNames, setProofFileNames] = useState<Record<string, string>>({});
  const assignments = workspace.requests.filter((request) => request.status !== "FULFILLED" && request.status !== "CANCELLED" && request.requestedQuantity > request.reservedQuantity + request.fulfilledQuantity && workspace.inventory.some((item) => item.itemType === request.itemType && item.availableQuantity > 0));
  const volunteerReservations = workspace.reservations.filter((reservation) => reservation.volunteerId === "demo-volunteer");
  const activeDeliveries = workspace.deliveries.filter((delivery) => volunteerReservations.some((reservation) => reservation.id === delivery.reservationId) && delivery.deliveryStatus !== "CONFIRMED");
  const completedDeliveries = workspace.deliveries.filter((delivery) => volunteerReservations.some((reservation) => reservation.id === delivery.reservationId) && ["DELIVERED", "CONFIRMED"].includes(delivery.deliveryStatus));

  function tell(result: { ok: boolean; message: string }) {
    setNotice(result.message);
    setNoticeIsError(!result.ok);
  }

  function handleProof(event: ChangeEvent<HTMLInputElement>, deliveryId: string) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) {
      event.currentTarget.value = "";
      tell({ ok: false, message: "Choose an image up to 5 MB. It will only be selected in this preview; no upload occurs." });
      return;
    }
    setProofFileNames((current) => ({ ...current, [deliveryId]: file.name }));
    tell({ ok: true, message: "Image selected for this preview only. It was not uploaded." });
  }

  return (
    <>
      <PageHeading kicker="VOLUNTEER PREVIEW Â· DEMO DATA" title="Carry warmth the last mile." description="Claim sample assignments and walk through delivery updates. No real pickup or route is created." />
      <div className="app-stat-grid"><StatCard label="Available assignments" value={assignments.length} detail="Sample matched requests" icon={<PackageCheck size={18} />} /><StatCard label="Active deliveries" value={activeDeliveries.length} detail="In this preview session" icon={<Truck size={18} />} tone="orange" /><StatCard label="Delivery history" value={completedDeliveries.length} detail="Demo status only" icon={<Check size={18} />} tone="green" /></div>
      {notice && <Notice tone={noticeIsError ? "error" : "success"}>{notice}</Notice>}
      <Panel id="assignments" title="Available assignments" description="Sample pickup and destination details. Use the claim button to continue the demo workflow.">
        {assignments.length === 0 ? <EmptyState title="No open demo assignments" description="A shelter can create a request that matches sample inventory in the same tab." action={<a className="inline-app-link" href="/dashboard/shelter">Open shelter preview <ArrowRight size={14} /></a>} /> : <div className="assignment-grid">{assignments.map((request) => { const inventory = workspace.inventory.find((item) => item.itemType === request.itemType && item.availableQuantity > 0); const remaining = request.requestedQuantity - request.reservedQuantity - request.fulfilledQuantity; const quantity = Math.min(remaining, inventory?.availableQuantity ?? 0); return <article className="assignment-card" key={request.id}><div className="assignment-card-top"><StatusBadge tone={request.urgency === "CRITICAL" || request.urgency === "HIGH" ? "orange" : "blue"}>{request.urgency} PRIORITY</StatusBadge><span className="assignment-quantity">{quantity} items</span></div><h3>{categoryLabels[request.itemType]} for {request.beneficiaryCount} people</h3><div className="assignment-location"><span><MapPin size={15} /> Pickup</span><p>{inventory?.pickupLocation.serviceArea ?? "Sample donor point"}</p></div><div className="assignment-location"><span><MapPin size={15} /> Destination</span><p>{request.location.serviceArea}</p></div><p className="assignment-demo-note">Sample locations Â· no map or route is connected</p><Button disabled={!quantity} onClick={() => tell(claimAssignment(request.id))}>{quantity ? "Claim demo assignment" : "No sample stock available"}<ArrowRight size={15} /></Button></article>; })}</div>}
      </Panel>
      <Panel title="My claimed assignments" description="Progress updates change only this tabâ€™s in-memory sample data." className="table-panel">
        {activeDeliveries.length === 0 ? <EmptyState title="Nothing claimed yet" description="Claim an available sample assignment to see pickup and delivery controls here." /> : <div className="delivery-list">{activeDeliveries.map((delivery) => { const reservation = volunteerReservations.find((item) => item.id === delivery.reservationId); const request = workspace.requests.find((item) => item.id === reservation?.requestId); const inventory = workspace.inventory.find((item) => item.id === reservation?.inventoryId); const next = nextDeliveryAction(delivery.deliveryStatus); return <article className="delivery-card" key={delivery.id}><div className="delivery-card-header"><div><span className="section-kicker">SAMPLE DELIVERY Â· {reservation?.quantity ?? 0} ITEMS</span><h3>{categoryLabels[request?.itemType ?? "OTHER"]}</h3></div><StatusBadge tone={delivery.deliveryStatus === "IN_TRANSIT" ? "orange" : "blue"}>{delivery.deliveryStatus.replaceAll("_", " ")}</StatusBadge></div><div className="delivery-points"><div><span className="delivery-point-dot pickup-dot" /><div><small>Pickup</small><strong>{inventory?.pickupLocation.serviceArea ?? "Sample donor point"}</strong></div></div><div><span className="delivery-point-dot destination-dot" /><div><small>Destination</small><strong>{request?.location.serviceArea ?? "Sample shelter"}</strong></div></div></div><div className="delivery-controls">{next && <Button onClick={() => tell(updateDelivery(delivery.id, next.next))}>{next.label}<ArrowRight size={14} /></Button>}<label className="proof-upload">Choose delivery proof<input type="file" accept="image/*" onChange={(event) => handleProof(event, delivery.id)} /><span>Image, maximum 5 MB Â· preview only</span></label></div>{proofFileNames[delivery.id] && <Notice>Selected in this browser: {proofFileNames[delivery.id]}. The image was not uploaded.</Notice>}</article>; })}</div>}
        <div className="security-note"><ShieldAlert size={15} /><span>Real proof uploads require short-lived presigned S3 URLs and server-side ownership checks.</span></div>
      </Panel>
      <Panel id="delivery-history" title="Delivery history" description="Sample deliveries completed or awaiting shelter confirmation.">
        {completedDeliveries.length === 0 ? <EmptyState title="No completed demo deliveries" description="Completed sample items will be listed here." /> : <div className="responsive-table-wrap"><table className="app-table"><thead><tr><th>Delivery</th><th>Item quantity</th><th>Status</th><th>Completion</th></tr></thead><tbody>{completedDeliveries.map((delivery) => { const reservation = volunteerReservations.find((item) => item.id === delivery.reservationId); const request = workspace.requests.find((item) => item.id === reservation?.requestId); return <tr key={delivery.id}><td data-label="Delivery">{request?.location.serviceArea ?? "Sample shelter"}</td><td data-label="Item quantity">{categoryLabels[request?.itemType ?? "OTHER"]} Â· {reservation?.quantity ?? 0}</td><td data-label="Status"><StatusBadge tone={delivery.deliveryStatus === "CONFIRMED" ? "green" : "blue"}>{delivery.deliveryStatus.replaceAll("_", " ")}</StatusBadge></td><td data-label="Completion">{delivery.completedAt ? formatUtcDate(delivery.completedAt) : "Sample date"}</td></tr>; })}</tbody></table></div>}
      </Panel>
    </>
  );
}
