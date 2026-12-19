export const ACCESS_COOKIE = "ushma_access";
export const REFRESH_COOKIE = "ushma_refresh";
export const CSRF_COOKIE = "ushma_csrf";

const MAX_COOKIE_BYTES = 3600;

export type SessionTokens = { accessToken: string; refreshToken?: string };

/** Shape/size guard only; API Gateway remains responsible for cryptographic JWT validation. */
export function readSessionTokens(accessValue?: string, refreshValue?: string): SessionTokens | null {
  if (accessValue && isBounded(accessValue) && /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(accessValue)) {
    return { accessToken: accessValue, ...(refreshValue && isBounded(refreshValue) ? { refreshToken: refreshValue } : {}) };
  }
  if (!accessValue && refreshValue && isBounded(refreshValue)) return { accessToken: "", refreshToken: refreshValue };
  return null;
}

export function isValidCsrfRequest(input: {
  origin: string | null;
  expectedOrigin: string;
  cookieToken: string | undefined;
  headerToken: string | null;
}): boolean {
  return input.origin === input.expectedOrigin
    && isBounded(input.cookieToken)
    && isBounded(input.headerToken ?? undefined)
    && constantTimeEqual(input.cookieToken!, input.headerToken!);
}

function isBounded(value: string | undefined): value is string {
  if (!value || value.length === 0) return false;
  return new TextEncoder().encode(value).byteLength <= MAX_COOKIE_BYTES;
}

function constantTimeEqual(left: string, right: string): boolean {
  const maxLength = Math.max(left.length, right.length);
  let mismatch = left.length ^ right.length;
  for (let index = 0; index < maxLength; index += 1) {
    mismatch |= (left.charCodeAt(index % left.length) || 0) ^ (right.charCodeAt(index % right.length) || 0);
  }
  return mismatch === 0;
}
