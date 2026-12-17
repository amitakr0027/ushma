import type { Delivery, Donation, Inventory, InventoryMatch, Reservation, ShelterRequest, User, UserRole } from "@/types";
import type { ConfirmReceiptInput, CreateDeliveryInput, CreateDonationInput, CreateRequestInput, CreateReservationInput, DeliveryProgressStatus, UpdateDeliveryStatusInput } from "@/lib/services/contracts";

/** Trusted request context created by an authentication adapter; never construct it from body fields. */
export interface AuthenticationContext {
  readonly userId: string;
  readonly role: UserRole;
  readonly accountStatus: "ACTIVE" | "PENDING" | "SUSPENDED";
  readonly requestId: string;
}

export interface UserRepository {
  findById(userId: string): Promise<User | null>;
  listByRole(role: UserRole): Promise<User[]>;
}

export interface DonationRepository {
  listOwnedBy(donorId: string): Promise<Donation[]>;
  /** Create donation, its initial inventory lot and idempotency result atomically. */
  createWithInventory(input: CreateDonationInput, actor: AuthenticationContext, idempotencyKey: string): Promise<{ donation: Donation; inventory: Inventory }>;
}

export interface InventoryRepository {
  /** Match results must omit private pickup instructions. */
  listAvailable(itemType?: Inventory["itemType"]): Promise<InventoryMatch[]>;
  findById(inventoryId: string): Promise<Inventory | null>;
}

export interface ShelterRequestRepository {
  listOwnedBy(shelterId: string): Promise<ShelterRequest[]>;
  create(input: CreateRequestInput, actor: AuthenticationContext, idempotencyKey: string): Promise<ShelterRequest>;
  findById(requestId: string): Promise<ShelterRequest | null>;
}

export interface ReservationRepository {
  listAvailableAssignments(): Promise<Reservation[]>;
  /** Atomically condition inventory, request, pair guard, reservation and idempotency records. */
  reserve(input: CreateReservationInput, actor: AuthenticationContext, idempotencyKey: string): Promise<Reservation>;
  /** Atomically release inventory/request quantity and remove any still-PENDING canonical delivery. */
  cancel(reservationId: string, actor: AuthenticationContext, idempotencyKey: string): Promise<Reservation>;
}

export interface DeliveryRepository {
  /** One canonical delivery per reservation; conditionally write delivery, reservation link and idempotency record. */
  create(input: CreateDeliveryInput, actor: AuthenticationContext, idempotencyKey: string): Promise<Delivery>;
  /** Apply only the next legal state when the assigned volunteer and expected version match. */
  updateStatus(input: UpdateDeliveryStatusInput & { status: DeliveryProgressStatus }, actor: AuthenticationContext): Promise<Delivery>;
  /** Atomically transition delivery/reservation/request quantities and commit the idempotency result. */
  confirmReceipt(input: ConfirmReceiptInput, actor: AuthenticationContext, idempotencyKey: string): Promise<Delivery>;
}

/** Persistence adapters must enforce ownership and atomic workflow conditions server-side. */
export interface UshmaRepositories {
  users: UserRepository;
  donations: DonationRepository;
  inventory: InventoryRepository;
  requests: ShelterRequestRepository;
  reservations: ReservationRepository;
  deliveries: DeliveryRepository;
}
