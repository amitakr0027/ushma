"use client";

import { createContext, useCallback, useMemo, useState, type ReactNode } from "react";
import { createInitialDemoWorkspace } from "@/lib/demo-data";
import type { CreateDonationInput, CreateRequestInput } from "@/services/contracts";
import type { DeliveryStatus, DemoWorkspace, Donation, Inventory, Reservation, ShelterRequest } from "@/types";

export type DemoActionResult = { ok: true; message: string } | { ok: false; message: string };

interface DemoWorkspaceContextValue {
  workspace: DemoWorkspace;
  addDonation(input: CreateDonationInput): void;
  addRequest(input: CreateRequestInput): DemoActionResult;
  claimAssignment(requestId: string): DemoActionResult;
  updateDelivery(deliveryId: string, status: Exclude<DeliveryStatus, "CONFIRMED">): DemoActionResult;
  attachProof(deliveryId: string, fileName: string): DemoActionResult;
  confirmReceipt(deliveryId: string): DemoActionResult;
}

export const DemoWorkspaceContext = createContext<DemoWorkspaceContextValue | null>(null);

function makeId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function DemoWorkspaceProvider({ children }: { children: ReactNode }) {
  const [workspace, setWorkspace] = useState(createInitialDemoWorkspace);

  const addDonation = useCallback((input: CreateDonationInput) => {
    const id = makeId("demo-donation");
    const donation: Donation = {
      id, donorId: "demo-donor", itemType: input.itemType, quantity: input.quantity,
      allocatedQuantity: 0, condition: input.condition, pickupLocation: input.pickupLocation,
      status: "AVAILABLE", createdAt: new Date().toISOString(),
    };
    const inventory: Inventory = {
      id: makeId("demo-inventory"), donationId: id, donorId: "demo-donor", itemType: input.itemType,
      totalQuantity: input.quantity, availableQuantity: input.quantity, condition: input.condition,
      pickupLocation: input.pickupLocation, status: "AVAILABLE", createdAt: donation.createdAt,
    };
    setWorkspace((current) => ({ ...current, donations: [donation, ...current.donations], inventory: [inventory, ...current.inventory] }));
  }, []);

  const addRequest = useCallback((input: CreateRequestInput): DemoActionResult => {
    const match = workspace.inventory.find((item) => item.itemType === input.itemType && item.availableQuantity > 0);
    const created: ShelterRequest = {
      id: makeId("demo-request"), shelterId: "demo-shelter", itemType: input.itemType,
      requestedQuantity: input.requestedQuantity, urgency: input.urgency,
      beneficiaryCount: input.beneficiaryCount, location: input.location,
      status: match ? "MATCHED" : "OPEN", matchedInventoryId: match?.id,
      fulfilledQuantity: 0, createdAt: new Date().toISOString(),
    };
    setWorkspace((current) => ({ ...current, requests: [created, ...current.requests] }));
    return { ok: true, message: created.status === "MATCHED" ? "Request added to the demo queue and matched by item type." : "Request added to the demo queue. Matching inventory is not available yet." };
  }, [workspace.inventory]);

  const claimAssignment = useCallback((requestId: string): DemoActionResult => {
    const request = workspace.requests.find((item) => item.id === requestId && item.status === "MATCHED");
    const inventory = request?.matchedInventoryId ? workspace.inventory.find((item) => item.id === request.matchedInventoryId) : undefined;
    if (!request || !inventory || inventory.availableQuantity < 1) {
      return { ok: false, message: "This demo assignment is no longer available." };
    }

    const quantity = Math.min(request.requestedQuantity, inventory.availableQuantity);
    const reservation: Reservation = {
      id: makeId("demo-reservation"), inventoryId: inventory.id, requestId: request.id,
      volunteerId: "demo-volunteer", quantity, status: "CLAIMED", createdAt: new Date().toISOString(),
    };
    const deliveryId = makeId("demo-delivery");
    setWorkspace((current) => {
      const currentInventory = current.inventory.find((item) => item.id === inventory.id);
      const currentRequest = current.requests.find((item) => item.id === request.id && item.status === "MATCHED");
      if (!currentInventory || currentInventory.availableQuantity < quantity || !currentRequest) return current;
      const nextInventory = { ...currentInventory, availableQuantity: currentInventory.availableQuantity - quantity };
      nextInventory.status = nextInventory.availableQuantity === 0 ? "RESERVED" : "PARTIALLY_RESERVED";
      return {
        ...current,
        inventory: current.inventory.map((item) => item.id === currentInventory.id ? nextInventory : item),
        donations: current.donations.map((item) => item.id === currentInventory.donationId
          ? { ...item, allocatedQuantity: item.allocatedQuantity + quantity, status: item.allocatedQuantity + quantity >= item.quantity ? "ALLOCATED" : "PARTIALLY_ALLOCATED" }
          : item),
        requests: current.requests.map((item) => item.id === currentRequest.id ? { ...item, status: "ALLOCATED", fulfilledQuantity: quantity } : item),
        reservations: [reservation, ...current.reservations],
        deliveries: [{ id: deliveryId, reservationId: reservation.id, pickupStatus: "PENDING", deliveryStatus: "NOT_DELIVERED" }, ...current.deliveries],
      };
    });
    return { ok: true, message: "Assignment reserved in this demo session. Inventory was adjusted in the preview only." };
  }, [workspace.inventory, workspace.requests]);

  const updateDelivery = useCallback((deliveryId: string, status: Exclude<DeliveryStatus, "CONFIRMED">): DemoActionResult => {
    const delivery = workspace.deliveries.find((item) => item.id === deliveryId);
    if (!delivery) return { ok: false, message: "Demo delivery was not found." };
    const reservation = workspace.reservations.find((item) => item.id === delivery.reservationId);
    setWorkspace((current) => {
      return {
        ...current,
        deliveries: current.deliveries.map((item) => item.id === deliveryId
          ? { ...item, pickupStatus: status === "NOT_DELIVERED" ? "PENDING" : "PICKED_UP", deliveryStatus: status, ...(status === "DELIVERED" ? { completedAt: new Date().toISOString() } : {}) }
          : item),
        reservations: reservation && status !== "NOT_DELIVERED"
          ? current.reservations.map((item) => item.id === reservation.id ? { ...item, status: status === "PICKED_UP" ? "PICKED_UP" : status === "IN_TRANSIT" ? "IN_TRANSIT" : "DELIVERED" } : item)
          : current.reservations,
        requests: reservation && status === "DELIVERED"
          ? current.requests.map((item) => item.id === reservation.requestId ? { ...item, status: "FULFILLED" } : item)
          : current.requests,
      };
    });
    return { ok: true, message: "Delivery status updated in the demo session." };
  }, [workspace.deliveries, workspace.reservations]);

  const attachProof = useCallback((deliveryId: string, fileName: string): DemoActionResult => {
    if (!fileName) return { ok: false, message: "Choose an image to preview." };
    setWorkspace((current) => ({ ...current, proofFileNames: { ...current.proofFileNames, [deliveryId]: fileName } }));
    return { ok: true, message: "Image selected for this demo only. It was not uploaded." };
  }, []);

  const confirmReceipt = useCallback((deliveryId: string): DemoActionResult => {
    const delivery = workspace.deliveries.find((item) => item.id === deliveryId && item.deliveryStatus === "DELIVERED");
    if (!delivery) return { ok: false, message: "Mark this demo delivery complete before confirming receipt." };
    const reservation = workspace.reservations.find((item) => item.id === delivery.reservationId);
    setWorkspace((current) => {
      return {
        ...current,
        deliveries: current.deliveries.map((item) => item.id === deliveryId ? { ...item, deliveryStatus: "CONFIRMED", receivedAt: new Date().toISOString() } : item),
        requests: reservation ? current.requests.map((item) => item.id === reservation.requestId ? { ...item, status: "FULFILLED" } : item) : current.requests,
      };
    });
    return { ok: true, message: "Receipt confirmed in the demo session." };
  }, [workspace.deliveries, workspace.reservations]);

  const value = useMemo(() => ({ workspace, addDonation, addRequest, claimAssignment, updateDelivery, attachProof, confirmReceipt }), [workspace, addDonation, addRequest, claimAssignment, updateDelivery, attachProof, confirmReceipt]);
  return <DemoWorkspaceContext.Provider value={value}>{children}</DemoWorkspaceContext.Provider>;
}
