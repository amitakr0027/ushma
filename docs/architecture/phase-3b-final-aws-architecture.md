# USHMA Phase 3B — Final AWS Architecture and Compatibility

**Decision:** use AWS Amplify Gen 3 for Next.js hosting and its supported Next.js build adapter. Use a separate AWS CDK stack for Cognito, API Gateway, Lambda, DynamoDB, IAM, and S3. Do **not** enable the Amplify Gen 3 managed backend for Ushma's domain data in this design.
**Region:** `ap-south-1` (Mumbai). AWS lists Amplify Gen 3 in Mumbai.
**Status:** architecture and local setup guidance only. No packages were installed and no AWS resources were created or deployed.

## 1. What Gen 3 means for Ushma

AWS now distinguishes **AWS Amplify Gen 3** from **Amplify Hosting**:

- **Gen 3 hosting** builds and hosts the Next.js app, runs its SSR/ISR adapter, supports preview and production environments, and manages the website delivery path.
- **The optional Gen 3 backend** provides managed PostgreSQL 17, managed Better Auth, and a PostgREST-compatible data API with PostgreSQL row-level security. Cognito can be configured as an external OAuth provider, but that Gen 3 backend is not a DynamoDB/API Gateway/Lambda backend.
- **Ushma's chosen data plane** remains Cognito User Pools + API Gateway HTTP API + Lambda + DynamoDB + S3. Gen 3 does not currently define those domain tables or the requested REST routes. Own those resources in CDK and deploy them separately from the hosted website.

This keeps one identity authority and one domain database. Do not also turn on Gen 3's PostgreSQL/Better Auth backend for the same application workflows: that would create a second user/session and persistence model, add plan usage, and complicate API Gateway token validation. The web host and the REST backend are separate deployment units with separately managed configuration.

## 2. Final architecture

```mermaid
flowchart LR
  User[Donor / shelter / volunteer / admin] --> Web[Next.js 16.5.3 app]
  Web --> Host[Amplify Gen 3 hosting\nNext.js adapter / SSR]
  Web -->|Sign-in redirect: OAuth code + PKCE| Cognito[Amazon Cognito User Pool\nap-south-1]
  Cognito -->|callback to Next server| Web
  Web -->|Same-site HttpOnly session\nNext BFF forwards access JWT| BFF[Next.js route handlers\nauth callback + API proxy]
  BFF -->|HTTPS Bearer access token| APIGW[API Gateway HTTP API\nJWT authorizer + scopes]
  APIGW -->|verified JWT claims| Lambda[CDK-managed Lambda handlers]
  Lambda --> DB[(DynamoDB tables)]
  Lambda -->|short-lived presigned form| S3[(Private S3 proof bucket)]
  Web -->|presigned upload| S3
```

The Next.js BFF handles Cognito code exchange/session cookies and forwards the access token to API Gateway. It must not duplicate business logic or make authorization decisions that replace Lambda checks. API Gateway validates the JWT; Lambda enforces role, active-account, ownership, and workflow rules. The browser never receives AWS credentials or direct DynamoDB permissions.

### Service ownership

| Component | Use in Ushma | Owner |
|---|---|---|
| Amplify Gen 3 hosting | Next build adapter, SSR/ISR, deploys, previews, domains, hosting logs | Amplify Gen 3 CLI/hosting environment |
| Amplify Gen 3 managed backend | Not enabled for this design; it is PostgreSQL + Better Auth + Data API | None for Ushma domain data |
| Cognito User Pool | Identity, email verification, password recovery, OAuth tokens | CDK stack in `ap-south-1` |
| API Gateway HTTP API | HTTPS routes, JWT authorizer, route scopes, throttles, CORS | CDK stack |
| Lambda | Input validation, role/ownership checks, matching, reservation transactions, delivery workflows, upload signing | CDK `NodejsFunction` resources and Lambda source packages |
| DynamoDB | Domain records and conditional transactions | CDK tables, GSIs, TTL/PITR and alarms |
| S3 | Private delivery proof objects | CDK bucket and narrowly scoped Lambda roles |

Amplify Gen 3 supports a first-party S3 integration, but its documented grant includes object read/write/delete and bucket listing. That is broader than proof upload needs. Use CDK-managed S3 and IAM with presigned uploads instead. No API Gateway, DynamoDB table, Cognito pool, or Lambda route should be hand-created in the console and then left outside the CDK source of truth.

## 3. Compatibility verification

### Next.js 16.5.3 hosting

**Compatible according to current official AWS documentation.** Gen 3 supports Next.js `15.5.15` and later, and recommends `16.2` or later. The repository's Next.js `16.5.3` is in that supported range. The Gen 3 CLI configures the framework adapter as the build command; AWS says a separate Next.js adapter package install and `next.config` change are not required. Use `npx @aws-amplifygen3/adapter-nextjs` in `amplify.jsonc`; the adapter creates `.amplify` output. The current app does not use `proxy.ts`; AWS notes that `proxy.ts` requires Next.js 16.2 or later, which this version meets. Recheck the AWS support matrix before a future Next.js upgrade.

Amplify Gen 2's `@aws-amplify/adapter-nextjs` is **not** the selected integration. Its published Amplify JS v6 server-side guide has a `<16.0.0` range; do not install or configure that SSR adapter here.

### CLI, Node, and region

- Amplify Gen 3 commands are included in the current AWS CLI v2 as `aws amplifygen3`; there is no separate npm CLI package to add.
- Current Gen 3 hosting builds use Node.js 24. Next.js 16.5.3 supports modern Node 20+; validate the existing lockfile and production build on Node 24 in a local CI-like check before connecting the repo. Do not alter the app's Next.js version.
- AWS's current launch information lists Mumbai (`ap-south-1`) among Gen 3 regions. Cognito, API Gateway, Lambda, DynamoDB, and S3 also have Mumbai regional endpoints. Keep data resources and backend API in `ap-south-1` to avoid cross-region latency and transfer.

### Authentication integration decision

Use Cognito's **authorization code grant with PKCE**, with a confidential app client whose secret is held only by the Next.js server environment. Add Next.js App Router route handlers for sign-in start, callback, sign-out, and a same-origin API proxy. Keep OAuth `state` and `nonce` in short-lived, one-time cookies. Store the short-lived access token and refresh token in separate host-only `Secure`, `HttpOnly`, `SameSite=Lax` cookies; do not retain the ID token after callback. Protect state-changing BFF routes with CSRF token and origin checks. Limit JWT claims and test each cookie stays within browser size limits. The BFF forwards only the access token to API Gateway. Cognito's OAuth flow and API Gateway JWT authorizer are separate from Gen 3's Better Auth session system.

For the OIDC callback/exchange, use the Node-compatible `openid-client` package in server-only route handlers. Current package v6.9.1 supports Node.js 20+; it is a community OIDC library, not an AWS Amplify package. Keep it isolated from client bundles and pin the resolved version in `package-lock.json`. Do not store a Cognito client secret under `NEXT_PUBLIC_*`.

## 4. Cognito identity and roles

- One User Pool in `ap-south-1`, email as sign-in, verified email, recovery, password policy, and a public-facing managed-login domain/custom domain as chosen. Browser access uses authorization code + PKCE; no client secret is shipped to the browser.
- Keep identity `sub` as the immutable primary user ID. On first confirmed sign-in, a narrow Cognito post-confirmation Lambda creates a `Users` profile with `role=DONOR` or `requestedRole` plus `accountStatus=PENDING` according to policy. Donors can be active after verification; shelter/volunteer accounts require review/approval if that is the operational policy. Registration cannot set `ADMIN` or an active/verified shelter status.
- Store the authoritative active role and organization approval state in DynamoDB. Admin assignment is performed only through a tightly controlled operator path, recorded in an audit event, and may also add the user to a Cognito `ADMINS` group. Require **both** trusted admin group membership and active DynamoDB `ADMIN` status for admin APIs; deny if either check fails.
- Do not authorize from URL segments, client-visible React state, custom attributes supplied by registration, or local storage. UI route guards are user experience only.

## 5. API Gateway authorization and request flow

Use API Gateway **HTTP API** with a JWT authorizer whose issuer is `https://cognito-idp.ap-south-1.amazonaws.com/<userPoolId>` and audience is the app client ID. Configure Cognito resource-server scopes and require a scope on every protected route. Cognito access tokens have `token_use=access` and `client_id`; the authorizer validates JWT signature/JWKS, issuer, lifetime, and audience/client ID. Requiring scopes prevents ID tokens from being used as generic API bearer tokens; Lambda also checks `token_use=access` from the verified authorizer claims before processing.

The Lambda event's authorizer claims are trusted only when the function invoke permission restricts invocation to the exact API Gateway API/stage/routes. Lambda obtains `sub`, loads the active user profile, enforces role and per-resource ownership, and ignores caller-provided owner IDs. BFF route gates do not replace these checks.

## 6. DynamoDB schema and access patterns

Use six domain tables plus a small idempotency support table. Each base table has a string partition key and a sort key set to `META` for its single aggregate item; this makes aggregate reads/writes direct and simple. Ordered list/query access uses GSIs with the explicit partition and sort key attributes below. A durable event history, if needed, goes in a separate append-only table using `PK=<ENTITY>#<id>`, `SK=<UTC timestamp>#<eventId>`. Do not use `Scan` for user histories or matching.

| Table | Base key | GSI access pattern (partition key / sort key) |
|---|---|---|
| `Users` | `PK=USER#<sub>`, `SK=META` | GSI1 admin list: `GSI1PK=ROLE#<role>#STATUS#<status>`, `GSI1SK=<createdAt>#USER#<sub>` |
| `Donations` | `PK=DONATION#<id>`, `SK=META` | GSI1 donor history: `DONOR#<sub>` / `<createdAt>#DONATION#<id>`; optional GSI2 admin status/category query: `STATUS#<status>#CATEGORY#<category>` / `<createdAt>#DONATION#<id>` |
| `Inventory` | `PK=INVENTORY#<id>`, `SK=META` | GSI1 matchable lots: `AVAILABLE#<category>#AREA#<serviceArea>` / `<createdAt>#INVENTORY#<id>` (sparse when no longer available); GSI2 donation trace: `DONATION#<donationId>` / `INVENTORY#<id>` |
| `ShelterRequests` | `PK=REQUEST#<id>`, `SK=META` | GSI1 shelter history: `SHELTER#<sub>` / `<createdAt>#REQUEST#<id>`; GSI2 matchable queue: `MATCHABLE#CATEGORY#<category>` / `<urgencyRank>#<createdAt>#REQUEST#<id>` (sparse while `reservedQuantity + fulfilledQuantity < requestedQuantity` and request is eligible) |
| `Reservations` | Reservation items: `PK=RESERVATION#<id>`, `SK=META`; pair guard items in the same table: `PK=PAIR#<requestId>#<inventoryId>`, `SK=GUARD` | GSI1 volunteer claims: `VOLUNTEER#<sub>` / `<createdAt>#RESERVATION#<id>`; GSI2 request allocations: `REQUEST#<requestId>` / `<createdAt>#RESERVATION#<id>`; GSI3 inventory lot history: `INVENTORY#<inventoryId>` / `<createdAt>#RESERVATION#<id>` (reservation items only; guard items are excluded) |
| `Deliveries` | `PK=DELIVERY#<reservationId>`, `SK=META` (one canonical delivery item per reservation) | GSI1 volunteer history: `VOLUNTEER#<sub>` / `<createdAt>#DELIVERY#<reservationId>`; GSI2 shelter history: `SHELTER#<sub>` / `<createdAt>#DELIVERY#<reservationId>`; GSI3 reservation lookup: `RESERVATION#<reservationId>` / `DELIVERY#<reservationId>` |
| `Idempotency` | `PK=ACTOR#<sub>#ROUTE#<route>`, `SK=<idempotencyKey>` | Store canonical request hash and original response. Optional TTL is cleanup only; use stable operation/resource IDs and terminal-state conditions for correctness. |

Every entity has `createdAt`, `updatedAt`, `version`, owner IDs, and typed status. Store locations as normalized `serviceArea` for matching; keep private pickup instructions off public list indexes. `Inventory.availableQuantity` is the allocation source of truth. Donation status is derived from/updated with inventory in a transaction. A request can match many lots; remove the current single `matchedInventoryId` assumption in production types.

Each pair guard item stores `requestId`, `inventoryId`, `state` (`AVAILABLE` or `ACTIVE`), optional `activeReservationId`, and `version`; retain a released guard as `AVAILABLE` so a later distinct idempotent claim may reuse the pair. Each reservation stores its operation hash and deterministic ID. Each delivery uses its reservation ID as its canonical ID, and the reservation stores that `deliveryId` once created.

**ShelterRequest quantity fields:**

- `requestedQuantity`: immutable total quantity the shelter requested.
- `reservedQuantity`: quantity currently held by active reservations and not yet confirmed as received. It equals the sum of quantities in that request's non-cancelled, non-confirmed reservations.
- `fulfilledQuantity`: quantity the shelter has actually received and confirmed. It equals the sum of confirmed reservation quantities.

Request state follows the counters: keep `OPEN`, `PARTIALLY_RESERVED`, `PARTIALLY_FULFILLED`, or `IN_DELIVERY` requests in the matchable GSI only while `reservedQuantity + fulfilledQuantity < requestedQuantity`; use an in-delivery state while quantity is reserved; mark `FULFILLED` only when `fulfilledQuantity=requestedQuantity` and `reservedQuantity=0`. After a cancellation, recompute state and re-index any newly available remainder. After confirmation, move from in-delivery to partially fulfilled or fulfilled based on the resulting counters.

**Reservation and delivery states:** a reservation references exactly one request and one inventory lot, and records its own quantity. Reservation status progresses `CLAIMED → PICKED_UP → IN_TRANSIT → DELIVERED → CONFIRMED`, or `CLAIMED → CANCELLED` before pickup. Delivery status progresses through the corresponding delivery states and ends at `CONFIRMED`. A confirmed reservation/delivery is terminal. A cancelled reservation can never be delivered or fulfilled. The pair guard item allows at most one active reservation for a `(requestId, inventoryId)` pair; cancellation releases the guard so a later distinct claim can create a new reservation generation for that pair.

**Quantity invariants (enforced in server validation and conditional writes):**

- `Inventory.availableQuantity >= 0`
- `ShelterRequest.reservedQuantity >= 0`
- `ShelterRequest.fulfilledQuantity >= 0`
- `ShelterRequest.reservedQuantity + ShelterRequest.fulfilledQuantity <= ShelterRequest.requestedQuantity`
- A reservation can decrement a given inventory lot only once; inventory version/quantity conditions prevent concurrent double allocation.
- The conditional pair guard permits at most one active reservation for each `(requestId, inventoryId)` pair, while distinct request/lot pairs remain independent.
- A cancelled reservation cannot be fulfilled; confirmed deliveries cannot be cancelled or confirmed again.

### Conditional writes and transactions

- Donation create: atomically `Put` the donation and initial inventory lot; condition both IDs are absent and donor is active.
- Request create: server assigns shelter owner, status `OPEN`, `reservedQuantity=0`, `fulfilledQuantity=0`, IDs, timestamps and version. Client cannot set these fields.
- Reservation identity and uniqueness: derive the reservation ID deterministically from the canonical `(requestId, inventoryId, actorSub, Idempotency-Key)` tuple (for example, a versioned SHA-256 encoding). Store it as `PK=RESERVATION#<derivedId>`. In the same Reservations table, keep a pair guard at `PK=PAIR#<requestId>#<inventoryId>, SK=GUARD`, with `activeReservationId` and state. A claim transaction conditionally acquires/updates that guard only when no active reservation exists, then conditionally puts the deterministic reservation item. This prevents concurrent claims with different keys from creating two active reservations for one pair. Different lots have different guards; different requests against the same lot have different guards, and both may proceed subject to inventory quantity conditions. Guard items do not appear in reservation history GSIs.
- Reservation success: one `TransactWriteItems` conditions inventory `availableQuantity >= quantity` and active; request is still eligible and `reservedQuantity + fulfilledQuantity + quantity <= requestedQuantity`; acquires the pair guard; decreases Inventory.availableQuantity; increases ShelterRequest.reservedQuantity (never `fulfilledQuantity`); puts the deterministic reservation; and puts the successful idempotency result. Update versions on modified entities. All five writes commit atomically or none do. For the same key and hash, retries return the idempotency result; if that record has expired, derive the same reservation ID and read its stored operation hash/result. A key/hash mismatch is `409`; a competing key for an already-active pair receives a conflict and cannot create a second reservation.
- Reservation cancellation: allow cancellation only while the reservation is `CLAIMED` (before pickup). In one transaction, condition on that state, `ShelterRequest.reservedQuantity >= reservation.quantity`, the active pair guard naming this reservation, and expected versions; restore Inventory.availableQuantity; decrease ShelterRequest.reservedQuantity by the reservation quantity; set Reservation.status to `CANCELLED`; release the pair guard; increment all versions; and store the idempotency result. If a canonical delivery was created but is still `PENDING`, condition on its reservation link/status, delete that unstarted delivery and clear the link in this transaction so a cancelled reservation has no delivery record. A delivery that has progressed beyond `PENDING` cannot be removed, and its reservation is no longer cancellable. Do not change fulfilledQuantity. A repeated cancellation returns the existing cancelled result and never restores stock twice.
- Delivery create: require `Idempotency-Key`. Use the reservation ID as the canonical delivery identity (`PK=DELIVERY#<reservationId>`), and transactionally condition Reservation.status is `CLAIMED`, the assigned volunteer owns it, and no `deliveryId` is linked; set `deliveryId`, put the delivery item with an absent-item condition, and put the idempotency result. The delivery item and idempotency result commit atomically with the reservation link. A cancelled reservation fails the condition and cannot receive a delivery. For concurrent requests, only one transaction can link/create the delivery; losers reread the reservation and return the existing delivery. Same-key/hash retries return the original result; same key with a different hash returns `409`. The canonical delivery key and reservation link also recover the original after idempotency cleanup.
- Delivery status transitions use an expected version/`If-Match` and a strict state machine. `DELIVERED` is a volunteer-reported handoff, not fulfillment. Shelter confirmation is allowed only for the shelter owning the request and after delivery is `DELIVERED`.
- Receipt confirmation: one transaction conditions on Delivery.status=`DELIVERED`, Reservation.status=`DELIVERED`, the active pair guard naming the reservation, expected versions, the verified shelter owning the request, and request reserved quantity covering the reservation quantity. It decreases request.reservedQuantity and increases request.fulfilledQuantity by that full reservation quantity, sets Delivery and Reservation to `CONFIRMED`, releases the pair guard for a later reservation generation, updates request status/version, and stores the idempotency result atomically. Inventory does not change at confirmation because its quantity was removed when reserved. Any failed condition changes nothing; duplicate confirmation cannot increment fulfillment twice.
- Idempotency rules: canonicalize and hash the validated request. Same key + same hash returns the original result; same key + different hash returns `409 CONFLICT`. A conditional idempotency `Put` is included in the business transaction. For concurrent identical requests, only one transaction can commit the mutation; the loser rereads the idempotency record and returns its result. A loser with a different hash returns `409`.
- If a transaction fails a business condition and makes no domain mutation, persist its terminal error response with a conditional idempotency `Put`; concurrent callers reread whichever terminal result won. If a successful business transaction won the race, return that committed success instead. No error result is written alongside a partial business mutation.
- Persist the operation identity/hash on the created reservation or terminal workflow record as well as in `Idempotency`. If a retry arrives after an idempotency record has been cleaned up, the stable operation ID and conditional entity state let the handler recover the original result without repeating the mutation. Cancellation and confirmation also have terminal-state conditions, so retries cannot restore inventory or fulfill a request twice.
- TTL is optional, best-effort storage cleanup only. Do not treat an expired timestamp or DynamoDB TTL deletion timing as a uniqueness lock, idempotency window, or permission to repeat a workflow. Keep stable operation markers for the supported replay horizon; for any operation that must be replay-safe indefinitely, retain its operation marker indefinitely or until a separate auditable archival process preserves uniqueness. DynamoDB's transaction client token is only an additional short retry aid, not the app's idempotency store.
- Transactions across these tables work because all resources are in the same AWS account and Region. Account for transaction write consumption and failed-condition capacity in estimates.

### Partial reservations and multiple inventory lots

A shelter request can be only partly reserved: for example, a request for 12 units may have 5 reserved, 0 fulfilled, and 7 still available to match. When a volunteer claims supply from multiple inventory lots, create a separate reservation per `(requestId, inventoryId)` lot and decrement each lot with its own conditional transaction. The request counters aggregate all its reservations. Confirming one delivered reservation moves only that reservation's quantity from reserved to fulfilled; the rest remain reserved or available for further matching. This contract confirms an entire reservation quantity at once. If the product must support partial receipt of a single reservation, add an explicit `receivedQuantity` contract and atomic handling of the unreceived quantity before implementation.
- Transactions across these tables work because all resources are in the same AWS account and Region. Account for transaction write consumption and failed-condition capacity in estimates.

## 7. Lambda business functions

Keep business logic in server functions. Begin with one API Lambda per bounded workflow (or a small number of route-group Lambdas); do not create a separate function for every HTTP verb without operational need.

1. **User profile bootstrap/admin approval:** Cognito post-confirmation trigger creates a safe pending/default profile. Approval/admin operation updates role/status and audit trail; never allow self-promotion.
2. **Donations handler:** `POST/GET /donations`; validate and create/list donor-owned records.
3. **Shelter requests handler:** `POST/GET /shelter-requests`; active shelter ownership and request validation.
4. **Inventory/assignment matcher:** query available inventory and open requests by GSI; apply documented category/service-area/condition/urgency rules and return safe summaries. No reservation is implied by a match.
5. **Reservation handler:** `POST /reservations` and cancellation; validate volunteer and request, perform atomic multi-item reservation/cancellation, and return conflict safely when another volunteer wins.
6. **Delivery handler:** `POST /deliveries`, `PATCH /deliveries/{id}`, `POST /deliveries/{id}/confirm`; authorize volunteer/shelter ownership, persist legal state transitions, and atomically move reserved quantity to fulfilled quantity on confirmation.
7. **Proof handler:** issue constrained signed upload, validate uploaded object metadata on finalize, then attach its key to the authorized delivery.

Keep the handlers idempotent and stateless. Use structured/redacted logs and stable request IDs. Do not add queues, Step Functions, NAT Gateway, provisioned concurrency, or event streams until measured workflow needs justify their cost.

## 8. API contracts

All domain API calls require a Cognito **access** token forwarded by the Next BFF, `application/json`, strict runtime schema validation, and bounded cursor pagination. Protected writes accept `Idempotency-Key`; delivery PATCH accepts `If-Match`. Common errors: `{ code, message, requestId, details? }` with HTTP `400/401/403/404/409/429/500`; never return stack traces, table keys, or private address fields.

| Route | Request | Response / access |
|---|---|---|
| `POST /donations` | `{ itemType, quantity, condition, pickupLocation: { serviceArea, instructions? } }` | `201 { donation, inventory }`; active donor only; server sets IDs/owner/status/timestamps. |
| `GET /donations` | `?status?&itemType?&limit?&nextToken?` | `200 { items, nextToken }`; donor sees own; admin query is explicitly admin-authorized. |
| `POST /shelter-requests` | `{ itemType, requestedQuantity, urgency, beneficiaryCount, location: { serviceArea, instructions? } }` | `201 ShelterRequest`; approved shelter only; server sets owner and state, with `reservedQuantity=0` and `fulfilledQuantity=0`. |
| `GET /shelter-requests` | `?status?&itemType?&limit?&nextToken?` | `200 { items, nextToken }`; shelter sees own, admin sees authorized cross-shelter data. |
| `POST /reservations` | `{ requestId, inventoryId, quantity }` plus `Idempotency-Key` | `201 Reservation`; active volunteer only; all availability and remaining-request checks repeated in transaction. Success lowers available inventory and raises reserved request quantity; fulfillment remains unchanged. |
| `POST /reservations/{id}/cancel` | `{}` plus `Idempotency-Key` | `200 Reservation` with `status=CANCELLED`; only the assigned volunteer may cancel before pickup. Repeated cancellation is a no-op returning the cancelled result. The atomic transaction restores inventory, releases request reserved quantity, and removes any still-pending canonical delivery once. |
| `POST /deliveries` | `{ reservationId }` plus required `Idempotency-Key` | `201 Delivery` on creation; assigned volunteer only; reservation must be `CLAIMED` and not cancelled. One canonical delivery per reservation. The delivery item, reservation link and idempotency result are committed atomically. Repeated or concurrent equivalent requests return the original delivery (`201` for the winning create, `200` when returning an existing one); a same-key/different-hash request returns `409`. |
| `PATCH /deliveries/{id}` | `{ status: "PICKED_UP" | "IN_TRANSIT" | "DELIVERED" }` | `200 Delivery`; assigned volunteer only; version/state transition required. |
| `POST /deliveries/{id}/confirm` | `{}` plus `Idempotency-Key` | `200 Delivery`; owning shelter only, after delivery and reservation are `DELIVERED`. Atomically marks both confirmed and moves the reservation quantity from request reserved to fulfilled. Duplicate confirmation returns the original result and changes no quantities. |

Additional screen reads required before wiring dashboards: `GET /inventory`, `GET /assignments`, `GET /deliveries`, plus an admin-only summary/activity endpoint. Proof extension: `POST /deliveries/{id}/proof-upload` returns a short-lived signed POST policy and server-generated key; a finalize operation verifies the object before linking it. Do not accept a client-selected S3 key.

## 9. S3 proof upload and IAM

### Upload flow

1. Volunteer calls the proof endpoint through the authenticated API. Lambda verifies the volunteer owns an active delivery and applies file count, size, extension, and allowed MIME limits.
2. Lambda generates a random key under `proof/<deliveryId>/<randomId>` and returns a short-lived S3 presigned POST policy constrained to that exact key, allowed content type, and `content-length-range` (for example, 1 byte to 5 MB). No public ACL is accepted.
3. Browser uploads directly to the private bucket using only the returned form fields. S3 CORS allows the exact production/preview origins and required POST headers only.
4. Browser asks the API to finalize. Lambda performs `HeadObject`, checks size/checksum and file signature where appropriate, verifies owner/delivery state, and transactionally records `proofObjectKey`. Read access uses a short-lived GET URL after shelter/donor/volunteer authorization.

Enable Block Public Access, bucket-owner-enforced object ownership, encryption at rest, TLS-only bucket policy, lifecycle retention/deletion, and access logging as required. Keep proof imagery private; set a documented retention period. Malware scanning is a later decision because it adds services and cost.

### IAM boundaries

- **API Lambda role:** exact `GetItem/Query/PutItem/UpdateItem/TransactWriteItems` permissions for required table and index ARNs only. Avoid broad `Scan`, `dynamodb:*`, and access to unrelated tables.
- **Proof Lambda role:** `s3:PutObject`/`GetObject` only for `proof/*`; no bucket listing, public ACL, or delete unless required. If presigning, role permission bounds the signed operation.
- **Cognito trigger role:** only required table writes and exact Lambda invocation; no API Gateway or S3 permission.
- **API Gateway:** invoke permission constrained to the API ID/stage/route ARN. API Gateway receives no DynamoDB/S3 permissions.
- **Amplify hosting/SSR role:** no direct table or bucket admin access. Server app calls the authenticated API; it does not use deployment role credentials for domain access.
- **CDK deployment role:** separate from runtime roles, MFA-protected, limited to the app's stack/resource prefixes. No static AWS keys in source or browser environment.

## 10. Ordered implementation plan

Each step is local-first/testable before a resource deploy. Cloud provisioning/deployment remains pending review and approval.

1. **Finalize interfaces and policy:** approve Gen 3 hosting-only + CDK backend split, access-token/BFF session design, shelter/volunteer approval rules, request/matching state model, retention and cost ceiling.
2. **Hosting compatibility proof (local only):** install/update AWS CLI v2; run `aws amplifygen3 local init` after approval to add hosting config; test the existing page on the Gen 3 Next adapter and Node 24; preserve the landing page and avoid a Gen 3 backend block.
3. **Contracts and validation:** align `UshmaService` endpoints, types, runtime schemas, errors, pagination, idempotency, version headers and demo/production provider selection. Add unit/contract tests.
4. **Cognito authentication:** define CDK User Pool/app client/scopes; implement Next OIDC start/callback/sign-out, secure cookie and API proxy; test bad/expired/wrong-pool tokens, CSRF, unverified and pending users, role escalation denial.
5. **DynamoDB persistence:** create CDK tables/GSIs and repositories; test owner query patterns, TTL behavior, IAM denials, backup settings and conditional updates.
6. **Donation creation:** persist donation plus initial inventory atomically; connect donor UI; test invalid values, duplicate idempotency and read-after-create.
7. **Shelter requests:** persist and list shelter-owned requests; require approved profile; test spoofed owner/status rejection.
8. **Inventory matching:** implement deterministic server matcher on category/service area/condition/urgency; test ranking, privacy and no-stock behavior.
9. **Atomic reservation:** implement reserve and cancel transactions, idempotency and versions; concurrency test no negative stock, double allocation, double release, or request over-allocation. Test repeated cancellation with the same and a new idempotency key.
10. **Volunteer delivery:** connect claim/create/status/confirm UI to API; test role/ownership and every legal/illegal transition. Concurrent and repeated receipt-confirmation tests must prove exactly one reserved-to-fulfilled move and reject cancellation/confirmation of terminal reservations.
11. **S3 proof:** signed POST/finalize, file validation, read authorization, lifecycle and private-bucket tests.
12. **Operations and deployment readiness:** alarms/log redaction, backup restore exercise, budgets, tags, rollback, staged environments and runbooks. Only deploy after explicit cloud-resource approval.

## 11. Exact dependency and CLI commands (not run)

These commands are for the approved implementation phase. No dependency was installed in this audit.

### Windows AWS CLI v2

If AWS CLI v2 is not installed, official current-user installer (no admin rights):

```powershell
msiexec.exe /i https://awscli.amazonaws.com/AWSCLIV2-User.msi
aws --version
aws amplifygen3 --help
```

If an official installer already installed AWS CLI v2 `2.36.0` or later, update it with:

```powershell
aws update
```

For the existing Next app, the local hosting initialization command is:

```powershell
aws amplifygen3 local init
```

It writes hosting configuration locally and does not create AWS resources. Do **not** add `--type fullstack`: that enables the optional PostgreSQL/Better Auth backend that this architecture does not use. The generated Next.js build command is `npx @aws-amplifygen3/adapter-nextjs`; AWS says there is no separate Next adapter package to install.

### Application OIDC callback dependency

For the server-side Cognito OAuth authorization-code callback in Next.js Node route handlers:

```powershell
npm install openid-client@6.9.1
```

`openid-client` v6.9.1 supports Node 20+ and has TypeScript declarations. Keep imports in server-only route modules. Do not install `@aws-amplify/adapter-nextjs` or `aws-amplify` for Gen 2 SSR as part of this plan.

### CDK infrastructure workspace and Lambda packages

Create a separate infrastructure workspace after approval, then install CDK packages there:

```powershell
New-Item -ItemType Directory -Force infrastructure
Push-Location infrastructure
npm init -y
npm install aws-cdk-lib constructs
npm install --save-dev aws-cdk typescript tsx esbuild
Pop-Location
```

In the Lambda API package, bundle only needed AWS SDK v3 clients (these are server-only dependencies):

```powershell
New-Item -ItemType Directory -Force functions\api
Push-Location functions\api
npm init -y
npm install @aws-sdk/client-dynamodb @aws-sdk/lib-dynamodb @aws-sdk/client-s3 @aws-sdk/s3-request-presigner
Pop-Location
```

AWS docs do not prescribe numeric versions for these packages in this design; install the current compatible releases when implementation begins and commit the generated lockfiles. Do not install the Gen 3 backend client because the Gen 3 PostgreSQL/Auth backend is intentionally disabled.

## 12. Manual AWS actions required later

No action below has been taken. Before resource provisioning, a project owner must:

1. Confirm the AWS account and account-plan eligibility, region `ap-south-1`, allowed service quotas, billing contact, and an approved monthly cost ceiling.
2. Connect the Git provider to Amplify Gen 3 hosting or approve a CLI-created hosting app; choose preview/production branch patterns and set Node.js 24 build runtime. Gen 3 supports Mumbai according to AWS's current region list.
3. Verify the application domain in DNS and select exact HTTPS callback/logout URLs before creating the Cognito app client. Configure email delivery/sender/domain and decide MFA, shelter approval, volunteer approval, account recovery, and data retention policy.
4. Review the CDK diff and IAM policies, then bootstrap CDK once in `ap-south-1` using a restricted deployment role and deploy Cognito first. Only after review should API Gateway/Lambda/DynamoDB/S3 stacks be deployed.
5. Create AWS Budgets/billing alerts, cost allocation tags and CloudWatch log-retention/alarms before inviting real users. Configure backup/restore and deletion protection.

Hosting the website and deploying the backend are separate. A Gen 3 frontend Git deployment does not create the CDK resources. CDK deployment is a distinct approved operation; do not let a website push implicitly deploy data-plane changes.

## 13. Costs and credit risks

No usage profile was supplied, so a reliable total monthly estimate is not possible. Use the AWS Pricing Calculator for Mumbai after estimating builds, SSR time, outbound bytes, users, API requests, Lambda memory/runtime, table/index write volume, backups, and proof image count/size/retention/downloads.

- **Amplify Gen 3 plan:** current AWS pricing lists Basic at `$0/month`, Pro at `$20/month`, and Pro Plus at `$45/month`. Plans have build/SSR compute, memory, CDN request/transfer and other limits; on Basic, usage pauses at allowances, and on paid plans overage is optional/capped. If Gen 3 managed backend is disabled, there is no PostgreSQL/Better Auth BCU or storage usage for this app. AWS credits can apply to eligible Amplify charges.
- **External resources are billed separately:** Cognito, API Gateway, Lambda, DynamoDB, S3, CloudWatch and domain resources do not become free because the web host uses Amplify. The Gen 3 pricing page explicitly excludes connected AWS resources from plan coverage.
- **Cognito:** current Lite/Essentials tiers have up to 10,000 direct/social MAUs/month free for eligible pools; SAML/OIDC federation has a separate allowance. SMS, advanced security/Plus tier, and email delivery may add costs.
- **API Gateway/Lambda:** requests, data transfer, Lambda GB-seconds, logging and optional concurrency are cost dimensions. AWS currently lists a Lambda free allowance of 1M requests and 400,000 GB-seconds for eligible use; this is not a permanent promise that an account incurs no charge.
- **DynamoDB:** on-demand requests, storage, GSIs, backups/PITR, streams/exports and transactional writes cost money. Failed conditional/transaction attempts can still consume capacity. Limit indexes to documented access patterns.
- **S3:** storage, PUT/POST/GET requests, internet egress, encryption-key requests, lifecycle transitions and retention are billable. Avoid replication, transfer acceleration and automated scanning until required.
- **Common hidden charges:** CloudWatch log ingestion/retention, WAF custom rules, Route 53 registration, SMS, support plans, cross-region transfer, NAT Gateway, and idle resources. This design has no requirement for NAT Gateway; do not add one by default.

AWS account age changes free-tier rules. Current new-account offers can provide up to `$200` credits, with a Free Plan that ends after six months or when credits run out; older accounts may remain on legacy rules and different expiry dates. Confirm this account's exact terms in Billing before sizing the project. Credits are limited, expire, and do not establish production affordability. Add a budget and alert before any deployment.

## 14. Files to change in implementation

### Existing application

- `amplify.jsonc` (new hosting configuration), `.gitignore` (Gen 3 local/build exclusions as generated and reviewed).
- `package.json`, `package-lock.json` (only OIDC dependency after approval; no Next or React version changes).
- `.env.example` and Amplify environment variables for public IDs/URLs versus server-only Cognito client secret/session config.
- `src/lib/auth/auth-provider.ts`, new server OIDC/session helpers, App Router auth callback/sign-in/sign-out routes, and BFF proxy handlers.
- `src/lib/api/client.ts`, `src/lib/services/contracts.ts`, `src/lib/services/api-ushma-service.ts` for canonical route contracts, CSRF/session forwarding, pagination/idempotency/version handling.
- `src/types/domain.ts`, `src/lib/validations/workflows.ts` for account state, ownership, multi-lot allocations, timestamps/version and runtime contract types.
- `src/components/demo/DemoWorkspaceProvider.tsx`, `src/components/workspace/WorkspaceContext.ts`, `src/hooks/useWorkspace.ts` to preserve demo mode and add a separate production adapter/provider.
- `src/app/login`, `src/app/register`, dashboard layout and AppShell for real auth loading/error/UX guards; backend remains authoritative.
- Donor/shelter/volunteer/admin components to connect APIs and loading/empty/error states without changing landing page design.

### New infrastructure and server files

- `infrastructure/` CDK app/stacks for User Pool, HTTP API authorizer/routes, Lambda functions, DynamoDB tables/GSIs/TTL/PITR, private S3 bucket, IAM, log retention, alarms, outputs and environments.
- `functions/api/` Lambda handlers, repositories, validation schemas, matching service, transaction helpers, proof signer/finalizer, and package lock.
- Tests for OIDC callback/CSRF, contract validation, role/ownership, DynamoDB quantity invariants, same-key races/hash mismatch, concurrent same-pair reservation claims with different keys, distinct lots and requests sharing a lot, retry recovery after idempotency cleanup, partial reservations across multiple lots, atomic reservation cancellation, pair-guard release and deletion of any pending delivery, delivery creation idempotency and concurrent duplicate prevention, cancelled-reservation delivery rejection, delivery confirmation races/state machine, and S3 authorization.

The landing page and existing preview flow remain in place. No application code or infrastructure files were changed. Phase 3A is marked as superseded for implementation, and this Phase 3B architecture document was added.

## 15. Official references

- [Amplify Gen 3 and Amplify Hosting comparison](https://docs.aws.amazon.com/amplify/latest/userguide/amplify-gen3-vs-amplify-hosting.html)
- [Amplify Gen 3 Next.js hosting and adapter](https://docs.aws.amazon.com/amplify/latest/userguide/getting-started-next.html)
- [Amplify Gen 3 managed backend capabilities](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-backend.html)
- [Amplify Gen 3 Cognito OAuth provider](https://docs.aws.amazon.com/amplify/latest/userguide/backend-auth-social.html)
- [Amplify Gen 3 S3 integration permissions](https://docs.aws.amazon.com/amplify/latest/userguide/integrations-amazon-s3.html)
- [Cognito authorization-code PKCE](https://docs.aws.amazon.com/cognito/latest/developerguide/using-pkce-in-authorization-code.html)
- [API Gateway HTTP API JWT authorizer](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-jwt-authorizer.html)
- [DynamoDB transactions](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis.html)
- [Amplify Gen 3 pricing](https://aws.amazon.com/amplify/pricing/)
- [AWS Free Tier FAQ](https://aws.amazon.com/free/free-tier-faqs/)
- [AWS CLI v2 installation](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html)
- [`openid-client` current package/version and Node support](https://www.npmjs.com/package/openid-client)
