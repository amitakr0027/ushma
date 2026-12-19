import { createApiClient } from "@/lib/api/client";
import type {
  AuthorizedProofRead,
  CreateDeliveryProofUploadInput,
  CreateDonationInput,
  CreateRequestInput,
  DeliveryProofUpload,
  UshmaService,
} from "@/lib/services/contracts";
import type { Delivery, Donation, Inventory, InventoryMatch, Reservation, ShelterRequest, User } from "@/types";

function idempotencyHeaders(key: string): HeadersInit {
  if (!key.trim() || key.length > 200) throw new Error("A valid Idempotency-Key is required for this operation.");
  return { "Idempotency-Key": key };
}

/** Typed same-origin BFF adapter; it is independent from the preserved demo provider. */
export function createUshmaApiService(): UshmaService {
  const api = createApiClient();
  const json = (value: unknown) => JSON.stringify(value);

  return {
    users: { getCurrent: () => api.request<User>("/users/me") },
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
      listAvailableAssignments: () => api.request<{ items: import("@/lib/services/contracts").AssignmentSummary[]; nextToken: string | null }>("/assignments"),
      claim: (input, key) => api.request<Reservation>("/reservations", { method: "POST", headers: idempotencyHeaders(key), body: json(input) }),
      cancel: (reservationId, key) => api.request<Reservation>(`/reservations/${encodeURIComponent(reservationId)}/cancel`, { method: "POST", headers: idempotencyHeaders(key), body: json({}) }),
    },
    delivery: {
      listMine: () => api.request<{ items: Delivery[]; nextToken: string | null }>("/deliveries"),
      create: (input, key) => api.request<Delivery>("/deliveries", { method: "POST", headers: idempotencyHeaders(key), body: json(input) }),
      updateStatus: (input, key) => api.request<Delivery>(`/deliveries/${encodeURIComponent(input.deliveryId)}`, { method: "PATCH", headers: { ...idempotencyHeaders(key), "If-Match": String(input.expectedVersion) }, body: json({ status: input.status }) }),
      createProofUpload: (input: CreateDeliveryProofUploadInput, key: string) => api.request<DeliveryProofUpload>(`/deliveries/${encodeURIComponent(input.deliveryId)}/proof-upload`, { method: "POST", headers: idempotencyHeaders(key), body: json({ fileName: input.fileName, contentType: input.contentType, sizeBytes: input.sizeBytes }) }),
      finalizeProof: (input, key) => api.request<Delivery>(`/deliveries/${encodeURIComponent(input.deliveryId)}/proof-upload/finalize`, { method: "POST", headers: idempotencyHeaders(key), body: json({ uploadId: input.uploadId }) }),
      getAuthorizedProof: (deliveryId) => api.request<AuthorizedProofRead>(`/deliveries/${encodeURIComponent(deliveryId)}/proof`),
      confirmReceipt: (input, key) => api.request<Delivery>(`/deliveries/${encodeURIComponent(input.deliveryId)}/confirm`, { method: "POST", headers: { ...idempotencyHeaders(key), "If-Match": String(input.expectedVersion) }, body: json({}) }),
    },
  };
}
