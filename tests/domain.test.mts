import assert from "node:assert/strict";
import test from "node:test";
import { cancelReservation, confirmReceipt, createDelivery, createDonationRecords, createShelterRequest, reserveInventory, transitionDelivery } from "../src/lib/domain/workflows.ts";
import { validateDeliveryCreation, validateDeliveryStatusTransition, validateDonation, validateReceiptConfirmation, validateRequest, validateReservation, validateReservationCancellation } from "../src/lib/validations/workflows.ts";
import type { AuthenticationContext } from "../src/lib/services/repositories";
import type { Delivery, Inventory, Reservation, ShelterRequest } from "../src/types/domain";
import { UshmaError } from "../src/lib/errors.ts";

const donor: AuthenticationContext = { userId: "donor-1", role: "DONOR", accountStatus: "ACTIVE", requestId: "req-donor" };
const shelter: AuthenticationContext = { userId: "shelter-1", role: "SHELTER", accountStatus: "ACTIVE", requestId: "req-shelter" };
const volunteer: AuthenticationContext = { userId: "volunteer-1", role: "VOLUNTEER", accountStatus: "ACTIVE", requestId: "req-volunteer" };
const otherShelter: AuthenticationContext = { ...shelter, userId: "shelter-2" };
const now = "2026-12-17T08:00:00.000Z";

const donationInput = { itemType: "BLANKETS", quantity: 8, condition: "GOOD", pickupLocation: { serviceArea: "Indiranagar" } } as const;
const requestInput = { itemType: "BLANKETS", requestedQuantity: 8, urgency: "HIGH", beneficiaryCount: 10, location: { serviceArea: "Bengaluru" } } as const;

function inventory(id = "inventory-1", availableQuantity = 8): Inventory {
  return { id, donationId: "donation-1", donorId: donor.userId, itemType: "BLANKETS", totalQuantity: 8, availableQuantity, condition: "GOOD", pickupLocation: { serviceArea: "Indiranagar" }, status: availableQuantity === 8 ? "AVAILABLE" : "PARTIALLY_RESERVED", createdAt: now, updatedAt: now, version: 1 };
}

function request(overrides: Partial<ShelterRequest> = {}): ShelterRequest {
  return { id: "request-1", shelterId: shelter.userId, itemType: "BLANKETS", requestedQuantity: 8, reservedQuantity: 0, fulfilledQuantity: 0, urgency: "HIGH", beneficiaryCount: 10, location: { serviceArea: "Bengaluru" }, status: "OPEN", createdAt: now, updatedAt: now, version: 1, ...overrides };
}

function reservation(overrides: Partial<Reservation> = {}): Reservation {
  return { id: "reservation-1", inventoryId: "inventory-1", requestId: "request-1", volunteerId: volunteer.userId, quantity: 4, status: "CLAIMED", operationHash: "hash-1", createdAt: now, updatedAt: now, version: 1, ...overrides };
}

function delivery(overrides: Partial<Delivery> = {}): Delivery {
  return { id: "delivery-1", reservationId: "reservation-1", volunteerId: volunteer.userId, deliveryStatus: "PENDING", createdAt: now, updatedAt: now, version: 1, ...overrides };
}

function failWithCode(run: () => unknown, code: UshmaError["code"]): void {
  assert.throws(run, (error: unknown) => error instanceof UshmaError && error.code === code);
}

test("valid donation input parses and creates donor-owned donation and inventory", () => {
  const parsed = validateDonation(donationInput);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const created = createDonationRecords(parsed.value, donor, { donationId: "donation-new", inventoryId: "inventory-new" }, now);
  assert.equal(created.donation.donorId, donor.userId);
  assert.equal(created.inventory.availableQuantity, donationInput.quantity);
  assert.equal(created.donation.version, 1);
});

test("donation/request/reservation validators reject negative and zero quantities", () => {
  for (const quantity of [0, -1]) {
    assert.equal(validateDonation({ ...donationInput, quantity }).ok, false);
    assert.equal(validateRequest({ ...requestInput, requestedQuantity: quantity }).ok, false);
    assert.equal(validateReservation({ requestId: "r", inventoryId: "i", quantity }).ok, false);
  }
});

test("request starts with independent nonnegative reserved and fulfilled counters", () => {
  const parsed = validateRequest(requestInput);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const created = createShelterRequest(parsed.value, shelter, "request-new", now);
  assert.deepEqual([created.requestedQuantity, created.reservedQuantity, created.fulfilledQuantity], [8, 0, 0]);
  assert.ok(created.reservedQuantity + created.fulfilledQuantity <= created.requestedQuantity);
});

test("reservation increases reserved quantity only and preserves the request invariant", () => {
  const result = reserveInventory({ inventory: inventory(), request: request(), reservations: [], actor: volunteer, quantity: 4, reservationId: "reservation-new", operationHash: "hash", now });
  assert.equal(result.inventory.availableQuantity, 4);
  assert.equal(result.request.reservedQuantity, 4);
  assert.equal(result.request.fulfilledQuantity, 0);
  assert.equal(result.request.reservedQuantity + result.request.fulfilledQuantity <= result.request.requestedQuantity, true);
});

test("multiple inventory lots can serve one request as separate reservations", () => {
  const first = reserveInventory({ inventory: inventory("inventory-1", 4), request: request(), reservations: [], actor: volunteer, quantity: 4, reservationId: "reservation-1", operationHash: "h1", now });
  const second = reserveInventory({ inventory: inventory("inventory-2", 4), request: first.request, reservations: [first.reservation], actor: volunteer, quantity: 4, reservationId: "reservation-2", operationHash: "h2", now });
  assert.equal(first.reservation.inventoryId, "inventory-1");
  assert.equal(second.reservation.inventoryId, "inventory-2");
  assert.equal(second.request.reservedQuantity, 8);
  assert.equal(second.request.fulfilledQuantity, 0);
});

test("a confirmed reservation releases its request/lot pair for a later generation", () => {
  const next = reserveInventory({ inventory: inventory("inventory-1", 4), request: request({ reservedQuantity: 0, fulfilledQuantity: 4, status: "PARTIALLY_FULFILLED" }), reservations: [reservation({ status: "CONFIRMED" })], actor: volunteer, quantity: 4, reservationId: "reservation-2", operationHash: "h2", now });
  assert.equal(next.reservation.inventoryId, "inventory-1");
  assert.equal(next.request.reservedQuantity, 4);
  assert.equal(next.request.fulfilledQuantity, 4);
});

test("reservation above available inventory is rejected", () => {
  failWithCode(() => reserveInventory({ inventory: inventory("inventory-1", 2), request: request(), reservations: [], actor: volunteer, quantity: 3, reservationId: "reservation-new", operationHash: "h", now }), "INSUFFICIENT_INVENTORY");
  failWithCode(() => reserveInventory({ inventory: { ...inventory(), status: "RESERVED" }, request: request(), reservations: [], actor: volunteer, quantity: 1, reservationId: "reservation-new", operationHash: "h", now }), "INSUFFICIENT_INVENTORY");
});

test("pending and suspended accounts cannot reserve inventory", () => {
  for (const accountStatus of ["PENDING", "SUSPENDED"] as const) {
    failWithCode(() => reserveInventory({ inventory: inventory(), request: request(), reservations: [], actor: { ...volunteer, accountStatus }, quantity: 1, reservationId: "reservation-new", operationHash: "h", now }), "PERMISSION_DENIED");
  }
});

test("workflow operations reject actors with the wrong role", () => {
  failWithCode(() => reserveInventory({ inventory: inventory(), request: request(), reservations: [], actor: donor, quantity: 1, reservationId: "reservation-new", operationHash: "h", now }), "PERMISSION_DENIED");
  const parsedDonation = validateDonation(donationInput);
  if (parsedDonation.ok) failWithCode(() => createDonationRecords(parsedDonation.value, shelter, { donationId: "d", inventoryId: "i" }, now), "PERMISSION_DENIED");
  const parsedRequest = validateRequest(requestInput);
  if (parsedRequest.ok) failWithCode(() => createShelterRequest(parsedRequest.value, donor, "r", now), "PERMISSION_DENIED");
});

test("reservation above remaining request quantity is rejected", () => {
  failWithCode(() => reserveInventory({ inventory: inventory(), request: request({ reservedQuantity: 3 }), reservations: [], actor: volunteer, quantity: 6, reservationId: "reservation-new", operationHash: "h", now }), "STATE_CONFLICT");
});

test("an active request/inventory pair cannot be reserved twice", () => {
  failWithCode(() => reserveInventory({ inventory: inventory(), request: request({ reservedQuantity: 2 }), reservations: [reservation({ quantity: 2 })], actor: volunteer, quantity: 2, reservationId: "reservation-new", operationHash: "h", now }), "STATE_CONFLICT");
});

test("cancellation restores stock and reserved quantity once without touching fulfillment", () => {
  const canceled = cancelReservation({ inventory: inventory("inventory-1", 4), request: request({ reservedQuantity: 4 }), reservation: reservation(), actor: volunteer, now });
  assert.equal(canceled.inventory.availableQuantity, 8);
  assert.equal(canceled.request.reservedQuantity, 0);
  assert.equal(canceled.request.fulfilledQuantity, 0);
  assert.equal(canceled.reservation.status, "CANCELLED");
  failWithCode(() => cancelReservation({ inventory: canceled.inventory, request: canceled.request, reservation: canceled.reservation, actor: volunteer, now }), "STATE_CONFLICT");
});

test("cancellation after pickup is rejected", () => {
  failWithCode(() => cancelReservation({ inventory: inventory("inventory-1", 4), request: request({ reservedQuantity: 4 }), reservation: reservation({ status: "PICKED_UP" }), actor: volunteer, now }), "STATE_CONFLICT");
});

test("cancellation removes an unstarted delivery and rejects a progressed delivery", () => {
  const removed = cancelReservation({ inventory: inventory("inventory-1", 4), request: request({ reservedQuantity: 4 }), reservation: reservation({ deliveryId: "delivery-1" }), delivery: delivery(), actor: volunteer, now });
  assert.equal(removed.deliveryToDeleteId, "delivery-1");
  failWithCode(() => cancelReservation({ inventory: inventory("inventory-1", 4), request: request({ reservedQuantity: 4 }), reservation: reservation({ deliveryId: "delivery-1" }), delivery: delivery({ deliveryStatus: "PICKED_UP" }), actor: volunteer, now }), "STATE_CONFLICT");
});

test("cancellation rejects a missing or mismatched linked delivery", () => {
  const linkedReservation = reservation({ deliveryId: "delivery-1" });
  failWithCode(() => cancelReservation({ inventory: inventory("inventory-1", 4), request: request({ reservedQuantity: 4 }), reservation: linkedReservation, actor: volunteer, now }), "STATE_CONFLICT");
  failWithCode(() => cancelReservation({ inventory: inventory("inventory-1", 4), request: request({ reservedQuantity: 4 }), reservation: linkedReservation, delivery: delivery({ id: "delivery-other" }), actor: volunteer, now }), "STATE_CONFLICT");
});

test("delivery cannot be created for a cancelled reservation", () => {
  assert.equal(validateDeliveryCreation({ reservationId: "reservation-1" }).ok, true);
  failWithCode(() => createDelivery(reservation({ status: "CANCELLED" }), volunteer, "delivery-new", now), "STATE_CONFLICT");
});

test("only legal volunteer delivery status transitions are accepted", () => {
  const moved = transitionDelivery({ delivery: delivery(), reservation: reservation({ deliveryId: "delivery-1" }), actor: volunteer, nextStatus: "PICKED_UP", now });
  assert.equal(moved.delivery.deliveryStatus, "PICKED_UP");
  assert.equal(moved.reservation.status, "PICKED_UP");
  failWithCode(() => transitionDelivery({ delivery: delivery(), reservation: reservation({ deliveryId: "delivery-1" }), actor: volunteer, nextStatus: "DELIVERED", now }), "STATE_CONFLICT");
  failWithCode(() => transitionDelivery({ delivery: delivery(), reservation: reservation({ deliveryId: "delivery-1", status: "DELIVERED" }), actor: volunteer, nextStatus: "PICKED_UP", now }), "STATE_CONFLICT");
  assert.equal(validateDeliveryStatusTransition({ deliveryId: "delivery-1", status: "CONFIRMED", expectedVersion: 1 }).ok, false);
});

test("delivery status updates reject mismatched delivery and reservation IDs", () => {
  failWithCode(() => transitionDelivery({ delivery: delivery({ reservationId: "reservation-other" }), reservation: reservation({ deliveryId: "delivery-1" }), actor: volunteer, nextStatus: "PICKED_UP", now }), "STATE_CONFLICT");
  failWithCode(() => transitionDelivery({ delivery: delivery(), reservation: reservation({ deliveryId: "delivery-other" }), actor: volunteer, nextStatus: "PICKED_UP", now }), "STATE_CONFLICT");
});

test("only the assigned volunteer can update delivery progress", () => {
  failWithCode(() => transitionDelivery({ delivery: delivery(), reservation: reservation({ deliveryId: "delivery-1" }), actor: { ...volunteer, userId: "another-volunteer" }, nextStatus: "PICKED_UP", now }), "PERMISSION_DENIED");
});

test("receipt confirmation requires DELIVERED delivery and reservation", () => {
  assert.equal(validateReceiptConfirmation({ deliveryId: "delivery-1", expectedVersion: 1 }).ok, true);
  failWithCode(() => confirmReceipt({ delivery: delivery(), reservation: reservation({ deliveryId: "delivery-1" }), request: request({ reservedQuantity: 4 }), actor: shelter, now }), "STATE_CONFLICT");
});

test("receipt confirmation rejects mismatched delivery and reservation IDs", () => {
  failWithCode(() => confirmReceipt({ delivery: delivery({ reservationId: "reservation-other", deliveryStatus: "DELIVERED" }), reservation: reservation({ deliveryId: "delivery-1", status: "DELIVERED" }), request: request({ reservedQuantity: 4 }), actor: shelter, now }), "STATE_CONFLICT");
  failWithCode(() => confirmReceipt({ delivery: delivery({ deliveryStatus: "DELIVERED" }), reservation: reservation({ deliveryId: "delivery-other", status: "DELIVERED" }), request: request({ reservedQuantity: 4 }), actor: shelter, now }), "STATE_CONFLICT");
});

test("shelter receipt confirmation moves reserved to fulfilled exactly once", () => {
  const result = confirmReceipt({ delivery: delivery({ deliveryStatus: "DELIVERED" }), reservation: reservation({ deliveryId: "delivery-1", status: "DELIVERED" }), request: request({ reservedQuantity: 4 }), actor: shelter, now });
  assert.equal(result.request.reservedQuantity, 0);
  assert.equal(result.request.fulfilledQuantity, 4);
  assert.equal(result.reservation.status, "CONFIRMED");
  assert.equal(result.delivery.deliveryStatus, "CONFIRMED");
  assert.equal(result.request.reservedQuantity + result.request.fulfilledQuantity, 4);
});

test("duplicate confirmation is rejected without changing confirmed quantities", () => {
  const original = { delivery: delivery({ deliveryStatus: "DELIVERED" }), reservation: reservation({ deliveryId: "delivery-1", status: "DELIVERED" }), request: request({ reservedQuantity: 4 }), actor: shelter, now };
  const confirmed = confirmReceipt(original);
  failWithCode(() => confirmReceipt({ ...original, delivery: confirmed.delivery, reservation: confirmed.reservation, request: confirmed.request }), "STATE_CONFLICT");
  assert.equal(confirmed.request.fulfilledQuantity, 4);
});

test("receipt confirmation requires the owning shelter", () => {
  failWithCode(() => confirmReceipt({ delivery: delivery({ deliveryStatus: "DELIVERED" }), reservation: reservation({ deliveryId: "delivery-1", status: "DELIVERED" }), request: request({ reservedQuantity: 4 }), actor: otherShelter, now }), "PERMISSION_DENIED");
});

test("clients cannot assign owner IDs, roles, server status or unknown fields", () => {
  assert.equal(validateDonation({ ...donationInput, donorId: "attacker" }).ok, false);
  assert.equal(validateRequest({ ...requestInput, shelterId: "attacker" }).ok, false);
  assert.equal(validateRequest({ ...requestInput, role: "ADMIN" }).ok, false);
  assert.equal(validateReservation({ requestId: "r", inventoryId: "i", quantity: 1, volunteerId: "attacker" }).ok, false);
  assert.equal(validateReservationCancellation({ reservationId: "r", ownerId: "attacker" }).ok, false);
});

test("service-area input rejects malformed and overlong values", () => {
  assert.equal(validateDonation({ ...donationInput, pickupLocation: { serviceArea: "  " } }).ok, false);
  assert.equal(validateRequest({ ...requestInput, location: { serviceArea: "a".repeat(121) } }).ok, false);
});
