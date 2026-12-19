import { isApiErrorBody, type UshmaErrorCode } from "../errors.ts";

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: UshmaErrorCode;
  readonly requestId: string;

  constructor(message: string, status: number, code: UshmaErrorCode, requestId: string) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** Same-origin BFF transport. The browser never reads or sends Cognito bearer tokens. */
export function createApiClient() {
  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\")) {
      throw new TypeError("API paths must be same-origin absolute paths.");
    }
    const method = (init.method ?? "GET").toUpperCase();
    const headers = new Headers(init.headers);
    headers.set("Accept", "application/json");
    if (init.body) headers.set("Content-Type", "application/json");
    if (typeof document !== "undefined" && MUTATING_METHODS.has(method)) {
      const csrf = readCookie("ushma_csrf");
      if (csrf) headers.set("X-CSRF-Token", csrf);
    }

    const response = await fetch(`/api/backend${path}`, { ...init, method, headers, credentials: "same-origin", cache: "no-store" });
    if (response.status === 204) {
      if (!response.ok) throw new ApiRequestError("The request could not be completed.", response.status, "INTERNAL_ERROR", response.headers.get("x-request-id") ?? "unknown");
      return undefined as T;
    }

    const payload: unknown = await response.json().catch(() => null);
    if (isApiErrorBody(payload)) {
      throw new ApiRequestError(payload.message, response.status, payload.code, payload.requestId);
    }
    if (!response.ok) throw new ApiRequestError("The request could not be completed.", response.status, "INTERNAL_ERROR", response.headers.get("x-request-id") ?? "unknown");
    return payload as T;
  }

  return { request };
}

function readCookie(name: string): string | undefined {
  const prefix = `${name}=`;
  const value = document.cookie.split(";").map((cookie) => cookie.trim()).find((cookie) => cookie.startsWith(prefix));
  return value ? decodeURIComponent(value.slice(prefix.length)) : undefined;
}
