import type { Delivery, Donation, Inventory, InventoryMatch, Reservation, ServiceLocation, ShelterRequest, User, UserRole } from "@/types";

export interface CreateDonationInput {
  itemType: Donation["itemType"];
  quantity: number;
  condition: Donation["condition"];
  pickupLocation: ServiceLocation;
}

export interface CreateRequestInput {
  itemType: ShelterRequest["itemType"];
  requestedQuantity: number;
  urgency: ShelterRequest["urgency"];
  beneficiaryCount: number;
  location: ServiceLocation;
}

export interface CreateReservationInput {
  requestId: string;
  inventoryId: string;
  quantity: number;
}

export interface CreateDeliveryInput {
  reservationId: string;
}

export type DeliveryProgressStatus = Extract<Delivery["deliveryStatus"], "PICKED_UP" | "IN_TRANSIT" | "DELIVERED">;

export interface UpdateDeliveryStatusInput {
  deliveryId: string;
  status: DeliveryProgressStatus;
  expectedVersion: number;
}

export interface ConfirmReceiptInput {
  deliveryId: string;
  expectedVersion: number;
}

export interface Page<T> {
  items: T[];
  nextToken: string | null;
}

export interface CreateDeliveryProofUploadInput {
  deliveryId: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
}

export interface UshmaService {
  users: {
    getCurrent(): Promise<User>;
    listByRole(role: UserRole): Promise<User[]>;
  };
  donations: {
    listMine(): Promise<Page<Donation>>;
    create(input: CreateDonationInput, idempotencyKey: string): Promise<{ donation: Donation; inventory: Inventory }>;
  };
  inventory: {
    listAvailable(itemType?: Inventory["itemType"]): Promise<Page<InventoryMatch>>;
  };
  requests: {
    listMine(): Promise<Page<ShelterRequest>>;
    create(input: CreateRequestInput, idempotencyKey: string): Promise<ShelterRequest>;
  };
  reservations: {
    listAvailableAssignments(): Promise<Page<Reservation>>;
    claim(input: CreateReservationInput, idempotencyKey: string): Promise<Reservation>;
    cancel(reservationId: string, idempotencyKey: string): Promise<Reservation>;
  };
  delivery: {
    create(input: CreateDeliveryInput, idempotencyKey: string): Promise<Delivery>;
    updateStatus(input: UpdateDeliveryStatusInput): Promise<Delivery>;
    createProofUpload(input: CreateDeliveryProofUploadInput): Promise<{ uploadUrl: string; proofImageKey: string }>;
    confirmReceipt(input: ConfirmReceiptInput, idempotencyKey: string): Promise<Delivery>;
  };
}
