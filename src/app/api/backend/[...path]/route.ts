import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { refreshSessionAccessToken, oauthSettings } from "@/lib/auth/server-auth";
import { CSRF_COOKIE, isValidCsrfRequest } from "@/lib/auth/session-contract";
import { isApiErrorBody, type UshmaErrorCode } from "@/lib/errors";
import { readBoundedRequestBody, RequestBodyTooLargeError } from "@/lib/api/request-body";

type RouteContext = { params: Promise<{ path: string[] }> };
const METHODS = ["GET", "POST", "PATCH"] as const;
const SAFE_HEADERS = ["accept", "content-type", "idempotency-key", "if-match"] as const;

async function proxy(request: Request, context: RouteContext): Promise<Response> {
  const requestId = randomUUID();
  try {
    const settings = oauthSettings();
    const jar = await cookies();
    const method = request.method.toUpperCase();
    const { path } = await context.params;
    const apiPath = `/${path.map((part) => encodeURIComponent(part)).join("/")}`;
    if (!METHODS.includes(method as (typeof METHODS)[number]) || !isApprovedRoute(apiPath)) {
      return apiError(404, "RESOURCE_NOT_FOUND", "The API route was not found.", requestId);
    }
    const accessToken = await refreshSessionAccessToken(jar, settings);
    if (!accessToken) return apiError(401, "AUTHENTICATION_REQUIRED", "An authenticated session is required.", requestId);
    if (method !== "GET" && !isValidCsrfRequest({
      origin: request.headers.get("origin"),
      expectedOrigin: settings.appOrigin,
      cookieToken: jar.get(CSRF_COOKIE)?.value,
      headerToken: request.headers.get("x-csrf-token"),
    })) {
      return apiError(403, "PERMISSION_DENIED", "The request origin could not be verified.", requestId);
    }

    const target = new URL(apiPath.slice(1) + requestUrl(request).search, ensureTrailingSlash(settings.apiBaseUrl));
    const headers = new Headers({ authorization: `Bearer ${accessToken}`, "x-ushma-request-id": requestId });
    for (const name of SAFE_HEADERS) {
      const value = request.headers.get(name);
      if (value !== null) headers.set(name, value);
    }
    let body: ArrayBuffer | undefined;
    if (method !== "GET") body = await readBoundedRequestBody(request);
    const upstream = await fetch(target, {
      method,
      headers,
      ...(body === undefined ? {} : { body }),
      cache: "no-store",
      redirect: "manual",
    });
    if (!upstream.ok) {
      const payload: unknown = await upstream.json().catch(() => null);
      if (isApiErrorBody(payload)) {
        return NextResponse.json(payload, { status: upstream.status, headers: { "cache-control": "no-store" } });
      }
      const status = upstream.status === 401 || upstream.status === 403 || upstream.status === 404 || upstream.status === 409 || upstream.status === 429
        ? upstream.status
        : 500;
      const code: UshmaErrorCode = status === 401 ? "AUTHENTICATION_REQUIRED"
        : status === 403 ? "PERMISSION_DENIED"
          : status === 404 ? "RESOURCE_NOT_FOUND"
            : status === 409 ? "STATE_CONFLICT"
              : status === 429 ? "RATE_LIMITED" : "INTERNAL_ERROR";
      return apiError(status, code, "The API request could not be completed.", upstream.headers.get("x-request-id") ?? requestId);
    }
    const responseHeaders = new Headers({ "cache-control": "no-store" });
    for (const name of ["content-type", "etag", "x-request-id"]) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) {
      return apiError(413, "VALIDATION_ERROR", "The API request body exceeds 64 KiB.", requestId);
    }
    return apiError(503, "INTERNAL_ERROR", "The API could not be reached.", requestId);
  }
}

function requestUrl(request: Request): URL {
  return new URL(request.url);
}

function ensureTrailingSlash(url: URL): URL {
  const result = new URL(url.href);
  if (!result.pathname.endsWith("/")) result.pathname += "/";
  return result;
}

function isApprovedRoute(path: string): boolean {
  return path === "/users/me"
    || path === "/donations"
    || path === "/shelter-requests"
    || path === "/inventory"
    || path === "/assignments"
    || path === "/reservations"
    || /^\/reservations\/[A-Za-z0-9_-]+\/cancel$/.test(path)
    || path === "/deliveries"
    || /^\/deliveries\/[A-Za-z0-9_-]+(?:\/confirm|\/proof|\/proof-upload(?:\/finalize)?)?$/.test(path)
    || /^\/deliveries\/[A-Za-z0-9_-]+$/.test(path);
}

function apiError(status: number, code: string, message: string, requestId: string): NextResponse {
  return NextResponse.json({ code, message, requestId }, { status, headers: { "cache-control": "no-store" } });
}

export const GET = proxy;
export const POST = proxy;
export const PATCH = proxy;
