export type UshmaErrorCode =
  | "VALIDATION_ERROR"
  | "AUTHENTICATION_REQUIRED"
  | "PERMISSION_DENIED"
  | "RESOURCE_NOT_FOUND"
  | "STATE_CONFLICT"
  | "INSUFFICIENT_INVENTORY"
  | "IDEMPOTENCY_CONFLICT"
  | "RATE_LIMITED"
  | "INTERNAL_ERROR";

const HTTP_STATUS: Record<UshmaErrorCode, number> = {
  VALIDATION_ERROR: 400,
  AUTHENTICATION_REQUIRED: 401,
  PERMISSION_DENIED: 403,
  RESOURCE_NOT_FOUND: 404,
  STATE_CONFLICT: 409,
  INSUFFICIENT_INVENTORY: 409,
  IDEMPOTENCY_CONFLICT: 409,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
};

export class UshmaError extends Error {
  readonly code: UshmaErrorCode;
  readonly requestId?: string;
  readonly status: number;

  readonly details?: Record<string, string[]>;

  constructor(code: UshmaErrorCode, message: string, requestId?: string, details?: Record<string, string[]>) {
    super(message);
    this.name = "UshmaError";
    this.code = code;
    this.requestId = requestId;
    this.details = details;
    this.status = HTTP_STATUS[code];
  }
}

export interface ApiErrorBody {
  code: UshmaErrorCode;
  message: string;
  requestId: string;
  details?: Record<string, string[]>;
}

/** Domain successes use the resource response described by the API contract. */
export type ApiResponse<T> = T | ApiErrorBody;

const ERROR_CODES: readonly UshmaErrorCode[] = [
  "VALIDATION_ERROR", "AUTHENTICATION_REQUIRED", "PERMISSION_DENIED", "RESOURCE_NOT_FOUND",
  "STATE_CONFLICT", "INSUFFICIENT_INVENTORY", "IDEMPOTENCY_CONFLICT", "RATE_LIMITED", "INTERNAL_ERROR",
];

export function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return typeof candidate.code === "string"
    && ERROR_CODES.includes(candidate.code as UshmaErrorCode)
    && typeof candidate.message === "string"
    && typeof candidate.requestId === "string"
    && (candidate.details === undefined || (typeof candidate.details === "object" && candidate.details !== null && !Array.isArray(candidate.details)));
}

/** Build a safe API error envelope. Stack traces and internal persistence keys are never included. */
export function toApiErrorBody(error: UshmaError, requestId: string): ApiErrorBody {
  return {
    code: error.code,
    message: error.message,
    requestId,
    ...(error.details ? { details: error.details } : {}),
  };
}
