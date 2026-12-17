import type { CreateDonationInput, CreateRequestInput } from "@/lib/services/contracts";
import type { AuthenticationContext } from "@/lib/services/repositories";
import type { Delivery, DeliveryStatus, Donation, Inventory, Reservation, ShelterRequest } from "@/types";
import { UshmaError } from "../errors.ts";

function requireRole(actor: AuthenticationContext, role: AuthenticationContext["role"]): void {
  if (actor.accountStatus !== "ACTIVE") throw new UshmaError("PERMISSION_DENIED", "This account is not active.", actor.requestId);
  if (actor.role !== role) throw new UshmaError("PERMISSION_DENIED", "This action is not allowed for this account.", actor.requestId);
}

function assertVersionAndQuantities(inventory: Inventory, request: ShelterRequest): void {
  if (inventory.availableQuantity < 0 || inventory.availableQuantity > inventory.totalQuantity) {
    throw new UshmaError("STATE_CONFLICT", "Inventory quantity is inconsistent.");
  }
  if (request.reservedQuantity < 0 || request.fulfilledQuantity < 0 || request.reservedQuantity + request.fulfilledQuantity > request.requestedQuantity) {
    throw new UshmaError("STATE_CONFLICT", "Request quantities are inconsistent.");
  }
}

export function createDonationRecords(input: CreateDonationInput, actor: AuthenticationContext, ids: { donationId: string; inventoryId: string }, now: string): { donation: Donation; inventory: Inventory } {
  requireRole(actor, "DONOR");
  const donation: Donation = {
    id: ids.donationId, donorId: actor.userId, itemType: input.itemType, quantity: input.quantity,
    allocatedQuantity: 0, condition: input.condition, pickupLocation: input.pickupLocation,
    status: "AVAILABLE", createdAt: now, updatedAt: now, version: 1,
  };
  const inventory: Inventory = {
    id: ids.inventoryId, donationId: donation.id, donorId: actor.userId, itemType: input.itemType,
    totalQuantity: input.quantity, availableQuantity: input.quantity, condition: input.condition,
    pickupLocation: input.pickupLocation, status: "AVAILABLE", createdAt: now, updatedAt: now, version: 1,
  };
  return { donation, inventory };
}

export function createShelterRequest(input: CreateRequestInput, actor: AuthenticationContext, id: string, now: string): ShelterRequest {
  requireRole(actor, "SHELTER");
  return {
    id, shelterId: actor.userId, itemType: input.itemType, requestedQuantity: input.requestedQuantity,
    reservedQuantity: 0, fulfilledQuantity: 0, urgency: input.urgency, beneficiaryCount: input.beneficiaryCount,
    location: input.location, status: "OPEN", createdAt: now, updatedAt: now, version: 1,
  };
}

export function reserveInventory(input: {
  inventory: Inventory;
  request: ShelterRequest;
  reservations: readonly Reservation[];
  actor: AuthenticationContext;
  quantity: number;
  reservationId: string;
  operationHash: string;
  now: string;
}): { inventory: Inventory; request: ShelterRequest; reservation: Reservation } {
  const { inventory, request, actor, quantity, now } = input;
  requireRole(actor, "VOLUNTEER");
  assertVersionAndQuantities(inventory, request);
  if (!inventory.id || !request.id) throw new UshmaError("VALIDATION_ERROR", "Request and inventory identifiers are required.", actor.requestId);
  if (inventory.status === "RESERVED" || (inventory.status === "AVAILABLE" && inventory.availableQuantity === 0)) {
    throw new UshmaError("INSUFFICIENT_INVENTORY", "Only inventory with available stock can be reserved.", actor.requestId);
  }
  if (!Number.isSafeInteger(quantity) || quantity <= 0) throw new UshmaError("VALIDATION_ERROR", "Reservation quantity must be a positive whole number.", actor.requestId);
  if (request.status === "FULFILLED" || request.status === "CANCELLED" || inventory.itemType !== request.itemType) {
    throw new UshmaError("STATE_CONFLICT", "This request and inventory lot cannot be matched.", actor.requestId);
  }
  if (input.reservations.some((item) => item.requestId === request.id && item.inventoryId === inventory.id && item.status !== "CANCELLED" && item.status !== "CONFIRMED")) {
    throw new UshmaError("STATE_CONFLICT", "This request and inventory lot already have an active reservation.", actor.requestId);
  }
  if (quantity > inventory.availableQuantity) throw new UshmaError("INSUFFICIENT_INVENTORY", "The inventory lot does not have enough available quantity.", actor.requestId);
  const remaining = request.requestedQuantity - request.reservedQuantity - request.fulfilledQuantity;
  if (quantity > remaining) throw new UshmaError("STATE_CONFLICT", "The reservation exceeds the remaining request quantity.", actor.requestId);

  const nextInventory: Inventory = {
    ...inventory, availableQuantity: inventory.availableQuantity - quantity,
    status: inventory.availableQuantity === quantity ? "RESERVED" : "PARTIALLY_RESERVED", updatedAt: now, version: inventory.version + 1,
  };
  const nextRequest: ShelterRequest = {
    ...request, reservedQuantity: request.reservedQuantity + quantity,
    status: "IN_DELIVERY", updatedAt: now, version: request.version + 1,
  };
  const reservation: Reservation = {
    id: input.reservationId, inventoryId: inventory.id, requestId: request.id, volunteerId: actor.userId,
    quantity, status: "CLAIMED", operationHash: input.operationHash,
    createdAt: now, updatedAt: now, version: 1,
  };
  return { inventory: nextInventory, request: nextRequest, reservation };
}

export function cancelReservation(input: {
  inventory: Inventory;
  request: ShelterRequest;
  reservation: Reservation;
  delivery?: Delivery;
  actor: AuthenticationContext;
  now: string;
}): { inventory: Inventory; request: ShelterRequest; reservation: Reservation; deliveryToDeleteId?: string } {
  const { inventory, request, reservation, delivery, actor, now } = input;
  requireRole(actor, "VOLUNTEER");
  if (inventory.id !== reservation.inventoryId || request.id !== reservation.requestId) throw new UshmaError("STATE_CONFLICT", "Reservation references do not match the supplied records.", actor.requestId);
  assertVersionAndQuantities(inventory, request);
  if (reservation.volunteerId !== actor.userId) throw new UshmaError("PERMISSION_DENIED", "Only the assigned volunteer can cancel this reservation.", actor.requestId);
  if (reservation.status !== "CLAIMED") throw new UshmaError("STATE_CONFLICT", "A reservation can only be cancelled before pickup.", actor.requestId);
  if (reservation.deliveryId && !delivery) throw new UshmaError("STATE_CONFLICT", "The linked pending delivery must be removed atomically with cancellation.", actor.requestId);
  if (delivery && reservation.deliveryId !== delivery.id) throw new UshmaError("STATE_CONFLICT", "The pending delivery link does not match this reservation.", actor.requestId);
  if (delivery && (delivery.reservationId !== reservation.id || delivery.volunteerId !== reservation.volunteerId || delivery.deliveryStatus !== "PENDING")) throw new UshmaError("STATE_CONFLICT", "Only the linked unstarted delivery can be removed during cancellation.", actor.requestId);
  if (request.reservedQuantity < reservation.quantity || inventory.availableQuantity + reservation.quantity > inventory.totalQuantity) {
    throw new UshmaError("STATE_CONFLICT", "Reservation quantities are inconsistent.", actor.requestId);
  }
  const reservedQuantity = request.reservedQuantity - reservation.quantity;
  const status = reservedQuantity > 0 ? "IN_DELIVERY" : request.fulfilledQuantity > 0 ? "PARTIALLY_FULFILLED" : "OPEN";
  const availableQuantity = inventory.availableQuantity + reservation.quantity;
  return {
    inventory: { ...inventory, availableQuantity, status: availableQuantity === inventory.totalQuantity ? "AVAILABLE" : "PARTIALLY_RESERVED", updatedAt: now, version: inventory.version + 1 },
    request: { ...request, reservedQuantity, status, updatedAt: now, version: request.version + 1 },
    reservation: { ...reservation, deliveryId: undefined, status: "CANCELLED", updatedAt: now, version: reservation.version + 1 },
    ...(delivery ? { deliveryToDeleteId: delivery.id } : {}),
  };
}

export function createDelivery(reservation: Reservation, actor: AuthenticationContext, id: string, now: string, existing?: Delivery): Delivery {
  requireRole(actor, "VOLUNTEER");
  if (reservation.volunteerId !== actor.userId) throw new UshmaError("PERMISSION_DENIED", "Only the assigned volunteer can create this delivery.", actor.requestId);
  if (reservation.status === "CANCELLED") throw new UshmaError("STATE_CONFLICT", "A cancelled reservation cannot receive a delivery.", actor.requestId);
  if (existing) throw new UshmaError("STATE_CONFLICT", "A delivery already exists for this reservation.", actor.requestId);
  if (reservation.status !== "CLAIMED") throw new UshmaError("STATE_CONFLICT", "A delivery can only be created for a claimed reservation.", actor.requestId);
  return { id, reservationId: reservation.id, volunteerId: actor.userId, deliveryStatus: "PENDING", createdAt: now, updatedAt: now, version: 1 };
}

const NEXT_DELIVERY_STATUS: Partial<Record<DeliveryStatus, DeliveryStatus>> = {
  PENDING: "PICKED_UP", PICKED_UP: "IN_TRANSIT", IN_TRANSIT: "DELIVERED",
};

export function transitionDelivery(input: {
  delivery: Delivery;
  reservation: Reservation;
  actor: AuthenticationContext;
  nextStatus: Extract<DeliveryStatus, "PICKED_UP" | "IN_TRANSIT" | "DELIVERED">;
  now: string;
}): { delivery: Delivery; reservation: Reservation } {
  const { delivery, reservation, actor, nextStatus, now } = input;
  requireRole(actor, "VOLUNTEER");
  if (delivery.reservationId !== reservation.id || reservation.deliveryId !== delivery.id) {
    throw new UshmaError("STATE_CONFLICT", "Delivery and reservation references do not match.", actor.requestId);
  }
  if (delivery.volunteerId !== actor.userId || reservation.volunteerId !== actor.userId) throw new UshmaError("PERMISSION_DENIED", "Only the assigned volunteer can update this delivery.", actor.requestId);
  const expectedReservationStatus = delivery.deliveryStatus === "PENDING" ? "CLAIMED" : delivery.deliveryStatus;
  if (reservation.status !== expectedReservationStatus) throw new UshmaError("STATE_CONFLICT", "Delivery and reservation states are inconsistent.", actor.requestId);
  if (NEXT_DELIVERY_STATUS[delivery.deliveryStatus] !== nextStatus) throw new UshmaError("STATE_CONFLICT", "This delivery status transition is not allowed.", actor.requestId);
  const reservationStatus = nextStatus === "PICKED_UP" ? "PICKED_UP" : nextStatus;
  return {
    delivery: { ...delivery, deliveryStatus: nextStatus, ...(nextStatus === "DELIVERED" ? { completedAt: now } : {}), updatedAt: now, version: delivery.version + 1 },
    reservation: { ...reservation, status: reservationStatus, updatedAt: now, version: reservation.version + 1 },
  };
}

export function confirmReceipt(input: {
  delivery: Delivery;
  reservation: Reservation;
  request: ShelterRequest;
  actor: AuthenticationContext;
  now: string;
}): { delivery: Delivery; reservation: Reservation; request: ShelterRequest } {
  const { delivery, reservation, request, actor, now } = input;
  requireRole(actor, "SHELTER");
  if (delivery.reservationId !== reservation.id || reservation.deliveryId !== delivery.id || reservation.requestId !== request.id) {
    throw new UshmaError("STATE_CONFLICT", "Delivery and reservation references do not match.", actor.requestId);
  }
  if (request.shelterId !== actor.userId) throw new UshmaError("PERMISSION_DENIED", "Only the owning shelter can confirm receipt.", actor.requestId);
  if (delivery.volunteerId !== reservation.volunteerId) throw new UshmaError("STATE_CONFLICT", "Delivery and reservation owners are inconsistent.", actor.requestId);
  if (delivery.deliveryStatus !== "DELIVERED" || reservation.status !== "DELIVERED") throw new UshmaError("STATE_CONFLICT", "Receipt can only be confirmed after delivery is marked delivered.", actor.requestId);
  if (request.reservedQuantity < reservation.quantity || request.reservedQuantity + request.fulfilledQuantity > request.requestedQuantity) {
    throw new UshmaError("STATE_CONFLICT", "Request quantities are inconsistent.", actor.requestId);
  }
  const reservedQuantity = request.reservedQuantity - reservation.quantity;
  const fulfilledQuantity = request.fulfilledQuantity + reservation.quantity;
  if (reservedQuantity < 0 || fulfilledQuantity < 0 || reservedQuantity + fulfilledQuantity > request.requestedQuantity) {
    throw new UshmaError("STATE_CONFLICT", "Receipt would exceed the request quantity.", actor.requestId);
  }
  const status = fulfilledQuantity === request.requestedQuantity ? "FULFILLED" : reservedQuantity > 0 ? "IN_DELIVERY" : "PARTIALLY_FULFILLED";
  return {
    delivery: { ...delivery, deliveryStatus: "CONFIRMED", receivedAt: now, updatedAt: now, version: delivery.version + 1 },
    reservation: { ...reservation, status: "CONFIRMED", updatedAt: now, version: reservation.version + 1 },
    request: { ...request, reservedQuantity, fulfilledQuantity, status, updatedAt: now, version: request.version + 1 },
  };
}
