import { createApiClient, type AccessTokenSource } from "@/lib/api/client";
import type { CreateDeliveryProofUploadInput, CreateDonationInput, CreateRequestInput, UshmaService } from "@/lib/services/contracts";
import type { Donation, Inventory, Reservation, ShelterRequest, User, UserRole } from "@/types";

/** Typed REST contract for a future API Gateway/Lambda implementation. Never used by demo screens. */
export function createUshmaApiService(tokenSource: AccessTokenSource): UshmaService {
  const api = createApiClient(tokenSource);
  const json = (value: unknown) => JSON.stringify(value);

  return {
    users: {
      getCurrent: () => api.request<User>("/users/me"),
      listByRole: (role: UserRole) => api.request<User[]>(`/admin/users?role=${encodeURIComponent(role)}`),
    },
    donations: {
      listMine: () => api.request<Donation[]>("/donations"),
      create: (input: CreateDonationInput) => api.request<Donation>("/donations", { method: "POST", body: json(input) }),
    },
    inventory: {
      listAvailable: (itemType?: Inventory["itemType"]) => api.request<Inventory[]>(`/inventory${itemType ? `?itemType=${encodeURIComponent(itemType)}` : ""}`),
    },
    requests: {
      listMine: () => api.request<ShelterRequest[]>("/requests"),
      create: (input: CreateRequestInput) => api.request<ShelterRequest>("/requests", { method: "POST", body: json(input) }),
    },
    reservations: {
      listAvailableAssignments: () => api.request<Reservation[]>("/assignments?status=AVAILABLE"),
      claim: (requestId: string) => api.request<Reservation>(`/requests/${encodeURIComponent(requestId)}/reservations`, { method: "POST", body: json({}) }),
    },
    delivery: {
      updateStatus: (deliveryId: string, status: "PICKED_UP" | "IN_TRANSIT" | "DELIVERED") => api.request<void>(`/deliveries/${encodeURIComponent(deliveryId)}/status`, { method: "PATCH", body: json({ status }) }),
      createProofUpload: (input: CreateDeliveryProofUploadInput) => api.request<{ uploadUrl: string; proofImageKey: string }>("/deliveries/proof-upload", { method: "POST", body: json(input) }),
      confirmReceipt: (deliveryId: string) => api.request<void>(`/deliveries/${encodeURIComponent(deliveryId)}/confirm`, { method: "POST", body: json({}) }),
    },
  };
}
