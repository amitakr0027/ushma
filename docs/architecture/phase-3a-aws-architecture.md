# USHMA Phase 3A — AWS Architecture Audit

> **Superseded for implementation:** Phase 3B finalizes the selected Amplify Gen 3 hosting approach and the Cognito/API Gateway/DynamoDB architecture. Use [phase-3b-final-aws-architecture.md](./phase-3b-final-aws-architecture.md) as the current plan. This file remains as the Phase 3A audit record.

**Status:** design only. No AWS resources, deployments, credentials, or cloud configuration were created by this audit.  
**Target region:** `ap-south-1` (Mumbai). Recheck availability and prices for every selected feature before implementation.

## 1. Executive design

Keep the current Next.js application and its public landing page. Preserve the existing `AuthProvider`, `UshmaService`, and `WorkspaceStore` boundaries, then connect them to production adapters only after the auth and API contracts are agreed. Keep `DemoWorkspaceProvider` as an explicitly named preview adapter and never use it as the production data source.

For the stated REST API Gateway + Lambda + DynamoDB design, use:

- **Amazon Cognito User Pools** for registration, sign-in, account recovery, and JWT issuance.
- **API Gateway HTTP API** for the public HTTPS REST surface and a JWT authorizer.
- **AWS Lambda** for server-side validation, role checks, ownership checks, matching, and workflow state transitions.
- **Amazon DynamoDB** for durable domain records and conditional/transactional writes.
- **Amazon S3** for private delivery proof images, with short-lived signed uploads.
- **Amplify Gen 2** as an infrastructure-as-code framework for Cognito and S3, Lambda definitions, and custom CDK-defined API Gateway and DynamoDB resources. Do not add an Amplify Data/AppSync model for the same records while also owning DynamoDB/API Gateway directly.
- **Amplify Hosting** only if its current Next.js runtime supports this app version and the chosen Amplify generation. Otherwise use a separately supported Next.js host; keep the API and data design independent of hosting.

There is a material compatibility decision before implementation: this repository pins Next.js `16.5.3`, while current Amplify Gen 2 Next.js SSR documentation says Amplify JS v6 supports Next.js `>=13.5.0 <16.0.0`. Do not install the Amplify Next adapter against this project until AWS documents/supports Next 16 or the project deliberately chooses a compatible Next version or a different Cognito client integration. Current Amplify documentation also recommends Gen 3 for new web apps. Gen 3 is a separate managed backend/pricing model and does not automatically satisfy the requested API Gateway REST + Lambda + DynamoDB design; compare it against the requirement before selecting it.

## 2. Repository audit

### Existing structure and boundaries

- App Router routes exist for `/`, `/login`, `/register`, `/dashboard` and each role dashboard. The root landing page and styles are separate from authenticated-workspace preview routes.
- `src/lib/auth/auth-provider.ts` defines a Cognito-shaped `AuthProvider`; there is no implementation. The auth form explicitly states that login and registration do not create accounts, send credentials, or create a session.
- `src/lib/services/contracts.ts` defines typed application operations. `src/lib/services/api-ushma-service.ts` is a future REST adapter using `src/lib/api/client.ts`; dashboard screens currently do not use it.
- `src/components/demo/DemoWorkspaceProvider.tsx` supplies all dashboard actions and data through browser React state. Reloading resets it. `src/lib/demo-data.ts` and admin totals are illustrative. There is no `localStorage`/`sessionStorage` persistence or production auth claim.
- Dashboard route layout wraps every role route in the demo provider. `AppShell` derives the displayed workspace and navigation from the URL path; it is presentation only and does not authorize access. The app README documents open preview routes and this limitation.
- Domain records are in `src/types/domain.ts`; current validation in `src/lib/validations/workflows.ts` is useful for UI feedback but is not a server-side security boundary.
- No AWS SDK, Amplify, Cognito, database, schema-validation, or cloud infrastructure packages/configuration are present. `.env.example` contains only empty public Cognito and API URL placeholders.
- App Router `page.tsx` files are server components by default and mostly hand off to client components for interactive forms, state, and navigation. The current client boundaries are consistent with those interactions; keep AWS SDK credentials, authorization decisions, and database access out of these components. The future `api-ushma-service.ts` is not currently used by the dashboards.
- No obvious duplicate production API service or incorrect alias import was found in the inspected source. The service contract, API adapter, and demo workspace are separate responsibilities; their names should stay explicit so the unused future adapter is not mistaken for an active production integration.

### Findings to carry into implementation

1. **Endpoint drift:** `api-ushma-service.ts` uses `/requests`, `/requests/{id}/reservations`, `/deliveries/{id}/status`, and `/deliveries/proof-upload`; this differs from the Phase 3A canonical paths. Align service contracts and server routes together. The current contract also lacks idempotency and optimistic concurrency inputs.
2. **No production auth boundary:** all routes are preview routes. The role in the URL, dashboard navigation, form role selector, and UI visibility must never be used as proof of permission.
3. **Workflow model is demo-shaped:** `ShelterRequest.matchedInventoryId` supports one inventory match only; real fulfillment can combine multiple inventory lots. `Donation` and `Inventory` represent related but separately changing quantities, so their lifecycle and source of truth must be fixed in backend transactions.
4. **No stable production identity/version fields:** current types use generic string IDs and omit `version`, `updatedAt`, idempotency, organization membership/approval, pagination cursors, and API error types.
5. **Client transport only:** `createApiClient` is intentionally a browser fetch wrapper. It does not verify JWTs, implement API authorization, retry, timeout, or server-side token handling. Its `NEXT_PUBLIC_API_URL` is public configuration, not a secret.
6. **Matching is deliberately simplistic:** demo matching uses item category and available quantity, without eligibility, location, expiry, urgency fairness, or concurrent consistency. Production matching must be server-side and explainable.
7. **Role provisioning needs a policy:** registration currently offers DONOR, SHELTER, and VOLUNTEER. Shelter and volunteer access should be pending/verified as appropriate; users must not self-assign ADMIN.
8. **No security vulnerability from browser persistence was found:** the demo is memory-only. Future bearer-token handling and sensitive pickup locations need a reviewed session/privacy design.

The current architecture has one API service implementation and one demo workspace implementation; they serve distinct purposes. There is no duplicate AWS service adapter today. Keep the demo and production adapters separate, and avoid a second competing API client when production work starts.

## 3. Target runtime and service ownership

```mermaid
flowchart LR
  Browser[Next.js App Router] -->|Cognito sign-in| Cognito[Amazon Cognito User Pool]
  Browser -->|Bearer access token, HTTPS| APIGW[API Gateway HTTP API\nJWT authorizer]
  APIGW --> Lambda[Lambda route handlers\nvalidation + authorization]
  Lambda --> DB[(DynamoDB tables)]
  Lambda -->|presigned PUT / verify| S3[(Private S3 proof bucket)]
  Browser -->|short-lived signed upload| S3
  Hosting[Amplify Hosting or supported Next host] --> Browser
```

| Service | Responsibility | Infrastructure ownership |
|---|---|---|
| Cognito User Pool | Credentials, verification, sign-in, recovery, access tokens | Amplify Gen 2 `defineAuth` is suitable; role/group assignment needs a controlled backend/admin path. |
| Lambda | Route business logic and policy enforcement | Amplify Gen 2 `defineFunction` can package functions; ensure the API handler and shared code are testable. |
| API Gateway HTTP API | REST routes, JWT verification, CORS, throttles | Add with CDK in the Amplify Gen 2 backend (or a separately versioned CDK stack). HTTP API avoids REST API features not required here. |
| DynamoDB | Domain persistence and atomic workflow transitions | Define tables, GSIs, TTL, PITR, encryption, and alarms as explicit CDK resources. Do not use Amplify Data/AppSync for the same domain unless the API decision changes. |
| S3 | Proof-image objects | Amplify Gen 2 Storage can define the bucket; for strict server-issued presigned uploads, private bucket and IAM can also be defined through CDK. Grant only the upload/verification Lambda the required prefixes/actions. |
| Hosting | Next.js rendering, static assets, TLS/domain, build pipeline | Amplify Hosting can be considered independently. Verify current Next 16 App Router/SSR support for the chosen hosting mode and Amplify SDK. |

Amplify Gen 2 is CDK-backed and can own generated and custom resources, but the team should keep one infrastructure definition for each resource. A custom REST API Gateway does not require creating an Amplify Data GraphQL API. Do not hand-edit deployed resources outside that source of truth.

**Next 16 gate:** Gen 2’s published Next.js SSR adapter support is currently below Next 16. Resolve this before choosing the auth adapter. Options to evaluate are (a) wait for/verify explicit Next 16 support, (b) intentionally use an AWS-supported Next version, or (c) retain Next 16 and use a separately supported Cognito OIDC/PKCE client while calling the API with access tokens. Do not silently downgrade packages. The server-side Amplify HttpOnly-cookie flow is documented as experimental; if selected, review its threat model and current support first.

## 4. DynamoDB data model and access patterns

Start with separate tables for the six domain aggregates. This matches the current domain model, makes ownership and lifecycle fields easy to inspect, and still allows DynamoDB transactions across tables in the same account and Region. Each base table uses one partition key because each item is one independently updated aggregate; it deliberately has no base-table sort key. Sorted collections use the GSI partition and sort keys listed below. If the product needs a durable per-entity event log, add a separate event table with `PK=<entityType>#<entityId>` and `SK=<timestamp>#<eventId>` rather than appending unbounded history to an aggregate. Use on-demand capacity initially unless measured, steady traffic justifies provisioned capacity. All tables use encryption at rest, point-in-time recovery where required, deletion protection for production, and CloudFormation/CDK-managed retention policies.

| Table | Primary key | Indexes / key fields | Main access patterns |
|---|---|---|---|
| `Users` | `userId` = Cognito `sub` | GSI1: `role`, sort `createdAt#userId` | Get current profile by verified `sub`; admin-only browse users by role. Never query Cognito by email as authorization identity. |
| `Donations` | `donationId` | GSI1: `donorId`, sort `createdAt#donationId`; optional GSI2: `status#category`, sort `createdAt#donationId` | Donor history; admin operations; trace a donation to one or more inventory lots. |
| `Inventory` | `inventoryId` | GSI1: `category#serviceArea`, sort `createdAt#inventoryId` (sparse/maintained only while allocatable); GSI2 optional `donationId` | Candidate inventory by category/service area; donor/admin traceability; get and conditionally update one lot. |
| `ShelterRequests` | `requestId` | GSI1: `shelterId`, sort `createdAt#requestId`; GSI2: `status#category`, sort `urgencyRank#createdAt#requestId` | Shelter request history; open requests by category and urgency for matching/admin review. |
| `Reservations` | `reservationId` | GSI1: `volunteerId`, sort `createdAt#reservationId`; GSI2: `requestId`, sort `createdAt#reservationId`; GSI3: `inventoryId`, sort `createdAt#reservationId` | Claimed volunteer work; allocations per request; reservation history per inventory lot. |
| `Deliveries` | `deliveryId` | GSI1: `volunteerId`, sort `createdAt#deliveryId`; GSI2: `shelterId`, sort `createdAt#deliveryId`; GSI3: `reservationId` | Volunteer/shelter histories; lookup delivery for a reservation; status transition and proof reference. |

GSI partition values should be namespaced (for example `DONOR#<sub>`, `REQUEST#OPEN#<category>`, `CATEGORY#<itemType>#AREA#<serviceArea>`), and sort values should be stable, lexically sortable strings (for example `2026-12-17T10:30:00.000Z#<id>`). GSI attributes are sparse where appropriate: only available inventory has the matching index fields. Do not use a `Scan` for donor/shelter histories or for matching.

Store ISO-8601 UTC timestamps and opaque IDs generated on the server. All records include `createdAt`, `updatedAt`, `version`, and explicit owner IDs. Store normalized `serviceArea` separately from private pickup details. Do not put full street addresses in broadly queried GSIs or expose them in public inventory feeds. A location string is not a distance query: define service areas first; add a geospatial provider only if product requirements justify its data and cost.

### Entity fields

- **User:** `userId` (Cognito `sub`), `email` (verified/normalized), `displayName`, `role`, `accountStatus` (`PENDING|ACTIVE|SUSPENDED`), optional `organizationId`, optional verified service area, timestamps/version.
- **Donation:** `donationId`, `donorId`, category, condition, `quantity`, `allocatedQuantity`, pickup service area, encrypted/private pickup instructions as needed, status, timestamps/version. Do not expose donor address to unrelated users.
- **Inventory:** `inventoryId`, `donationId`, `donorId`, category, condition, `totalQuantity`, `availableQuantity`, service area, status, timestamps/version. This is the allocation counter and source of truth; derive donation status from its lots or update both transactionally.
- **Shelter request:** `requestId`, `shelterId`, category, `requestedQuantity`, `fulfilledQuantity`, urgency, beneficiary count, service area, status, timestamps/version. Replace single `matchedInventoryId` with zero-to-many reservations.
- **Reservation:** `reservationId`, `requestId`, `inventoryId`, `volunteerId`, `quantity`, status (`CLAIMED|PICKED_UP|IN_TRANSIT|DELIVERED|CANCELLED`), timestamps/version, idempotency reference.
- **Delivery:** `deliveryId`, `reservationId`, `volunteerId`, `shelterId`, delivery status, optional private `proofObjectKey`, timestamps (`pickedUpAt`, `deliveredAt`, `confirmedAt`), version.
- **Idempotency record (support table):** PK `ACTOR#<sub>#ROUTE#<route>`, SK `<idempotencyKey>`; store request hash, response status/body reference, expiry TTL. Reject reuse of the same key with a different request hash. This table is operational support for safe retries, not a seventh business entity.

### Conditional and transactional writes

- Create donation + its initial inventory lot in one `TransactWriteItems`; condition on unused IDs and valid owner profile. If this cannot be atomic, inventory could silently differ from donated quantity.
- Create shelter request with server-selected owner and `OPEN` status; do not accept owner/status/fulfillment fields from client payload.
- Reserve with one transaction: condition inventory `availableQuantity >= requestedQuantity` and `status = AVAILABLE|PARTIALLY_RESERVED`; decrement available count and increment version; condition request remains open and unfulfilled quantity covers the allocation; increment `fulfilledQuantity`/status/version; put reservation with `attribute_not_exists(reservationId)`. Return conflict if any condition fails and refresh candidates. DynamoDB transactions are atomic, but cost roughly two underlying reads/writes per transaction item and canceled transactions still consume capacity.
- Make write endpoints idempotent with `Idempotency-Key`; persist a bounded result keyed by actor + endpoint + key and request hash. DynamoDB transaction `ClientRequestToken` has a limited 10-minute window, so it is not a durable application idempotency store.
- For delivery updates, use `version` or `If-Match` and enforce allowed transitions in Lambda. Update reservation and delivery together. Confirm receipt only if the authenticated active shelter owns the request and the delivery is `DELIVERED`; update request fulfillment/terminal status consistently.
- Release reserved inventory transactionally on cancellation/expiry only after verifying the reservation is still releasable. Consider a scheduled cleanup process only if product rules require reservation timeouts.

## 5. REST API contracts

All protected routes require `Authorization: Bearer <Cognito access token>`, JSON content type, and HTTPS. Use cursor pagination (`limit`, opaque `nextToken`), bounded page sizes, strict unknown-field rejection, and common errors: `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 FORBIDDEN`, `404 NOT_FOUND`, `409 CONFLICT`, `429 RATE_LIMITED`, `500 INTERNAL_ERROR`. Responses never include stack traces, DynamoDB keys, or private fields the caller cannot access. Write endpoints accept `Idempotency-Key`; PATCH accepts `If-Match`/expected version.

### Shared types (contract draft)

```ts
type ItemCategory = "BLANKETS" | "JACKETS" | "SWEATERS" | "OTHER";
type DonationCondition = "NEW" | "GENTLY_USED" | "GOOD";
type RequestUrgency = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
type ApiError = { code: string; message: string; requestId: string; details?: Array<{ field: string; issue: string }> };
type Page<T> = { items: T[]; nextToken: string | null };
```

### Endpoints

| Endpoint | Request | Response and rules |
|---|---|---|
| `POST /donations` | `{ itemType: ItemCategory; quantity: number; condition: DonationCondition; pickupLocation: { serviceArea: string; instructions?: string } }` | `201 { donation: Donation; inventory: InventorySummary }`. Donor only. Server sets donor, status, IDs, timestamps, and initial available quantity. Quantity is integer `1..999`; sanitize/limit strings. Store pickup instructions privately. |
| `GET /donations` | Query: `status?`, `itemType?`, `limit?`, `nextToken?` | `200 Page<DonationSummary>`. Donor sees own records; admin gets explicitly authorized filters. Never let a client pass arbitrary `donorId`. |
| `POST /shelter-requests` | `{ itemType: ItemCategory; requestedQuantity: number; urgency: RequestUrgency; beneficiaryCount: number; location: { serviceArea: string; instructions?: string } }` | `201 ShelterRequest`. Active/approved shelter only. Server sets shelter, status, fulfilled quantity, IDs, and timestamps. |
| `GET /shelter-requests` | Query: `status?`, `itemType?`, `limit?`, `nextToken?` | `200 Page<ShelterRequestSummary>`. Shelter sees own; admin may query across shelters; a volunteer receives only assignment-eligible request fields through a separate assignment query. |
| `POST /reservations` | `{ requestId: string; inventoryId: string; quantity: number }` plus `Idempotency-Key` | `201 Reservation`. Active volunteer only. Backend rechecks category/area, remaining quantities, statuses, ownership, and available units in a transaction. Never trust a client-provided volunteer ID or price/count calculation. `409` if another claim wins. |
| `POST /deliveries` | `{ reservationId: string }` plus `Idempotency-Key` | `201 Delivery`. Assigned volunteer only; create once for a valid active reservation. Response includes no object URL. |
| `PATCH /deliveries/{id}` | `{ status: "PICKED_UP" | "IN_TRANSIT" | "DELIVERED" }`, with `If-Match` version | `200 Delivery`. Assigned volunteer only; server enforces monotonic allowed transitions and timestamps. Reject backwards, skipped-invalid, and post-confirmation changes. |
| `POST /deliveries/{id}/confirm` | `{}` plus optional `If-Match` | `200 Delivery`. Owning active shelter only; delivery must be delivered. Sets confirmed/receipt timestamp, then reflects request fulfillment. |

Additional read endpoints are required to power the full screens: `GET /inventory?itemType=&serviceArea=&nextToken=`, volunteer assignment listing and `GET /deliveries` history. Add them to the API contract before wiring dashboards. Admin totals/activity need a separately authorized aggregate endpoint; do not derive global totals in browser code.

Proof-upload extension for milestone 8: `POST /deliveries/{id}/proof-upload` with `{ fileName, contentType, sizeBytes, checksum? }` returns `{ uploadUrl, objectKey, expiresAt }`; then a server confirmation/finalize step verifies object metadata and attaches the key to that delivery. The object key is generated by Lambda, never accepted verbatim from the client.

## 6. Security plan

### Authentication and sessions

- Configure Cognito User Pool email verification, recovery policy, MFA decision, password policy, app client with no client secret for browser flows, exact callback/logout URLs, and minimum token lifetime compatible with the UX. Only access tokens go to the API.
- API Gateway HTTP API JWT authorizer verifies signature/JWKS, issuer, token lifetime, client audience/client ID, and route scopes. Require access-token scopes where configured; do not accept ID tokens as API bearer tokens.
- Gateway authentication is only the first check. Lambda resolves the verified `sub` to an active `Users` record, checks role and organization state on every request, and performs per-resource ownership checks before reads/writes. Middleware/sidebar guards are UX only.
- Never let registration payloads grant ADMIN or verified organization status. Add users to an admin Cognito group only from a tightly scoped administrative process; deny admin by default and audit every privilege change. If claims/groups may lag a role change, consult the current active user record in DynamoDB.
- Decide token custody before implementation. Direct browser-to-API calls expose a bearer token to browser JavaScript and increase XSS impact; use a strict CSP, output escaping, dependency review, short sessions, and no token logging. A Next.js BFF with `HttpOnly; Secure; SameSite` cookies can reduce script access but adds CSRF/session work and must be tested against supported Next/Amplify versions. Amplify’s documented Next server-side HttpOnly sign-in is marked experimental, so do not treat it as a settled default.

### Authorization and IAM

- Use least-privilege execution roles per Lambda or small route group. Scope DynamoDB `GetItem/Query/PutItem/UpdateItem/TransactWriteItems` to exact table and index ARNs. Avoid `dynamodb:*`, broad `Scan`, and shared developer credentials.
- Give only upload-signing/verification functions required `s3:PutObject`/`GetObject` to a delivery-specific prefix; no public ACL, no bucket listing, no delete unless workflow requires it. API Gateway has no direct data permissions.
- Restrict build/deploy roles separately from runtime roles. Separate dev/staging/prod AWS accounts or environments; protect production deploy and Cognito admin actions with MFA and review.
- Route admin API access must require both trusted admin group/claim and active DB role. Test donor, shelter, volunteer, suspended, missing-profile, and forged-role cases on every admin/resource route.

### Input, transport, data, and upload controls

- Parse and validate on Lambda with a shared schema package or explicit runtime parser. Never trust TypeScript types, browser validation, client timestamps, status, owner IDs, or quantities. Validate enums, integer ranges, body size, Unicode/string limits, file metadata, and state-machine transitions.
- Enforce exact CORS origins, authorization/content headers, TLS-only traffic, API throttles, request size limits, and structured request IDs. Add WAF only if threat/traffic requirements justify its recurring cost.
- Keep Cognito secrets, AWS credentials, and service secrets off `NEXT_PUBLIC_*`; deploy runtime settings through the cloud environment. No static AWS keys in frontend or repository.
- Keep S3 block-public-access enabled, use encryption, private object ownership, random server-generated keys such as `proof/{deliveryId}/{randomId}`, short expiry (minutes), one-object constraints, exact content-type/size/checksum validation, and least-privilege presigned permissions. CORS allows only the real app origin and required PUT headers. Confirm uploaded object ownership/status before linking; issue short-lived signed GET only to authorized users. Define retention/deletion and incident handling. Malware scanning is a later risk decision with additional services/cost.
- Avoid logging tokens, passwords, full addresses, upload URLs, and sensitive proof content. Use CloudWatch log retention and alarms with redaction; confirm access/audit retention requirements before production.

## 7. Ordered implementation checklist

Each milestone should be independently reviewable in code and a non-production environment. Keep AWS provisioning/deployment behind a separate explicit approval and cost review.

1. **Architecture and compatibility decision:** choose Amplify generation/ownership boundaries, confirm Next 16 support or an intentional compatibility path, select browser bearer vs BFF sessions, define user and shelter approval policy, and settle category/location/state enums. No cloud resources.
2. **Contracts and test harness:** reconcile `UshmaService` routes with the API contract, add pagination/errors/idempotency/version types and server validation schemas, define mock API tests. Preserve demo adapter.
3. **Cognito authentication:** define sign-up, email verification, sign-in/out, recovery, session refresh, pending roles, route gating, and server/API token validation. Test bad/expired/wrong-pool tokens and no-account sessions.
4. **DynamoDB persistence:** define table/index/TTL/PITR/encryption configuration and repository interfaces. Add integration tests for ownership queries and conditional writes before connecting dashboard screens.
5. **Donation creation:** POST donation plus inventory atomically; connect donor form; verify duplicate idempotency, invalid input, and read-after-create.
6. **Shelter request creation:** persist requests and history; require approved shelter profile; prevent owner/status spoofing.
7. **Inventory matching:** add server-side candidate query and deterministic match policy using category/service area/condition/urgency/fairness; return only safe fields and explain unavailable matches.
8. **Atomic reservation:** add transaction, race/concurrency tests, cancellation and idempotency behavior; prove inventory never goes negative and request quantity is not over-allocated.
9. **Volunteer delivery:** create/advance delivery state machine with conditional versions, volunteer ownership, shelter confirmation, request fulfillment, and audit trail.
10. **S3 proof upload:** add signed-upload request/finalize, file limits, authorization, CORS, retention, and security tests.
11. **Operational readiness:** alarms, logs/redaction, backups/restore exercise, rate limits, budget alerts, deploy-role boundaries, and rollback plan. Do not add paid observability/security resources without a cost decision.

## 8. Cost and deployment notes

The app has no workload estimate, so a trustworthy monthly total cannot be stated yet. Use the AWS Pricing Calculator with Mumbai, expected monthly authenticated users, API requests, Lambda memory/duration, DynamoDB item sizes/read-write rate/indexes, proof image volume/retention/downloads, and hosting builds/SSR/egress. Recheck prices on deployment day; regional rates and account eligibility vary.

- **Cognito:** current Lite/Essentials direct/social sign-in free tier is up to 10,000 MAUs per month for eligible user pools/accounts; federated SAML/OIDC has a different 50-MAU free allowance. Above free usage, feature tier, advanced security/Plus features, and SMS/email delivery can add cost. Select the lowest tier that meets actual security needs, not just headline free MAUs.
- **Lambda:** metered request count and GB-seconds; AWS currently lists 1 million requests and 400,000 GB-seconds per month in its free tier for eligible accounts. Provisioned concurrency, extensions, logs, and downstream services add cost. Avoid provisioned concurrency until cold-start measurements justify it.
- **API Gateway:** request-priced; AWS lists first-year free API call allowances for eligible new accounts, with HTTP and REST APIs having different pricing/feature sets. Choose HTTP API unless a required REST API feature is identified. Add data transfer and custom domain costs to estimates.
- **DynamoDB:** on-demand request units or provisioned capacity, storage, backups/PITR, streams/exports, and GSIs are billable dimensions. Free-tier storage/capacity eligibility differs by account age and pricing mode. GSIs and failed transactional attempts are not free; keep indexes to measured access patterns and avoid scans.
- **S3:** storage, PUT/GET requests, outbound transfer, lifecycle transitions, replication, and optional KMS requests can all cost money. Proof uploads/downloads and retention dominate more than small JSON metadata. Avoid cross-region replication, Transfer Acceleration, Intelligent-Tiering monitoring for tiny files, and unnecessary KMS/custom scanning until justified.
- **Amplify:** Gen 2 underlying resources bill at their AWS service rates; hosting has its own build/storage/transfer/SSR charges. Current Amplify pages describe a newer Gen 3 Basic/Pro plan and recommend Gen 3 for new web apps; do not apply those bundled plan numbers to a Gen 2 resource stack. Confirm whether each service is covered by the selected plan or billed separately.
- **Other costs often missed:** Route 53/domain registration, CloudWatch log ingestion/retention, NAT Gateway (avoid for Lambda unless private egress is required), WAF, SMS OTP, email delivery, data egress, and support plan.

AWS account age matters. As of this audit, accounts created before July 15, 2025 stay on legacy Free Tier rules. Newer account offers are credits/free-plan based: up to $200 credits ($100 sign-up plus up to $100 earned). Under the current Free Plan terms, access ends after six months or credit exhaustion, whichever comes first, and current credit expiry is six months for accounts under the October 2026 sign-up experience; older accounts may show different dates in Billing. The Free Plan can restrict services and suspends/closes access when it expires; it is for experiments, not a production guarantee. Credits apply only to eligible charges and can be exhausted. Check the actual account’s Billing/Free Tier console and current AWS terms; do not assume credits or a free service mean zero cost.

Before production: separate dev/staging/prod; choose a paid-capable account plan if needed for required services; add AWS Budget and billing alerts, cost allocation tags, account-level spend review, backup retention, and a rollback/deletion plan. No infrastructure was created as part of this report.

## 9. Files for the implementation phase

### Existing files likely to change

- `package.json`, `package-lock.json` — add only the selected compatible AWS/auth/API/schema dependencies after resolving the Next 16 compatibility gate.
- `.env.example` — document non-secret public outputs and server-only environment variable names; never add actual credentials.
- `src/lib/auth/auth-provider.ts` — implement Cognito provider and server-session methods while preserving the interface where possible.
- `src/lib/api/client.ts` — align timeout, token retrieval, response/error parsing, idempotency and version headers; do not put API authorization logic here.
- `src/lib/services/contracts.ts`, `src/lib/services/api-ushma-service.ts` — reconcile route names and request/response contracts, pagination, reservation/delivery changes.
- `src/types/domain.ts` — add ownership, approval, service area, version and multi-reservation fields; preserve demo types only if the adapter mapping is explicit.
- `src/lib/validations/workflows.ts` — share schema rules where practical, while enforcing the authoritative duplicate on the server.
- `src/components/demo/DemoWorkspaceProvider.tsx`, `src/components/workspace/WorkspaceContext.ts`, `src/hooks/useWorkspace.ts` — keep the demo provider explicit and introduce a production adapter/provider without mixing sample records into production.
- `src/app/login`, `src/app/register`, `src/app/dashboard/layout.tsx`, `src/components/layout/AppShell.tsx` — connect real auth states and UX route guards; server/API continues to enforce access.
- `src/components/donor/DonorDashboard.tsx`, `src/components/shelter/ShelterDashboard.tsx`, `src/components/volunteer/VolunteerDashboard.tsx`, `src/components/admin/AdminDashboard.tsx` — connect loading/empty/error and persisted service results without changing the landing page.

### New files likely to add

- `amplify/backend.ts`, `amplify/auth/resource.ts`, `amplify/storage/resource.ts`, `amplify/functions/*/resource.ts`, and CDK definitions for HTTP API, routes, DynamoDB tables/indexes, roles, alarms, and environments.
- Lambda route handlers/services for endpoint parsing, user/role/ownership policy, repositories, matching, reservation transactions, delivery state transitions, and upload signing. Add Next.js route handlers only for the selected BFF/session callback design; do not duplicate domain logic in Next.js and Lambda.
- Shared runtime schemas and API contract tests; repository integration tests and concurrency tests.
- `src/lib/auth/cognito-auth-provider.ts`, server-side token verification/session utilities, production API/service provider, and typed API error/pagination modules.
- This architecture document is the only file changed by the audit.

## 10. References

- [Amplify Gen 2 Next.js SSR guide and version range](https://docs.amplify.aws/javascript/frontend/server-side-rendering/)
- [Amplify Gen 2 backend deployment and hosting choices](https://docs.amplify.aws/nextjs/deploy-and-host/)
- [Amplify Gen 2 Storage setup](https://docs.amplify.aws/react/build-a-backend/storage/set-up-storage/)
- [Amplify Gen 2 functions](https://docs.amplify.aws/react/build-a-backend/functions/set-up-function/)
- [API Gateway HTTP API JWT authorizer](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-jwt-authorizer.html)
- [DynamoDB transactions](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis.html)
- [Cognito pricing](https://aws.amazon.com/cognito/pricing/)
- [Lambda pricing](https://aws.amazon.com/lambda/pricing/)
- [API Gateway pricing](https://aws.amazon.com/api-gateway/pricing/)
- [DynamoDB pricing](https://aws.amazon.com/dynamodb/pricing/)
- [S3 pricing](https://aws.amazon.com/s3/pricing/)
- [Amplify pricing](https://aws.amazon.com/amplify/pricing/)
- [AWS Free Tier terms and eligibility](https://aws.amazon.com/free/terms/)
