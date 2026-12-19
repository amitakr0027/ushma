import type { ConfirmReceiptInput, CreateDeliveryInput, CreateDeliveryProofUploadInput, CreateDonationInput, CreateRequestInput, CreateReservationInput, FinalizeDeliveryProofInput, UpdateDeliveryStatusInput } from "@/lib/services/contracts";
import { ITEM_CATEGORIES } from "../../types/domain.ts";
import type { DonationCondition, RequestUrgency, ServiceLocation } from "@/types";

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; message: string };
type RecordValue = Record<string, unknown>;

function record(input: unknown): input is RecordValue {
  return typeof input === "object" && input !== null && !Array.isArray(input);
}

function hasOnlyKeys(value: RecordValue, keys: readonly string[]): boolean {
  return Object.keys(value).every((key) => keys.includes(key));
}

function validId(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 128 && !/[\u0000-\u001f]/.test(value);
}

function positiveInteger(value: unknown, max = Number.MAX_SAFE_INTEGER): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= max;
}

function version(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function parseLocation(value: unknown): ServiceLocation | null {
  if (!record(value) || !hasOnlyKeys(value, ["serviceArea", "instructions"])) return null;
  if (typeof value.serviceArea !== "string") return null;
  const serviceArea = value.serviceArea.trim();
  if (serviceArea.length < 2 || serviceArea.length > 120 || /[\u0000-\u001f]/.test(serviceArea)) return null;
  if (value.instructions !== undefined && (typeof value.instructions !== "string" || value.instructions.trim().length > 500)) return null;
  const instructions = typeof value.instructions === "string" ? value.instructions.trim() : undefined;
  return { serviceArea, ...(instructions ? { instructions } : {}) };
}

function parseCategory(value: unknown): CreateDonationInput["itemType"] | null {
  return typeof value === "string" && (ITEM_CATEGORIES as readonly string[]).includes(value)
    ? value as CreateDonationInput["itemType"]
    : null;
}

export function validateDonation(input: unknown): ValidationResult<CreateDonationInput> {
  if (!record(input) || !hasOnlyKeys(input, ["itemType", "quantity", "condition", "pickupLocation"])) {
    return { ok: false, message: "Donation fields are invalid or include fields the server assigns." };
  }
  const itemType = parseCategory(input.itemType);
  const validCondition = ["NEW", "GENTLY_USED", "GOOD"].includes(String(input.condition));
  const pickupLocation = parseLocation(input.pickupLocation);
  if (!itemType || !validCondition || !pickupLocation) return { ok: false, message: "Choose a valid winter item category, condition and service-area location." };
  if (!positiveInteger(input.quantity, 999)) return { ok: false, message: "Enter an item quantity from 1 to 999." };
  return {
    ok: true,
    value: { itemType, quantity: input.quantity, condition: input.condition as DonationCondition, pickupLocation },
  };
}

export function validateRequest(input: unknown): ValidationResult<CreateRequestInput> {
  if (!record(input) || !hasOnlyKeys(input, ["itemType", "requestedQuantity", "urgency", "beneficiaryCount", "location"])) {
    return { ok: false, message: "Request fields are invalid or include fields the server assigns." };
  }
  const itemType = parseCategory(input.itemType);
  const urgency = ["LOW", "MEDIUM", "HIGH", "CRITICAL"].includes(String(input.urgency));
  const location = parseLocation(input.location);
  if (!itemType || !urgency || !location) return { ok: false, message: "Choose a valid winter item category, urgency and service-area location." };
  if (!positiveInteger(input.requestedQuantity, 999)) return { ok: false, message: "Enter a requested quantity from 1 to 999." };
  if (!positiveInteger(input.beneficiaryCount, 10000)) return { ok: false, message: "Enter a beneficiary count from 1 to 10,000." };
  return { ok: true, value: { itemType, requestedQuantity: input.requestedQuantity, urgency: input.urgency as RequestUrgency, beneficiaryCount: input.beneficiaryCount, location } };
}

export function validateReservation(input: unknown): ValidationResult<CreateReservationInput> {
  if (!record(input) || !hasOnlyKeys(input, ["requestId", "inventoryId", "quantity"])) {
    return { ok: false, message: "Reservation fields are invalid or include fields the server assigns." };
  }
  if (!validId(input.requestId) || !validId(input.inventoryId)) return { ok: false, message: "Choose a valid request and inventory lot." };
  if (!positiveInteger(input.quantity)) return { ok: false, message: "Reservation quantity must be a positive whole number." };
  return { ok: true, value: { requestId: input.requestId, inventoryId: input.inventoryId, quantity: input.quantity } };
}

export function validateReservationCancellation(input: unknown): ValidationResult<{ reservationId: string }> {
  if (!record(input) || !hasOnlyKeys(input, ["reservationId"]) || !validId(input.reservationId)) {
    return { ok: false, message: "A valid reservation ID is required." };
  }
  return { ok: true, value: { reservationId: input.reservationId } };
}

export function validateDeliveryCreation(input: unknown): ValidationResult<CreateDeliveryInput> {
  if (!record(input) || !hasOnlyKeys(input, ["reservationId"]) || !validId(input.reservationId)) {
    return { ok: false, message: "A valid reservation ID is required." };
  }
  return { ok: true, value: { reservationId: input.reservationId } };
}

export function validateProofUploadRequest(input: unknown, deliveryId: unknown): ValidationResult<CreateDeliveryProofUploadInput> {
  if (!record(input) || !hasOnlyKeys(input, ["fileName", "contentType", "sizeBytes"]) || !validId(deliveryId)
    || typeof input.fileName !== "string" || input.fileName.trim().length < 1 || input.fileName.length > 255
    || typeof input.contentType !== "string" || input.contentType.trim().length < 1 || input.contentType.length > 128
    || !Number.isSafeInteger(input.sizeBytes) || Number(input.sizeBytes) < 1) {
    return { ok: false, message: "Proof upload metadata is invalid." };
  }
  return { ok: true, value: { deliveryId, fileName: input.fileName, contentType: input.contentType, sizeBytes: Number(input.sizeBytes) } };
}

export function validateProofFinalizeRequest(input: unknown, deliveryId: unknown): ValidationResult<FinalizeDeliveryProofInput> {
  if (!record(input) || !hasOnlyKeys(input, ["uploadId"]) || !validId(deliveryId)
    || typeof input.uploadId !== "string" || !validId(input.uploadId)) {
    return { ok: false, message: "A valid server-issued proof upload reference is required." };
  }
  return { ok: true, value: { deliveryId, uploadId: input.uploadId } };
}

export function validateDeliveryStatusTransition(input: unknown, deliveryId?: unknown, ifMatch?: unknown): ValidationResult<UpdateDeliveryStatusInput> {
  if (!record(input) || !hasOnlyKeys(input, ["status"]) || !validId(deliveryId) || !versionHeader(ifMatch)
    || !["PICKED_UP", "IN_TRANSIT", "DELIVERED"].includes(String(input.status))) {
    return { ok: false, message: "Choose a valid delivery and legal progress status." };
  }
  return { ok: true, value: { deliveryId, status: input.status as UpdateDeliveryStatusInput["status"], expectedVersion: parseVersionHeader(ifMatch) } };
}

/** Domain-level shape retained for the local workflow tests/demo. */
export function validateReceiptConfirmation(input: unknown): ValidationResult<ConfirmReceiptInput> {
  if (!record(input) || !hasOnlyKeys(input, ["deliveryId", "expectedVersion"]) || !validId(input.deliveryId) || !version(input.expectedVersion)) {
    return { ok: false, message: "A valid delivery ID and version are required." };
  }
  return { ok: true, value: { deliveryId: input.deliveryId, expectedVersion: input.expectedVersion } };
}

/** HTTP contract: empty body, path ID, If-Match header and idempotency header. */
export function validateReceiptConfirmationRequest(input: unknown, deliveryId: unknown, ifMatch: unknown): ValidationResult<ConfirmReceiptInput> {
  if (!record(input) || !hasOnlyKeys(input, []) || !validId(deliveryId) || !versionHeader(ifMatch)) {
    return { ok: false, message: "A valid delivery ID and version are required." };
  }
  return { ok: true, value: { deliveryId, expectedVersion: parseVersionHeader(ifMatch) } };
}

export function validateIdempotencyKey(value: unknown): ValidationResult<string> {
  if (typeof value !== "string" || value.length < 1 || value.length > 200 || value.trim() !== value || /[\r\n]/.test(value)) {
    return { ok: false, message: "A valid Idempotency-Key header is required." };
  }
  return { ok: true, value };
}

function versionHeader(value: unknown): boolean {
  return typeof value === "string" && /^(0|[1-9]\d*)$/.test(value) && version(Number(value));
}

function parseVersionHeader(value: unknown): number {
  return Number(value);
}
