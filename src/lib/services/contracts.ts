import type { Delivery, Donation, Inventory, InventoryMatch, Reservation, ServiceLocation, ShelterRequest, User } from "@/types";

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

export interface AssignmentSummary {
  request: Pick<ShelterRequest, "id" | "itemType" | "requestedQuantity" | "reservedQuantity" | "fulfilledQuantity" | "urgency" | "beneficiaryCount" | "status" | "createdAt"> & {
    location: Pick<ServiceLocation, "serviceArea">;
  };
  inventory: InventoryMatch;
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

export interface FinalizeDeliveryProofInput {
  deliveryId: string;
  /** Opaque server-issued upload reference. The browser never chooses an S3 object key. */
  uploadId: string;
}

export interface DeliveryProofUpload {
  uploadUrl: string;
  fields: Record<string, string>;
  uploadId: string;
  expiresAt: string;
}

export interface AuthorizedProofRead {
  url: string;
  expiresAt: string;
}

export interface UshmaService {
  users: {
    getCurrent(): Promise<User>;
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
    listAvailableAssignments(): Promise<Page<AssignmentSummary>>;
    claim(input: CreateReservationInput, idempotencyKey: string): Promise<Reservation>;
    cancel(reservationId: string, idempotencyKey: string): Promise<Reservation>;
  };
  delivery: {
    listMine(): Promise<Page<Delivery>>;
    create(input: CreateDeliveryInput, idempotencyKey: string): Promise<Delivery>;
    updateStatus(input: UpdateDeliveryStatusInput, idempotencyKey: string): Promise<Delivery>;
    createProofUpload(input: CreateDeliveryProofUploadInput, idempotencyKey: string): Promise<DeliveryProofUpload>;
    finalizeProof(input: FinalizeDeliveryProofInput, idempotencyKey: string): Promise<Delivery>;
    getAuthorizedProof(deliveryId: string): Promise<AuthorizedProofRead>;
    confirmReceipt(input: ConfirmReceiptInput, idempotencyKey: string): Promise<Delivery>;
  };
}
