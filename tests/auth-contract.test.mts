import assert from "node:assert/strict";
import test from "node:test";
import { createApiClient } from "../src/lib/api/client.ts";
import { isApiErrorBody, toApiErrorBody, UshmaError } from "../src/lib/errors.ts";
import { requireOrganizationApproval, requireResourceOwner, requireRoles, resolveAuthenticationContext } from "../src/lib/auth/trusted-identity.ts";
import { ACCESS_COOKIE, CSRF_COOKIE, REFRESH_COOKIE, isValidCsrfRequest, readSessionTokens } from "../src/lib/auth/session-contract.ts";
import {
  clearSessionAfterValidatedSignOut, readOAuthTransactionCookies, refreshSessionAccessToken,
  type CookieStore,
} from "../src/lib/auth/session-runtime.ts";
import { completeOAuthCallback } from "../src/lib/auth/oauth-callback.ts";
import { loadOAuthSettings, validateCognitoMetadata } from "../src/lib/auth/oauth-settings.ts";
import { MAX_JSON_API_BODY_BYTES, readBoundedRequestBody, RequestBodyTooLargeError } from "../src/lib/api/request-body.ts";
import { validateDeliveryStatusTransition, validateIdempotencyKey, validateProofFinalizeRequest, validateProofUploadRequest, validateReceiptConfirmationRequest } from "../src/lib/validations/workflows.ts";
import type { User } from "../src/types/domain.ts";

const user: User = {
  id: "cognito-sub-1", name: "Asha", email: "asha@example.test", role: "VOLUNTEER", accountStatus: "ACTIVE",
  organizationApprovalStatus: "APPROVED", createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z", version: 1,
};

test("API errors use the flat architecture envelope and preserve safe details", () => {
  const body = toApiErrorBody(new UshmaError("VALIDATION_ERROR", "Invalid request.", "req-1", { quantity: ["Must be positive."] }), "req-1");
  assert.deepEqual(body, { code: "VALIDATION_ERROR", message: "Invalid request.", requestId: "req-1", details: { quantity: ["Must be positive."] } });
  assert.equal(isApiErrorBody(body), true);
  assert.equal(isApiErrorBody({ error: { code: "VALIDATION_ERROR", message: "old nested shape" }, requestId: "req-1" }), false);
});

test("browser API client sends same-origin BFF requests and parses flat errors", async () => {
  const originalFetch = globalThis.fetch;
  let requestUrl = "";
  let requestHeaders = new Headers();
  globalThis.fetch = async (input, init) => {
    requestUrl = String(input);
    requestHeaders = new Headers(init?.headers);
    return new Response(JSON.stringify({ code: "AUTHENTICATION_REQUIRED", message: "Sign in.", requestId: "req-unauth" }), { status: 401, headers: { "content-type": "application/json" } });
  };
  try {
    await assert.rejects(createApiClient().request("/users/me"), (error: unknown) => {
      assert.equal((error as Error).message, "Sign in.");
      assert.equal((error as { status: number }).status, 401);
      assert.equal((error as { requestId: string }).requestId, "req-unauth");
      return true;
    });
    assert.equal(requestUrl, "/api/backend/users/me");
    assert.equal(requestHeaders.has("authorization"), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("identity requires verified access-token claims and loads role from the active profile", async () => {
  let lookedUp = "";
  const users = { findById: async (id: string) => { lookedUp = id; return user; } };
  const actor = await resolveAuthenticationContext({ token_use: "access", sub: "cognito-sub-1", role: "ADMIN", ownerId: "spoofed" }, "req-2", users);
  assert.equal(lookedUp, "cognito-sub-1");
  assert.equal(actor.userId, user.id);
  assert.equal(actor.role, "VOLUNTEER");
  assert.equal(actor.requestId, "req-2");
  await assert.rejects(resolveAuthenticationContext({ token_use: "id", sub: user.id }, "req-3", users), { code: "AUTHENTICATION_REQUIRED" });
  await assert.rejects(resolveAuthenticationContext({ token_use: "access" }, "req-4", users), { code: "AUTHENTICATION_REQUIRED" });
  await assert.rejects(resolveAuthenticationContext({ token_use: "access", sub: "missing" }, "req-5", { findById: async () => null }), { code: "PERMISSION_DENIED" });
  await assert.rejects(resolveAuthenticationContext({ token_use: "access", sub: user.id }, "req-6", { findById: async () => ({ ...user, accountStatus: "PENDING" }) }), { code: "PERMISSION_DENIED" });
  await assert.rejects(resolveAuthenticationContext({ token_use: "access", sub: "other" }, "req-7", { findById: async () => user }), { code: "PERMISSION_DENIED" });
});

test("role, approval and ownership helpers fail closed and require explicit organization policy", async () => {
  const actor = await resolveAuthenticationContext({ token_use: "access", sub: user.id }, "req-authz", { findById: async () => user });
  requireRoles(actor, ["VOLUNTEER"]);
  requireResourceOwner(actor, user.id);
  assert.throws(() => requireRoles(actor, ["SHELTER"]), { code: "PERMISSION_DENIED" });
  assert.throws(() => requireResourceOwner(actor, "another-owner"), { code: "PERMISSION_DENIED" });
  assert.throws(() => requireOrganizationApproval(actor, {}), { code: "INTERNAL_ERROR" });
  requireOrganizationApproval(actor, { VOLUNTEER: true, SHELTER: true });
  const pending = { ...actor, organizationApprovalStatus: "PENDING" as const };
  assert.throws(() => requireOrganizationApproval(pending, { VOLUNTEER: true, SHELTER: true }), { code: "PERMISSION_DENIED" });
  const admin = { ...actor, role: "ADMIN" as const };
  assert.throws(() => requireRoles(admin, ["ADMIN"]), { code: "PERMISSION_DENIED" });
  requireRoles({ ...admin, cognitoGroups: ["ADMINS"] }, ["ADMIN"]);
});

test("invalid session cookies and unauthorized state-changing requests are rejected", () => {
  assert.equal(ACCESS_COOKIE, "ushma_access");
  assert.equal(REFRESH_COOKIE, "ushma_refresh");
  assert.equal(CSRF_COOKIE, "ushma_csrf");
  assert.deepEqual(readSessionTokens("a.b.c", "opaque-refresh"), { accessToken: "a.b.c", refreshToken: "opaque-refresh" });
  assert.equal(readSessionTokens("not-a-jwt", "opaque-refresh"), null);
  assert.deepEqual(readSessionTokens("a.b.c", "x".repeat(4000)), { accessToken: "a.b.c" });
  assert.equal(isValidCsrfRequest({ origin: "https://evil.example", expectedOrigin: "https://ushma.example", cookieToken: "csrf", headerToken: "csrf" }), false);
  assert.equal(isValidCsrfRequest({ origin: "https://ushma.example", expectedOrigin: "https://ushma.example", cookieToken: "csrf-cookie", headerToken: "csrf-header" }), false);
  assert.equal(isValidCsrfRequest({ origin: "https://ushma.example", expectedOrigin: "https://ushma.example", cookieToken: "csrf", headerToken: "csrf" }), true);
});

test("API validators bind delivery version to If-Match and never accept client S3 keys", () => {
  assert.deepEqual(validateDeliveryStatusTransition({ status: "IN_TRANSIT" }, "delivery-1", "4"), { ok: true, value: { deliveryId: "delivery-1", status: "IN_TRANSIT", expectedVersion: 4 } });
  assert.equal(validateDeliveryStatusTransition({ status: "CONFIRMED" }, "delivery-1", "4").ok, false);
  assert.equal(validateDeliveryStatusTransition({ status: "IN_TRANSIT", expectedVersion: 4 }, "delivery-1", "4").ok, false);
  assert.deepEqual(validateReceiptConfirmationRequest({}, "reservation-1", "5"), { ok: true, value: { deliveryId: "reservation-1", expectedVersion: 5 } });
  assert.equal(validateIdempotencyKey("claim-123").ok, true);
  assert.equal(validateIdempotencyKey(" ").ok, false);
  assert.equal(validateProofUploadRequest({ fileName: "proof.jpg", contentType: "image/jpeg", sizeBytes: 100 }, "reservation-1").ok, true);
  assert.deepEqual(validateProofFinalizeRequest({ uploadId: "upload-opaque-1" }, "reservation-1"), { ok: true, value: { deliveryId: "reservation-1", uploadId: "upload-opaque-1" } });
  assert.equal(validateProofFinalizeRequest({ uploadId: "upload-opaque-1", proofObjectKey: "proof/x/y" }, "reservation-1").ok, false);
});

class MemoryCookies implements CookieStore {
  values = new Map<string, string>();
  writes: string[] = [];
  get(name: string) { const value = this.values.get(name); return value === undefined ? undefined : { value }; }
  set(name: string, value: string) { this.values.set(name, value); this.writes.push(name); }
}

const oauthTransaction = { state: "state-valid", nonce: "nonce-valid", verifier: "pkce-verifier" };
const callbackRequest = "https://ushma.example/api/auth/callback/cognito?code=one-use-code&state=state-valid";

test("failed cross-site callback consumes only transaction cookies and preserves authenticated session", async () => {
  const store = new MemoryCookies();
  store.values.set(ACCESS_COOKIE, "header.payload.signature");
  store.values.set(REFRESH_COOKIE, "refresh-secret");
  store.values.set(CSRF_COOKIE, "csrf-secret");
  const success = await completeOAuthCallback({
    store, transaction: oauthTransaction, requestUrl: callbackRequest, redirectUri: "https://ushma.example/api/auth/callback/cognito",
    exchange: async () => { throw new Error("provider rejected callback"); }, replaceSession: () => assert.fail("failed callback replaced session"),
  });
  assert.equal(success, false);
  assert.equal(store.values.get(ACCESS_COOKIE), "header.payload.signature");
  assert.equal(store.values.get(REFRESH_COOKIE), "refresh-secret");
  assert.equal(store.values.get(CSRF_COOKIE), "csrf-secret");
  assert.deepEqual(store.writes, ["ushma_oauth_state", "ushma_oauth_nonce", "ushma_oauth_verifier"]);
});

test("OAuth state mismatch and replay never exchange or replace the session", async () => {
  const store = new MemoryCookies();
  let exchanges = 0;
  const input = {
    store, transaction: oauthTransaction, requestUrl: callbackRequest.replace("state-valid", "state-attacker"),
    redirectUri: "https://ushma.example/api/auth/callback/cognito",
    exchange: async () => { exchanges += 1; return { access_token: "a.b.c", refresh_token: "refresh", expires_in: 900 }; },
    replaceSession: () => assert.fail("invalid callback replaced session"),
  };
  assert.equal(await completeOAuthCallback(input), false);
  assert.equal(await completeOAuthCallback({ ...input, requestUrl: callbackRequest, transaction: readOAuthTransactionCookies(store) }), false);
  assert.equal(exchanges, 0);
});

test("OAuth nonce and PKCE exchange failures fail closed", async () => {
  for (const failure of ["nonce mismatch", "PKCE verifier rejected"]) {
    const store = new MemoryCookies();
    let replaced = false;
    const result = await completeOAuthCallback({
      store, transaction: oauthTransaction, requestUrl: callbackRequest, redirectUri: "https://ushma.example/api/auth/callback/cognito",
      exchange: async (_url, checks) => {
        assert.equal(checks.expectedNonce, "nonce-valid");
        assert.equal(checks.pkceCodeVerifier, "pkce-verifier");
        throw new Error(failure);
      },
      replaceSession: () => { replaced = true; },
    });
    assert.equal(result, false);
    assert.equal(replaced, false);
  }
});

function signedLikeToken(exp: number): string {
  return `e30.${Buffer.from(JSON.stringify({ exp })).toString("base64url")}.signature`;
}

test("expired sessions refresh before expiry and refresh failure clears credentials", async () => {
  const store = new MemoryCookies();
  store.values.set(ACCESS_COOKIE, signedLikeToken(1060));
  store.values.set(REFRESH_COOKIE, "refresh-secret");
  let refreshes = 0;
  const refreshed = await refreshSessionAccessToken(store, async () => {
    refreshes += 1;
    return { access_token: signedLikeToken(2000), refresh_token: "rotated", expires_in: 900 };
  }, 1_000_000);
  assert.equal(refreshed, signedLikeToken(2000));
  assert.equal(refreshes, 1);
  assert.equal(store.values.get(REFRESH_COOKIE), "rotated");

  const failed = new MemoryCookies();
  failed.values.set(ACCESS_COOKIE, signedLikeToken(1000));
  failed.values.set(REFRESH_COOKIE, "refresh-secret");
  assert.equal(await refreshSessionAccessToken(failed, async () => { throw new Error("refresh denied"); }, 2_000_000), null);
  assert.equal(failed.values.get(ACCESS_COOKIE), "");
  assert.equal(failed.values.get(REFRESH_COOKIE), "");
  assert.equal(failed.values.get(CSRF_COOKIE), "");
});

test("invalid and expired session credentials fail closed", async () => {
  const invalid = new MemoryCookies();
  invalid.values.set(ACCESS_COOKIE, "not-a-token");
  invalid.values.set(REFRESH_COOKIE, "refresh");
  assert.equal(await refreshSessionAccessToken(invalid, async () => assert.fail("invalid session refreshed")), null);
  assert.equal(invalid.values.get(ACCESS_COOKIE), "");
  const expired = new MemoryCookies();
  expired.values.set(ACCESS_COOKIE, signedLikeToken(900));
  assert.equal(await refreshSessionAccessToken(expired, async () => assert.fail("missing refresh token used"), 1_000_000), null);
  assert.equal(expired.values.get(ACCESS_COOKIE), "");
});

test("validated explicit sign-out clears all session and transaction cookies", async () => {
  const store = new MemoryCookies();
  for (const name of [ACCESS_COOKIE, REFRESH_COOKIE, CSRF_COOKIE, "ushma_oauth_state", "ushma_oauth_nonce", "ushma_oauth_verifier"]) store.values.set(name, "present");
  let revoked = false;
  const cleared = await clearSessionAfterValidatedSignOut({
    store, origin: "https://ushma.example", expectedOrigin: "https://ushma.example", csrfCookie: "csrf", csrfHeader: "csrf",
    revokeRefreshToken: async () => { revoked = true; },
  });
  assert.equal(cleared, true);
  assert.equal(revoked, true);
  for (const name of [ACCESS_COOKIE, REFRESH_COOKIE, CSRF_COOKIE, "ushma_oauth_state", "ushma_oauth_nonce", "ushma_oauth_verifier"]) assert.equal(store.values.get(name), "");
  const untouched = new MemoryCookies();
  untouched.values.set(ACCESS_COOKIE, "still-authenticated");
  assert.equal(await clearSessionAfterValidatedSignOut({
    store: untouched, origin: "https://evil.example", expectedOrigin: "https://ushma.example", csrfCookie: "csrf", csrfHeader: "csrf",
    revokeRefreshToken: async () => assert.fail("invalid sign-out revoked token"),
  }), false);
  assert.equal(untouched.values.get(ACCESS_COOKIE), "still-authenticated");
});

const validOAuthEnv = {
  USHMA_COGNITO_ISSUER: "https://cognito-idp.ap-south-1.amazonaws.com/ap-south-1_Abc123",
  USHMA_COGNITO_CLIENT_ID: "client", USHMA_COGNITO_CLIENT_SECRET: "secret",
  USHMA_COGNITO_REDIRECT_URI: "https://ushma.example/api/auth/callback/cognito",
  USHMA_COGNITO_HOSTED_UI_ORIGIN: "https://ushma.auth.ap-south-1.amazoncognito.com",
  USHMA_COGNITO_LOGOUT_URI: "https://ushma.example/", USHMA_APP_ORIGIN: "https://ushma.example",
  USHMA_API_BASE_URL: "https://abc123.execute-api.ap-south-1.amazonaws.com",
};

test("OAuth settings reject unexpected pool, hosted UI, and API destinations", () => {
  const settings = loadOAuthSettings(validOAuthEnv);
  assert.throws(() => loadOAuthSettings({ ...validOAuthEnv, USHMA_COGNITO_ISSUER: "https://cognito-idp.us-east-1.amazonaws.com/us-east-1_other" }), /Mumbai Cognito/);
  assert.throws(() => loadOAuthSettings({ ...validOAuthEnv, USHMA_API_BASE_URL: "https://attacker.example/api" }), /API Gateway endpoint/);
  assert.throws(() => loadOAuthSettings({ ...validOAuthEnv, USHMA_API_BASE_URL: "https://attacker.example", USHMA_API_CUSTOM_DOMAIN: "api.ushma.example" }), /allowlist/);
  assert.throws(() => validateCognitoMetadata(settings, { issuer: settings.issuer.href, authorization_endpoint: "https://evil.example/oauth2/authorize" }, true), /managed-login origin/);
  assert.throws(() => validateCognitoMetadata(settings, { issuer: "https://wrong.example", authorization_endpoint: "https://ushma.auth.ap-south-1.amazoncognito.com/oauth2/authorize" }, true), /discovery issuer/);
});

test("BFF body reader rejects oversized requests before full buffering", async () => {
  let pulls = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) { pulls += 1; controller.enqueue(new Uint8Array(MAX_JSON_API_BODY_BYTES + 1)); controller.close(); },
  });
  const request = new Request("https://ushma.example/api/backend/donations", { method: "POST", body, duplex: "half" } as RequestInit);
  await assert.rejects(readBoundedRequestBody(request), RequestBodyTooLargeError);
  assert.equal(pulls, 1);
  const declared = new Request("https://ushma.example/api/backend/donations", { method: "POST", headers: { "content-length": String(MAX_JSON_API_BODY_BYTES + 1) }, body: "" });
  await assert.rejects(readBoundedRequestBody(declared), RequestBodyTooLargeError);
});
