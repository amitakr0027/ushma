export type UshmaErrorCode =
  | "VALIDATION_ERROR"
  | "AUTHENTICATION_REQUIRED"
  | "PERMISSION_DENIED"
  | "RESOURCE_NOT_FOUND"
  | "STATE_CONFLICT"
  | "INSUFFICIENT_INVENTORY"
  | "IDEMPOTENCY_CONFLICT"
  | "INTERNAL_ERROR";

const HTTP_STATUS: Record<UshmaErrorCode, number> = {
  VALIDATION_ERROR: 400,
  AUTHENTICATION_REQUIRED: 401,
  PERMISSION_DENIED: 403,
  RESOURCE_NOT_FOUND: 404,
  STATE_CONFLICT: 409,
  INSUFFICIENT_INVENTORY: 409,
  IDEMPOTENCY_CONFLICT: 409,
  INTERNAL_ERROR: 500,
};

export class UshmaError extends Error {
  readonly code: UshmaErrorCode;
  readonly requestId?: string;
  readonly status: number;

  constructor(code: UshmaErrorCode, message: string, requestId?: string) {
    super(message);
    this.name = "UshmaError";
    this.code = code;
    this.requestId = requestId;
    this.status = HTTP_STATUS[code];
  }
}

export interface ApiSuccess<T> {
  data: T;
  requestId: string;
}

export interface ApiErrorBody {
  error: {
    code: UshmaErrorCode;
    message: string;
    details?: Record<string, string[]>;
  };
  requestId: string;
}

export type ApiResponse<T> = ApiSuccess<T> | ApiErrorBody;

/** Build a safe API error envelope. Stack traces and internal persistence keys are never included. */
export function toApiErrorBody(error: UshmaError, requestId: string): ApiErrorBody {
  return { error: { code: error.code, message: error.message }, requestId };
}
