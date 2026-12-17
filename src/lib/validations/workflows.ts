import type { CreateDonationInput, CreateRequestInput } from "@/lib/services/contracts";
import { ITEM_CATEGORIES } from "@/types";

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; message: string };

export function validateDonation(input: CreateDonationInput): ValidationResult<CreateDonationInput> {
  if (!ITEM_CATEGORIES.includes(input.itemType) || !["NEW", "GOOD", "GENTLY_USED"].includes(input.condition)) {
    return { ok: false, message: "Choose a valid winter item category and condition." };
  }
  if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > 999) {
    return { ok: false, message: "Enter an item quantity from 1 to 999." };
  }
  if (!input.pickupLocation.trim() || input.pickupLocation.trim().length > 120) {
    return { ok: false, message: "Add a pickup location up to 120 characters." };
  }
  return { ok: true, value: { ...input, pickupLocation: input.pickupLocation.trim() } };
}

export function validateRequest(input: CreateRequestInput): ValidationResult<CreateRequestInput> {
  if (!ITEM_CATEGORIES.includes(input.itemType) || !["LOW", "MEDIUM", "HIGH", "CRITICAL"].includes(input.urgency)) {
    return { ok: false, message: "Choose a valid winter item category and urgency." };
  }
  if (!Number.isInteger(input.requestedQuantity) || input.requestedQuantity < 1 || input.requestedQuantity > 999) {
    return { ok: false, message: "Enter a requested quantity from 1 to 999." };
  }
  if (!Number.isInteger(input.beneficiaryCount) || input.beneficiaryCount < 1 || input.beneficiaryCount > 10000) {
    return { ok: false, message: "Enter a beneficiary count from 1 to 10,000." };
  }
  if (!input.location.trim() || input.location.trim().length > 120) {
    return { ok: false, message: "Add a shelter location up to 120 characters." };
  }
  return { ok: true, value: { ...input, location: input.location.trim() } };
}
