import type { WorkspaceSnapshot } from "@/types";

export const DEMO_NOW = "2026-12-17T08:00:00.000Z";

export function createInitialDemoWorkspace(): WorkspaceSnapshot {
  return {
    donations: [
      { id: "donation-demo-1", donorId: "demo-donor", itemType: "BLANKETS", quantity: 24, allocatedQuantity: 6, condition: "GOOD", pickupLocation: { serviceArea: "Indiranagar, Bengaluru" }, status: "PARTIALLY_ALLOCATED", createdAt: DEMO_NOW, updatedAt: DEMO_NOW, version: 2 },
    ],
    inventory: [
      { id: "inventory-demo-1", donationId: "donation-demo-1", donorId: "demo-donor", itemType: "BLANKETS", totalQuantity: 24, availableQuantity: 18, condition: "GOOD", pickupLocation: { serviceArea: "Indiranagar, Bengaluru" }, status: "PARTIALLY_RESERVED", createdAt: DEMO_NOW, updatedAt: DEMO_NOW, version: 2 },
    ],
    requests: [
      { id: "request-demo-1", shelterId: "demo-shelter", itemType: "BLANKETS", requestedQuantity: 6, reservedQuantity: 6, fulfilledQuantity: 0, urgency: "HIGH", beneficiaryCount: 20, location: { serviceArea: "Shanti Community Shelter, Bengaluru" }, status: "IN_DELIVERY", createdAt: DEMO_NOW, updatedAt: DEMO_NOW, version: 2 },
      { id: "request-demo-2", shelterId: "demo-shelter", itemType: "BLANKETS", requestedQuantity: 8, reservedQuantity: 0, fulfilledQuantity: 0, urgency: "CRITICAL", beneficiaryCount: 32, location: { serviceArea: "Shanti Community Shelter, Bengaluru" }, status: "OPEN", createdAt: DEMO_NOW, updatedAt: DEMO_NOW, version: 1 },
    ],
    reservations: [
      { id: "reservation-demo-1", inventoryId: "inventory-demo-1", requestId: "request-demo-1", volunteerId: "demo-volunteer", quantity: 6, status: "IN_TRANSIT", deliveryId: "delivery-demo-1", operationHash: "demo-preview", createdAt: DEMO_NOW, updatedAt: DEMO_NOW, version: 3 },
    ],
    deliveries: [
      { id: "delivery-demo-1", reservationId: "reservation-demo-1", volunteerId: "demo-volunteer", deliveryStatus: "IN_TRANSIT", createdAt: DEMO_NOW, updatedAt: DEMO_NOW, version: 2 },
    ],
  };
}

export const DEMO_ADMIN_STATS = {
  donors: 128,
  shelters: 36,
  volunteers: 74,
  pendingRequests: 12,
  activeDeliveries: 9,
};

export const DEMO_ACTIVITIES = [
  { title: "Blankets matched to Shanti Community Shelter", detail: "Demo allocation · 6 items", time: "Today, 11:20 AM" },
  { title: "Winter jackets added to community inventory", detail: "Demo donation · 12 items", time: "Today, 10:45 AM" },
  { title: "Delivery picked up by a volunteer", detail: "Demo delivery · Bengaluru", time: "Today, 9:10 AM" },
];
