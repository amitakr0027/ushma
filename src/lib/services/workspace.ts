import type { CreateDonationInput, CreateRequestInput } from "@/lib/services/contracts";
import type { DeliveryStatus, WorkspaceSnapshot } from "@/types";

export type WorkspaceActionResult = { ok: true; message: string } | { ok: false; message: string };

/** View-model boundary used by role screens; a production provider can adapt UshmaService to this contract. */
export interface WorkspaceStore {
  workspace: WorkspaceSnapshot;
  addDonation(input: CreateDonationInput): void;
  addRequest(input: CreateRequestInput): WorkspaceActionResult;
  claimAssignment(requestId: string): WorkspaceActionResult;
  updateDelivery(deliveryId: string, status: Exclude<DeliveryStatus, "PENDING" | "CONFIRMED">): WorkspaceActionResult;
  confirmReceipt(deliveryId: string): WorkspaceActionResult;
  cancelReservation(reservationId: string): WorkspaceActionResult;
}
