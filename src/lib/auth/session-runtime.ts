import { createHash } from "node:crypto";
import { ACCESS_COOKIE, CSRF_COOKIE, REFRESH_COOKIE, readSessionTokens } from "./session-contract.ts";

export const ACCESS_TOKEN_REFRESH_SKEW_SECONDS = 60;
export const REFRESH_COOKIE_TTL_SECONDS = 60 * 60 * 24 * 30;
export const OAUTH_TRANSACTION_COOKIE_PATH = "/api/auth/callback/cognito";

export interface CookieStore {
  get(name: string): { value: string } | undefined;
  set(name: string, value: string, options?: {
    httpOnly?: boolean; secure?: boolean; sameSite?: "lax" | "strict" | "none";
    path?: string; maxAge?: number; expires?: Date;
  }): void;
}

export interface SessionTokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
}

export interface OAuthTransactionCookies {
  state?: string;
  nonce?: string;
  verifier?: string;
}

const transactionCookieNames = ["ushma_oauth_state", "ushma_oauth_nonce", "ushma_oauth_verifier"] as const;
const refreshesInFlight = new Map<string, Promise<SessionTokenResponse>>();

/** exp is only an expiry hint; it is never used to establish identity or token validity. */
export function accessTokenNeedsRefresh(accessToken: string, nowMs = Date.now()): boolean {
  const parts = accessToken.split(".");
  if (parts.length !== 3) return true;
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="))) as { exp?: unknown };
    if (typeof payload.exp !== "number" || !Number.isFinite(payload.exp)) return true;
    return payload.exp <= Math.floor(nowMs / 1000) + ACCESS_TOKEN_REFRESH_SKEW_SECONDS;
  } catch {
    return true;
  }
}

export async function refreshSessionAccessToken(
  store: CookieStore,
  refresh: (refreshToken: string) => Promise<SessionTokenResponse>,
  nowMs = Date.now(),
): Promise<string | null> {
  const accessValue = store.get(ACCESS_COOKIE)?.value;
  const refreshValue = store.get(REFRESH_COOKIE)?.value;
  const current = readSessionTokens(accessValue, refreshValue);
  if (!current) {
    if (accessValue || refreshValue) clearSessionCookies(store);
    return null;
  }
  if (current.accessToken && !accessTokenNeedsRefresh(current.accessToken, nowMs)) return current.accessToken;
  if (!current.refreshToken) {
    clearSessionCookies(store);
    return null;
  }

  try {
    const tokens = await refreshOnce(current.refreshToken, () => refresh(current.refreshToken!));
    storeTokenCookies(store, tokens, current.refreshToken);
    return tokens.access_token ?? null;
  } catch {
    clearSessionCookies(store);
    return null;
  }
}

export function storeTokenCookies(
  store: CookieStore,
  tokens: SessionTokenResponse,
  existingRefreshToken?: string,
): void {
  const expiresIn = tokens.expires_in;
  if (!tokens.access_token || typeof expiresIn !== "number" || !Number.isInteger(expiresIn) || expiresIn < 1 || expiresIn > 86400) {
    throw new Error("Cognito returned an invalid access-token session.");
  }
  const refreshToken = tokens.refresh_token ?? existingRefreshToken;
  if (!refreshToken) throw new Error("Cognito did not return a refresh token for the session.");
  if (new TextEncoder().encode(tokens.access_token).byteLength > 3600 || new TextEncoder().encode(refreshToken).byteLength > 3600) {
    throw new Error("Cognito token exceeds the supported cookie size.");
  }
  const accessCookieTtl = Math.max(0, expiresIn - ACCESS_TOKEN_REFRESH_SKEW_SECONDS);
  store.set(ACCESS_COOKIE, tokens.access_token, cookieOptions(accessCookieTtl));
  store.set(REFRESH_COOKIE, refreshToken, cookieOptions(REFRESH_COOKIE_TTL_SECONDS));
}

export function setCsrfCookie(store: CookieStore, token: string): void {
  store.set(CSRF_COOKIE, token, { ...cookieOptions(REFRESH_COOKIE_TTL_SECONDS), httpOnly: false });
}

export function clearSessionCookies(store: CookieStore): void {
  for (const name of [ACCESS_COOKIE, REFRESH_COOKIE, CSRF_COOKIE]) {
    store.set(name, "", { ...cookieOptions(0), expires: new Date(0) });
  }
}

export function clearOAuthTransactionCookies(store: CookieStore): void {
  for (const name of transactionCookieNames) {
    store.set(name, "", { ...cookieOptions(0, OAUTH_TRANSACTION_COOKIE_PATH), expires: new Date(0) });
  }
}

/** Clear both cookie groups only after explicit sign-out has passed CSRF/Origin validation. */
export function clearAuthCookies(store: CookieStore): void {
  clearSessionCookies(store);
  clearOAuthTransactionCookies(store);
}

export async function clearSessionAfterValidatedSignOut(input: {
  store: CookieStore;
  origin: string | null;
  expectedOrigin: string;
  csrfCookie: string | undefined;
  csrfHeader: string | null;
  revokeRefreshToken: () => Promise<void>;
}): Promise<boolean> {
  if (input.origin !== input.expectedOrigin || !tokensMatch(input.csrfCookie, input.csrfHeader)) return false;
  try {
    await input.revokeRefreshToken();
  } catch {
    // Revocation is best effort; a validated explicit sign-out still clears local credentials.
  } finally {
    clearAuthCookies(input.store);
  }
  return true;
}

export function cookieOptions(maxAge: number, path = "/") {
  return { httpOnly: true, secure: true, sameSite: "lax" as const, path, maxAge };
}

export function readOAuthTransactionCookies(store: CookieStore): OAuthTransactionCookies {
  return {
    state: store.get(transactionCookieNames[0])?.value,
    nonce: store.get(transactionCookieNames[1])?.value,
    verifier: store.get(transactionCookieNames[2])?.value,
  };
}

function tokensMatch(cookie: string | undefined, header: string | null): boolean {
  if (!cookie || !header || cookie.length > 3600 || header.length > 3600) return false;
  let difference = cookie.length ^ header.length;
  const length = Math.max(cookie.length, header.length);
  for (let index = 0; index < length; index += 1) {
    difference |= (cookie.charCodeAt(index % cookie.length) || 0) ^ (header.charCodeAt(index % header.length) || 0);
  }
  return difference === 0;
}

async function refreshOnce(refreshToken: string, refresh: () => Promise<SessionTokenResponse>): Promise<SessionTokenResponse> {
  const key = createHash("sha256").update(refreshToken).digest("hex");
  const pending = refreshesInFlight.get(key);
  if (pending) return pending;

  const request = Promise.resolve().then(refresh);
  refreshesInFlight.set(key, request);
  try {
    return await request;
  } finally {
    if (refreshesInFlight.get(key) === request) refreshesInFlight.delete(key);
  }
}
