export const ITEM_CATEGORIES = ["BLANKETS", "JACKETS", "SWEATERS", "OTHER"] as const;
export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

export type UserRole = "DONOR" | "SHELTER" | "VOLUNTEER" | "ADMIN";
export type DonationCondition = "NEW" | "GENTLY_USED" | "GOOD";
export type DonationStatus = "AVAILABLE" | "PARTIALLY_ALLOCATED" | "ALLOCATED" | "DELIVERED";
export type RequestUrgency = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type RequestStatus = "OPEN" | "MATCHED" | "ALLOCATED" | "IN_DELIVERY" | "FULFILLED" | "CANCELLED";
export type ReservationStatus = "CLAIMED" | "PICKED_UP" | "IN_TRANSIT" | "DELIVERED" | "CANCELLED";
export type PickupStatus = "PENDING" | "PICKED_UP";
export type DeliveryStatus = "NOT_DELIVERED" | "IN_TRANSIT" | "DELIVERED" | "CONFIRMED";

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  organizationName?: string;
  location?: string;
  createdAt: string;
}

export interface Donation {
  id: string;
  donorId: string;
  itemType: ItemCategory;
  quantity: number;
  allocatedQuantity: number;
  condition: DonationCondition;
  pickupLocation: string;
  status: DonationStatus;
  createdAt: string;
}

export interface Inventory {
  id: string;
  donationId: string;
  donorId: string;
  itemType: ItemCategory;
  totalQuantity: number;
  availableQuantity: number;
  condition: DonationCondition;
  pickupLocation: string;
  status: "AVAILABLE" | "PARTIALLY_RESERVED" | "RESERVED";
  createdAt: string;
}

export interface ShelterRequest {
  id: string;
  shelterId: string;
  itemType: ItemCategory;
  requestedQuantity: number;
  urgency: RequestUrgency;
  beneficiaryCount: number;
  location: string;
  status: RequestStatus;
  matchedInventoryId?: string;
  fulfilledQuantity: number;
  createdAt: string;
}

export interface Reservation {
  id: string;
  inventoryId: string;
  requestId: string;
  volunteerId: string | null;
  quantity: number;
  status: ReservationStatus;
  createdAt: string;
}

export interface Delivery {
  id: string;
  reservationId: string;
  pickupStatus: PickupStatus;
  deliveryStatus: DeliveryStatus;
  proofImageKey?: string;
  completedAt?: string;
  receivedAt?: string;
}

export interface DemoWorkspace {
  donations: Donation[];
  inventory: Inventory[];
  requests: ShelterRequest[];
  reservations: Reservation[];
  deliveries: Delivery[];
  proofFileNames: Record<string, string>;
}
