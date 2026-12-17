"use client";

import { useCallback, useMemo, useState, type ReactNode } from "react";
import { createInitialDemoWorkspace } from "@/lib/demo-data";
import type { CreateDonationInput, CreateRequestInput } from "@/lib/services/contracts";
import { WorkspaceContext } from "@/components/workspace/WorkspaceContext";
import type { WorkspaceActionResult } from "@/lib/services/workspace";
import { UshmaError } from "@/lib/errors";
import { cancelReservation, confirmReceipt as applyReceiptConfirmation, createDelivery, createDonationRecords, createShelterRequest, reserveInventory, transitionDelivery } from "@/lib/domain/workflows";
import type { AuthenticationContext } from "@/lib/services/repositories";
import type { DeliveryStatus } from "@/types";

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

const ACTORS = {
  donor: { userId: "demo-donor", role: "DONOR", accountStatus: "ACTIVE", requestId: "demo-request" },
  shelter: { userId: "demo-shelter", role: "SHELTER", accountStatus: "ACTIVE", requestId: "demo-request" },
  volunteer: { userId: "demo-volunteer", role: "VOLUNTEER", accountStatus: "ACTIVE", requestId: "demo-request" },
} satisfies Record<string, AuthenticationContext>;

export function DemoWorkspaceProvider({ children }: { children: ReactNode }) {
  const [workspace, setWorkspace] = useState(createInitialDemoWorkspace);

  const addDonation = useCallback((input: CreateDonationInput) => {
    const records = createDonationRecords(input, ACTORS.donor, { donationId: makeId("demo-donation"), inventoryId: makeId("demo-inventory") }, new Date().toISOString());
    setWorkspace((current) => ({ ...current, donations: [records.donation, ...current.donations], inventory: [records.inventory, ...current.inventory] }));
  }, []);

  const addRequest = useCallback((input: CreateRequestInput): WorkspaceActionResult => {
    const request = createShelterRequest(input, ACTORS.shelter, makeId("demo-request"), new Date().toISOString());
    const hasMatch = workspace.inventory.some((item) => item.itemType === request.itemType && item.availableQuantity > 0);
    setWorkspace((current) => ({ ...current, requests: [request, ...current.requests] }));
    return { ok: true, message: hasMatch ? "Request added to the demo queue. Matching stock is available to claim." : "Request added to the demo queue. Matching inventory is not available yet." };
  }, [workspace.inventory]);

  const claimAssignment = useCallback((requestId: string): WorkspaceActionResult => {
    const request = workspace.requests.find((item) => item.id === requestId);
    const inventory = workspace.inventory.find((item) => item.itemType === request?.itemType && item.availableQuantity > 0);
    if (!request || !inventory) return { ok: false, message: "This demo assignment is no longer available." };
    try {
      const remaining = request.requestedQuantity - request.reservedQuantity - request.fulfilledQuantity;
      const quantity = Math.min(remaining, inventory.availableQuantity);
      const reserved = reserveInventory({ inventory, request, reservations: workspace.reservations, actor: ACTORS.volunteer, quantity, reservationId: makeId("demo-reservation"), operationHash: "demo-preview", now: new Date().toISOString() });
      const delivery = createDelivery(reserved.reservation, ACTORS.volunteer, makeId("demo-delivery"), new Date().toISOString());
      const reservationWithDelivery = { ...reserved.reservation, deliveryId: delivery.id, updatedAt: delivery.createdAt, version: reserved.reservation.version + 1 };
      setWorkspace((current) => {
        const currentInventory = current.inventory.find((item) => item.id === inventory.id);
        const currentRequest = current.requests.find((item) => item.id === request.id);
        if (!currentInventory || !currentRequest || currentInventory.version !== inventory.version || currentRequest.version !== request.version) return current;
        return {
          ...current,
          inventory: current.inventory.map((item) => item.id === inventory.id ? reserved.inventory : item),
          donations: current.donations.map((item) => item.id === inventory.donationId
            ? { ...item, allocatedQuantity: item.allocatedQuantity + quantity, status: item.allocatedQuantity + quantity >= item.quantity ? "ALLOCATED" : "PARTIALLY_ALLOCATED", updatedAt: reserved.inventory.updatedAt, version: item.version + 1 }
            : item),
          requests: current.requests.map((item) => item.id === request.id ? reserved.request : item),
          reservations: [reservationWithDelivery, ...current.reservations],
          deliveries: [delivery, ...current.deliveries],
        };
      });
      return { ok: true, message: "Assignment reserved in this demo session. Inventory was adjusted in the preview only." };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : "The demo assignment could not be claimed." };
    }
  }, [workspace.inventory, workspace.requests, workspace.reservations]);

  const updateDelivery = useCallback((deliveryId: string, status: Exclude<DeliveryStatus, "PENDING" | "CONFIRMED">): WorkspaceActionResult => {
    const delivery = workspace.deliveries.find((item) => item.id === deliveryId);
    const reservation = delivery && workspace.reservations.find((item) => item.id === delivery.reservationId);
    if (!delivery || !reservation) return { ok: false, message: "Demo delivery was not found." };
    try {
      const updated = transitionDelivery({ delivery, reservation, actor: ACTORS.volunteer, nextStatus: status, now: new Date().toISOString() });
      setWorkspace((current) => ({
        ...current,
        deliveries: current.deliveries.map((item) => item.id === deliveryId ? updated.delivery : item),
        reservations: current.reservations.map((item) => item.id === reservation.id ? updated.reservation : item),
      }));
      return { ok: true, message: "Delivery status updated in the demo session." };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : "The demo delivery could not be updated." };
    }
  }, [workspace.deliveries, workspace.reservations]);

  const confirmReceipt = useCallback((deliveryId: string): WorkspaceActionResult => {
    const delivery = workspace.deliveries.find((item) => item.id === deliveryId);
    const reservation = delivery && workspace.reservations.find((item) => item.id === delivery.reservationId);
    const request = reservation && workspace.requests.find((item) => item.id === reservation.requestId);
    if (!delivery || !reservation || !request) return { ok: false, message: "Demo delivery was not found." };
    try {
      const updated = applyReceiptConfirmation({ delivery, reservation, request, actor: ACTORS.shelter, now: new Date().toISOString() });
      setWorkspace((current) => ({
        ...current,
        deliveries: current.deliveries.map((item) => item.id === deliveryId ? updated.delivery : item),
        reservations: current.reservations.map((item) => item.id === reservation.id ? updated.reservation : item),
        requests: current.requests.map((item) => item.id === request.id ? updated.request : item),
      }));
      return { ok: true, message: "Receipt confirmed in the demo session." };
    } catch (error) {
      const message = error instanceof UshmaError ? error.message : error instanceof Error ? error.message : "Receipt confirmation failed.";
      return { ok: false, message };
    }
  }, [workspace.deliveries, workspace.reservations, workspace.requests]);

  const cancelReservationAction = useCallback((reservationId: string): WorkspaceActionResult => {
    const reservation = workspace.reservations.find((item) => item.id === reservationId);
    const inventory = reservation && workspace.inventory.find((item) => item.id === reservation.inventoryId);
    const request = reservation && workspace.requests.find((item) => item.id === reservation.requestId);
    if (!reservation || !inventory || !request) return { ok: false, message: "Demo reservation was not found." };
    try {
      const delivery = workspace.deliveries.find((item) => item.reservationId === reservation.id);
      const updated = cancelReservation({ inventory, request, reservation, delivery, actor: ACTORS.volunteer, now: new Date().toISOString() });
      setWorkspace((current) => ({
        ...current,
        inventory: current.inventory.map((item) => item.id === inventory.id ? updated.inventory : item),
        donations: current.donations.map((item) => item.id === inventory.donationId
          ? { ...item, allocatedQuantity: Math.max(0, item.allocatedQuantity - reservation.quantity), status: item.allocatedQuantity <= reservation.quantity ? "AVAILABLE" : "PARTIALLY_ALLOCATED", updatedAt: updated.inventory.updatedAt, version: item.version + 1 }
          : item),
        requests: current.requests.map((item) => item.id === request.id ? updated.request : item),
        reservations: current.reservations.map((item) => item.id === reservation.id ? updated.reservation : item),
        deliveries: updated.deliveryToDeleteId ? current.deliveries.filter((item) => item.id !== updated.deliveryToDeleteId) : current.deliveries,
      }));
      return { ok: true, message: "Reservation cancelled in the demo session; sample stock was released." };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : "Reservation cancellation failed." };
    }
  }, [workspace.deliveries, workspace.inventory, workspace.requests, workspace.reservations]);

  const value = useMemo(() => ({ workspace, addDonation, addRequest, claimAssignment, updateDelivery, confirmReceipt, cancelReservation: cancelReservationAction }), [workspace, addDonation, addRequest, claimAssignment, updateDelivery, confirmReceipt, cancelReservationAction]);
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}
