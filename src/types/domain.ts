export const ITEM_CATEGORIES = ["BLANKETS", "JACKETS", "SWEATERS", "OTHER"] as const;
export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

export const USER_ROLES = ["DONOR", "SHELTER", "VOLUNTEER", "ADMIN"] as const;
export type UserRole = (typeof USER_ROLES)[number];
export const SELF_ASSIGNABLE_ROLES = ["DONOR", "SHELTER", "VOLUNTEER"] as const;
export type SelfAssignableRole = (typeof SELF_ASSIGNABLE_ROLES)[number];
export type AccountStatus = "PENDING" | "ACTIVE" | "SUSPENDED";
export type OrganizationApprovalStatus = "PENDING" | "APPROVED" | "REJECTED";
export type DonationCondition = "NEW" | "GENTLY_USED" | "GOOD";
export type DonationStatus = "AVAILABLE" | "PARTIALLY_ALLOCATED" | "ALLOCATED" | "DELIVERED";
export type RequestUrgency = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type RequestStatus = "OPEN" | "PARTIALLY_RESERVED" | "PARTIALLY_FULFILLED" | "IN_DELIVERY" | "FULFILLED" | "CANCELLED";
export type ReservationStatus = "CLAIMED" | "PICKED_UP" | "IN_TRANSIT" | "DELIVERED" | "CONFIRMED" | "CANCELLED";
export type DeliveryStatus = "PENDING" | "PICKED_UP" | "IN_TRANSIT" | "DELIVERED" | "CONFIRMED";

export interface ServiceLocation {
  /** Normalized neighborhood/service area used for matching, not a precise private address. */
  serviceArea: string;
  /** Private handoff instructions. Do not expose in public matching results. */
  instructions?: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  accountStatus: AccountStatus;
  organizationApprovalStatus?: OrganizationApprovalStatus;
  organizationName?: string;
  location?: ServiceLocation;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface Donation {
  id: string;
  donorId: string;
  itemType: ItemCategory;
  quantity: number;
  allocatedQuantity: number;
  condition: DonationCondition;
  pickupLocation: ServiceLocation;
  status: DonationStatus;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface Inventory {
  id: string;
  donationId: string;
  donorId: string;
  itemType: ItemCategory;
  totalQuantity: number;
  availableQuantity: number;
  condition: DonationCondition;
  pickupLocation: ServiceLocation;
  status: "AVAILABLE" | "PARTIALLY_RESERVED" | "RESERVED";
  createdAt: string;
  updatedAt: string;
  version: number;
}

/** Read projection for matching; omits private donor pickup instructions. */
export type InventoryMatch = Omit<Inventory, "pickupLocation"> & {
  pickupLocation: Pick<ServiceLocation, "serviceArea">;
};

export interface ShelterRequest {
  id: string;
  shelterId: string;
  itemType: ItemCategory;
  requestedQuantity: number;
  reservedQuantity: number;
  fulfilledQuantity: number;
  urgency: RequestUrgency;
  beneficiaryCount: number;
  location: ServiceLocation;
  status: RequestStatus;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface Reservation {
  id: string;
  inventoryId: string;
  requestId: string;
  volunteerId: string;
  quantity: number;
  status: ReservationStatus;
  deliveryId?: string;
  operationHash: string;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface Delivery {
  /** In the AWS API and persistence model, this is the linked reservation ID. */
  id: string;
  reservationId: string;
  volunteerId: string;
  deliveryStatus: DeliveryStatus;
  /** Private server-assigned S3 object key; never accepted from a browser request. */
  proofObjectKey?: string;
  completedAt?: string;
  receivedAt?: string;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface WorkspaceSnapshot {
  donations: Donation[];
  inventory: Inventory[];
  requests: ShelterRequest[];
  reservations: Reservation[];
  deliveries: Delivery[];
}
