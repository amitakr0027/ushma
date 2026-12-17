import type { ApiResponse } from "@/lib/errors";
import type { UshmaErrorCode } from "@/lib/errors";

export class ApiNotConfiguredError extends Error {
  readonly code: UshmaErrorCode = "INTERNAL_ERROR";
  readonly status = 503;

  constructor() {
    super("The Ushma API is not configured. Demo screens do not send data to a backend.");
    this.name = "ApiNotConfiguredError";
  }
}

export class ApiRequestError extends Error {
  constructor(message: string, readonly status: number, readonly code: UshmaErrorCode, readonly requestId: string) {
    super(message);
    this.name = "ApiRequestError";
  }
}

export interface AccessTokenSource {
  getAccessToken(): Promise<string | null>;
}

const ERROR_CODES: readonly UshmaErrorCode[] = ["VALIDATION_ERROR", "AUTHENTICATION_REQUIRED", "PERMISSION_DENIED", "RESOURCE_NOT_FOUND", "STATE_CONFLICT", "INSUFFICIENT_INVENTORY", "IDEMPOTENCY_CONFLICT", "INTERNAL_ERROR"];

/** Browser transport only; authorization and ownership must still be verified by the API backend. */
export function createApiClient(tokenSource: AccessTokenSource) {
  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const baseUrl = process.env.NEXT_PUBLIC_API_URL;
    if (!baseUrl) throw new ApiNotConfiguredError();

    const accessToken = await tokenSource.getAccessToken();
    if (!accessToken) throw new ApiRequestError("Sign in is required to use the Ushma API.", 401, "AUTHENTICATION_REQUIRED", "unavailable");
    const headers = new Headers(init.headers);
    headers.set("Accept", "application/json");
    if (init.body) headers.set("Content-Type", "application/json");
    headers.set("Authorization", `Bearer ${accessToken}`);

    const response = await fetch(new URL(path, baseUrl), { ...init, headers });
    if (response.status === 204) {
      if (!response.ok) throw new ApiRequestError("The request could not be completed.", response.status, "INTERNAL_ERROR", response.headers.get("x-request-id") ?? "unknown");
      return undefined as T;
    }

    const payload: unknown = await response.json().catch(() => null);
    if (!isApiResponse<T>(payload)) throw new ApiRequestError("The API returned an invalid response.", response.status || 502, "INTERNAL_ERROR", response.headers.get("x-request-id") ?? "unknown");
    if ("error" in payload) {
      throw new ApiRequestError(payload.error.message, response.status, payload.error.code, payload.requestId);
    }
    if (!response.ok) throw new ApiRequestError("The request could not be completed.", response.status, "INTERNAL_ERROR", payload.requestId);
    return payload.data;
  }

  return { request };
}

function isApiResponse<T>(value: unknown): value is ApiResponse<T> {
  if (typeof value !== "object" || value === null || !("requestId" in value) || typeof value.requestId !== "string") return false;
  if ("data" in value) return true;
  if (!("error" in value) || typeof value.error !== "object" || value.error === null) return false;
  const error = value.error as Record<string, unknown>;
  return typeof error.message === "string" && typeof error.code === "string" && ERROR_CODES.includes(error.code as UshmaErrorCode);
}
