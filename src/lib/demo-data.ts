import type { DemoWorkspace } from "@/types";

export const DEMO_NOW = "2026-12-17T08:00:00.000Z";

export function createInitialDemoWorkspace(): DemoWorkspace {
  return {
    donations: [
      { id: "donation-demo-1", donorId: "demo-donor", itemType: "BLANKETS", quantity: 24, allocatedQuantity: 6, condition: "GOOD", pickupLocation: "Indiranagar, Bengaluru", status: "PARTIALLY_ALLOCATED", createdAt: DEMO_NOW },
    ],
    inventory: [
      { id: "inventory-demo-1", donationId: "donation-demo-1", donorId: "demo-donor", itemType: "BLANKETS", totalQuantity: 24, availableQuantity: 18, condition: "GOOD", pickupLocation: "Indiranagar, Bengaluru", status: "PARTIALLY_RESERVED", createdAt: DEMO_NOW },
    ],
    requests: [
      { id: "request-demo-1", shelterId: "demo-shelter", itemType: "BLANKETS", requestedQuantity: 6, urgency: "HIGH", beneficiaryCount: 20, location: "Shanti Community Shelter, Bengaluru", status: "IN_DELIVERY", matchedInventoryId: "inventory-demo-1", fulfilledQuantity: 0, createdAt: DEMO_NOW },
      { id: "request-demo-2", shelterId: "demo-shelter", itemType: "BLANKETS", requestedQuantity: 8, urgency: "CRITICAL", beneficiaryCount: 32, location: "Shanti Community Shelter, Bengaluru", status: "MATCHED", matchedInventoryId: "inventory-demo-1", fulfilledQuantity: 0, createdAt: DEMO_NOW },
    ],
    reservations: [
      { id: "reservation-demo-1", inventoryId: "inventory-demo-1", requestId: "request-demo-1", volunteerId: "demo-volunteer", quantity: 6, status: "IN_TRANSIT", createdAt: DEMO_NOW },
    ],
    deliveries: [
      { id: "delivery-demo-1", reservationId: "reservation-demo-1", pickupStatus: "PICKED_UP", deliveryStatus: "IN_TRANSIT" },
    ],
    proofFileNames: {},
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
