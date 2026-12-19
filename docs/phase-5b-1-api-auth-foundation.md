# Phase 5B.1: API and trusted identity foundation

This milestone establishes contracts and authentication boundaries only. The domain dashboards remain on `DemoWorkspaceProvider`; no Lambda business handler, DynamoDB repository, or workflow is implemented. No AWS resource was deployed.

## API contracts

- Errors use the Phase 3B flat envelope: `{ code, message, requestId, details? }`. Error codes cover the documented 400, 401, 403, 404, 409, 429, and 500 classes. Successful API responses retain each route's documented resource shape.
- Browser code calls same-origin `/api/backend/...`. The BFF adds the access token from its HttpOnly cookie; the browser API client has no access-token source and does not read the access token.
- `GET /assignments` is typed as a page of safe assignment summaries: selected shelter request fields plus an `InventoryMatch` whose pickup location omits private handoff instructions. A summary does not create a reservation. `POST /reservations` remains `{ requestId, inventoryId, quantity }` plus `Idempotency-Key`.
- `GET /deliveries` is typed as a caller-authorized delivery page to match the volunteer and shelter screen read contract.
- Delivery PATCH uses `{ status }`, delivery ID from the path, decimal `If-Match` version header, and `Idempotency-Key`. Receipt confirmation keeps an empty body and key; it sends the version in `If-Match` for transaction preconditions.
- Proof upload uses `POST /deliveries/{id}/proof-upload` with file metadata and `Idempotency-Key`; response is `{ uploadUrl, fields, uploadId, expiresAt }` for a presigned POST form. Finalize sends only `{ uploadId }` with an idempotency key. Authorized proof reads use `GET /deliveries/{id}/proof` and return a short-lived URL. The browser never submits an S3 object key.
- AWS persistence uses the canonical delivery identity `deliveryId === reservationId`; the persisted proof field is `proofObjectKey`. Existing demo-generated IDs and behavior are not changed.
- The HTTP API, JWT authorizer configuration, and scoped Lambda foundations are synthesized, but **no API routes are integrated**. Route integration stays disabled until the shared Lambda authorization wrapper below is implemented and tested. Placeholder handlers are not authorization-ready.

The API adapter aligns endpoint types and headers, but there is no running API backend yet. Assignment summary projection fields beyond the safe fields listed in the service type can be refined with the future Lambda response schema.

## Cognito and BFF foundation

Next.js Route Handlers are under `src/app/api/auth/`:

- `GET /api/auth/sign-in` discovers the configured Cognito OIDC issuer and begins authorization code + S256 PKCE with `state` and `nonce`.
- `GET /api/auth/callback/cognito` consumes one-time, short-lived HttpOnly transaction cookies, validates the authorization response with `openid-client@6.9.1`, and stores only access and refresh tokens. The ID token is not retained. This path matches the CDK callback example.
- `GET /api/auth/session` reports only whether a BFF session is available; it does not return roles or token claims.
- `POST /api/auth/sign-out` requires same-origin and double-submit CSRF checks, revokes the refresh token where possible, clears local cookies, and returns the Cognito logout URL.
- `src/app/api/backend/[...path]/route.ts` forwards only an allow-listed API path, selected request headers, and the server-held access token. It checks Origin and CSRF on writes and never forwards browser Authorization or Cookie headers.

Cookies are host-only, `Secure`, `HttpOnly` for access/refresh, `SameSite=Lax`, with bounded token sizes and lifetimes. OAuth callback failures clear only state/nonce/PKCE transaction cookies; session cookies are preserved. Explicit sign-out clears both groups only after exact-Origin and double-submit CSRF validation. The CSRF cookie is readable by same-origin JavaScript and must match `X-CSRF-Token`. Access-token `exp` is decoded only as an untrusted refresh scheduling hint (refresh begins 60 seconds before expiry); identity and token validity are established only by API Gateway's JWT authorizer. Refresh requests are coalesced within one Next.js process. The BFF accepts at most 64 KiB per request body and reads incrementally; proof bytes continue to upload directly to S3.

The API base URL must be a Mumbai `execute-api` endpoint or exactly match the optional `USHMA_API_CUSTOM_DOMAIN` host allowlist. Cognito discovery issuer must equal the configured Mumbai pool issuer, and its authorization endpoint origin must equal `USHMA_COGNITO_HOSTED_UI_ORIGIN`. No request field controls the upstream destination.

The current Lambda placeholder checks that API Gateway supplied `token_use=access` and a nonempty `sub`, then returns an unavailable response. It does **not** load a Users profile or enforce role, approval, or ownership. `resolveAuthenticationContext` and its helpers exist in `src/lib/auth/trusted-identity.ts`, but they are not wired into Lambda. No API routes are currently integrated.

### Required shared Lambda authorization-wrapper contract for Phase 5B.2

Every future route handler must be attached only through one shared wrapper that:

1. Reads identity exclusively from API Gateway HTTP API v2 `requestContext.authorizer.jwt.claims`; it requires `token_use === "access"` and a nonempty `sub`, and propagates API Gateway's request ID. It never decodes browser headers/cookies or accepts body/query/path `sub`, role, owner ID, or groups as identity.
2. Loads the authoritative Users record by the verified Cognito `sub` through the Users repository. Missing profile, mismatched stored Cognito subject, malformed profile, lookup error, or any account status other than `ACTIVE` fails closed before handler execution.
3. Builds `AuthenticationContext` from that active profile. Role checks use the persisted profile role; ADMIN additionally requires the API Gateway verified `cognito:groups` claim to include `ADMINS`. Organization approval is checked using an explicit per-operation policy. The shelter/volunteer approval policy remains unresolved and must be approved before affected routes are implemented.
4. Loads the target resource through the repository before authorization and checks its persisted owner/participant IDs against the profile-derived actor. Client-supplied owner IDs never select the authorization subject. For assignment/reservation/delivery mutations, the workflow service receives only the trusted actor plus validated operation input.
5. Runs role, approval, and resource authorization before invoking business code; maps expected failures to the standard error envelope; fails closed on unexpected errors; and emits no token, secret, or sensitive claim values in logs/responses.
6. Is covered by Lambda tests for missing/invalid claims, absent/inactive profile, every role and approval boundary, ownership mismatch, repository failure, and successful authorized invocation. Only after those checks pass may CDK integrate routes, each with its JWT authorizer and required scope.

## Server environment

Set these only in the Next.js server environment after Cognito/API provisioning; never prefix them with `NEXT_PUBLIC_`:

| Variable | Purpose |
|---|---|
| `USHMA_COGNITO_ISSUER` | Mumbai User Pool issuer URL |
| `USHMA_COGNITO_CLIENT_ID` | Confidential web app client ID |
| `USHMA_COGNITO_CLIENT_SECRET` | Confidential app client secret |
| `USHMA_COGNITO_REDIRECT_URI` | Exact registered callback URL |
| `USHMA_COGNITO_HOSTED_UI_ORIGIN` | Cognito managed-login origin for logout |
| `USHMA_COGNITO_LOGOUT_URI` | Exact registered logout return URL |
| `USHMA_APP_ORIGIN` | Public app origin used for Origin validation and redirects |
| `USHMA_API_BASE_URL` | API Gateway HTTPS base URL |
| `USHMA_API_CUSTOM_DOMAIN` | Optional exact hostname allowlist for an approved API custom domain |

The example environment file leaves all values empty. Local demo/dashboard routes do not need them; auth/API routes return unavailable errors until configured.

## Decisions still requiring approval

- Whether shelter accounts require approval before reads and/or writes, and whether volunteer accounts require approval before assignment listing, claiming, or delivery actions. The helper requires an explicit policy input and fails if a policy is missing; no approval policy is selected here.
- Proof restrictions: allowed MIME types/extensions, maximum bytes, maximum proof count per delivery, retention period, and any checksum/signature rules. The contract does not set those operational limits; the upload/finalize handlers must not issue or link objects until they are approved and implemented.
- Exact Cognito hosted UI/custom domain, production callback/logout URLs, and app origin are environment/deployment inputs, not guessed values.

## Local checks and deployment prerequisites

Run from the repository root:

```powershell
npm run lint
npx tsc --noEmit
npm test
npm run build
```

Before deployment, provision/configure Cognito, API Gateway and domain URLs through the approved CDK process; supply the server-only environment variables; implement the profile bootstrap and API handlers; define the approval and proof policies above; and review AWS account access, cost, and operational controls. No deployment or bootstrap was run for this milestone.
