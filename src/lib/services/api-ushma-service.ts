import { createApiClient, type AccessTokenSource } from "@/lib/api/client";
import type { CreateDeliveryProofUploadInput, CreateDonationInput, CreateRequestInput, UshmaService } from "@/lib/services/contracts";
import type { Delivery, Donation, Inventory, InventoryMatch, Reservation, ShelterRequest, User, UserRole } from "@/types";

function idempotencyHeaders(key: string): HeadersInit {
  if (!key.trim() || key.length > 200) throw new Error("A valid Idempotency-Key is required for this operation.");
  return { "Idempotency-Key": key };
}

/** Typed REST adapter for the future API Gateway/Lambda service; never used by the demo provider. */
export function createUshmaApiService(tokenSource: AccessTokenSource): UshmaService {
  const api = createApiClient(tokenSource);
  const json = (value: unknown) => JSON.stringify(value);

  return {
    users: {
      getCurrent: () => api.request<User>("/users/me"),
      listByRole: (role: UserRole) => api.request<User[]>(`/admin/users?role=${encodeURIComponent(role)}`),
    },
    donations: {
      listMine: () => api.request<{ items: Donation[]; nextToken: string | null }>("/donations"),
      create: (input: CreateDonationInput, key: string) => api.request<{ donation: Donation; inventory: Inventory }>("/donations", { method: "POST", headers: idempotencyHeaders(key), body: json(input) }),
    },
    inventory: {
      listAvailable: (itemType?: Inventory["itemType"]) => api.request<{ items: InventoryMatch[]; nextToken: string | null }>(`/inventory${itemType ? `?itemType=${encodeURIComponent(itemType)}` : ""}`),
    },
    requests: {
      listMine: () => api.request<{ items: ShelterRequest[]; nextToken: string | null }>("/shelter-requests"),
      create: (input: CreateRequestInput, key: string) => api.request<ShelterRequest>("/shelter-requests", { method: "POST", headers: idempotencyHeaders(key), body: json(input) }),
    },
    reservations: {
      listAvailableAssignments: () => api.request<{ items: Reservation[]; nextToken: string | null }>("/assignments"),
      claim: (input, key) => api.request<Reservation>("/reservations", { method: "POST", headers: idempotencyHeaders(key), body: json(input) }),
      cancel: (reservationId, key) => api.request<Reservation>(`/reservations/${encodeURIComponent(reservationId)}/cancel`, { method: "POST", headers: idempotencyHeaders(key), body: json({}) }),
    },
    delivery: {
      create: (input, key) => api.request<Delivery>("/deliveries", { method: "POST", headers: idempotencyHeaders(key), body: json(input) }),
      updateStatus: (input) => api.request<Delivery>(`/deliveries/${encodeURIComponent(input.deliveryId)}`, { method: "PATCH", headers: { "If-Match": String(input.expectedVersion) }, body: json({ status: input.status }) }),
      createProofUpload: (input: CreateDeliveryProofUploadInput) => api.request<{ uploadUrl: string; proofImageKey: string }>(`/deliveries/${encodeURIComponent(input.deliveryId)}/proof-upload`, { method: "POST", body: json({ fileName: input.fileName, contentType: input.contentType, sizeBytes: input.sizeBytes }) }),
      confirmReceipt: (input, key) => api.request<Delivery>(`/deliveries/${encodeURIComponent(input.deliveryId)}/confirm`, { method: "POST", headers: { ...idempotencyHeaders(key), "If-Match": String(input.expectedVersion) }, body: json({}) }),
    },
  };
}
