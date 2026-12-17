import type { Donation, Inventory, Reservation, ShelterRequest, User, UserRole } from "@/types";

export interface CreateDonationInput {
  itemType: Donation["itemType"];
  quantity: number;
  condition: Donation["condition"];
  pickupLocation: string;
}

export interface CreateRequestInput {
  itemType: ShelterRequest["itemType"];
  requestedQuantity: number;
  urgency: ShelterRequest["urgency"];
  beneficiaryCount: number;
  location: string;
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
    listMine(): Promise<Donation[]>;
    create(input: CreateDonationInput): Promise<Donation>;
  };
  inventory: {
    listAvailable(itemType?: Inventory["itemType"]): Promise<Inventory[]>;
  };
  requests: {
    listMine(): Promise<ShelterRequest[]>;
    create(input: CreateRequestInput): Promise<ShelterRequest>;
  };
  reservations: {
    listAvailableAssignments(): Promise<Reservation[]>;
    claim(requestId: string): Promise<Reservation>;
  };
  delivery: {
    updateStatus(deliveryId: string, status: "PICKED_UP" | "IN_TRANSIT" | "DELIVERED"): Promise<void>;
    createProofUpload(input: CreateDeliveryProofUploadInput): Promise<{ uploadUrl: string; proofImageKey: string }>;
    confirmReceipt(deliveryId: string): Promise<void>;
  };
}
