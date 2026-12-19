# Ushma CDK backend foundation

This is an isolated AWS CDK v2 TypeScript application for the Phase 3B backend. The root Next.js project remains the website; Amplify Gen 3 hosting is not configured here. This package contains infrastructure foundations only. API Lambda endpoints require API Gateway authorizer claims with `token_use=access` and a subject, then return a standardized unavailable-operation error; the Cognito post-confirmation trigger currently passes through its event without creating a user profile. No AWS resources are live.

## Folder structure

```text
infrastructure/
  bin/ushma.ts                 CDK app entry point and environment loading
  lib/environment.ts           validated per-stage configuration
  lib/resource-names.ts        resource naming and shared tags
  lib/dynamodb-tables.ts       seven tables and documented GSIs
  lib/backend-functions.ts     NodejsFunction definitions and IAM scopes
  lib/ushma-stack.ts           Cognito, HTTP API, S3, tables, outputs
  functions/handlers.ts        explicit not-implemented handler foundations
  test/ushma-stack.test.ts     local CloudFormation synthesis assertions
  cdk.json
  package.json
  tsconfig.json
```

## Local setup and commands

Requires Node.js 22 or later and npm. From PowerShell:

```powershell
cd infrastructure
npm ci
$env:USHMA_STAGE = "dev"
$env:USHMA_COGNITO_CALLBACK_URLS = "http://localhost:3000/api/auth/callback/cognito"
$env:USHMA_COGNITO_LOGOUT_URLS = "http://localhost:3000/"
$env:USHMA_WEB_ORIGINS = "http://localhost:3000"
$env:USHMA_PROOF_RETENTION_DAYS = "365"
$env:USHMA_API_RATE_LIMIT = "10"
$env:USHMA_API_BURST_LIMIT = "20"
npm run build
npm test
npm run synth
```

The scripts compile TypeScript, run local CDK assertions, and synthesize CloudFormation to `infrastructure/cdk.out`. Synthesis and tests do not need AWS credentials or create AWS resources. `npm run check` runs all three local checks. Run synthesis with a production or preview stage only after supplying its exact approved URLs and retention setting.

The root TypeScript config excludes `infrastructure/` so the frontend and CDK app retain independent compiler settings. Root application commands are still run from the repository root.

## Configuration

| Variable | Required | Purpose |
|---|---:|---|
| `USHMA_STAGE` | No (`dev`) | Lowercase environment suffix used for stack and resource names. |
| `USHMA_COGNITO_CALLBACK_URLS` | Yes | Comma-separated, exact OAuth callback URLs. |
| `USHMA_COGNITO_LOGOUT_URLS` | Yes | Comma-separated, exact OAuth logout URLs. |
| `USHMA_WEB_ORIGINS` | Yes | Exact browser origins for API and S3 CORS; no wildcard is accepted by configuration. |
| `USHMA_PROOF_RETENTION_DAYS` | Yes | Explicit S3 `proof/` expiration policy, integer 1–3650 days. |
| `USHMA_API_RATE_LIMIT` | Yes | HTTP API steady-state requests per second. Set a reviewed value for each deployed environment. |
| `USHMA_API_BURST_LIMIT` | Yes | HTTP API burst request limit. Set a reviewed value for each deployed environment. |
| `USHMA_ENABLE_PITR` | No (`false`) | Set `true` to enable DynamoDB point-in-time recovery; this has additional storage cost. |
| `CDK_DEFAULT_ACCOUNT` | Deploy only | CDK deployment account context. Not needed for local synthesis. |

No access keys, client secrets, account identifiers, or AWS credentials belong in source code or browser variables. The Cognito app client is confidential and generates a secret for later server-side use; a future deployment process must deliver it only to trusted server configuration.

## Architecture implemented

- **Region and naming:** `ap-south-1`; stage-scoped names and `Application`, `Environment`, `ManagedBy`, and `CostCenter` tags.
- **Cognito:** email sign-in and verification, email recovery, 12-character password policy, self-registration, an operator-managed `ADMINS` group, and a confidential OAuth authorization-code client. The client requests `openid`, `email`, and `ushma-api/read` / `ushma-api/write`. Authorization-code flow supports PKCE; the callback client and BFF are not implemented in this phase. No password or custom auth flow is enabled.
- **HTTP API:** Cognito JWT authorizer configuration, resource-server scopes, and a throttled `$default` stage are defined. No API routes are integrated while the shared Lambda authorization wrapper is absent. Do not attach business handlers until each request requires API Gateway `token_use=access` and `sub`, loads the active Users profile, enforces role/approval/ownership, and ignores supplied owner IDs. CORS is exact-origin only.
- **Lambdas:** Node.js 22 `NodejsFunction` foundations for profile bootstrap, donations, shelter requests, matching, reservations, deliveries, and proof. API routes use scoped API Gateway invoke permissions. Domain behavior is intentionally not implemented.
- **S3:** private proof bucket with all Block Public Access controls, SSE-S3 encryption, bucket-owner-enforced ownership, TLS-only bucket policy, exact-origin CORS, and configured expiration under `proof/`. Versioning, ACLs, public reads, and bucket listing are disabled.
- **DynamoDB:** on-demand tables with deletion protection and retained removal policy. PITR is opt-in for cost control. No TTL is configured: the architecture makes TTL optional and prohibits treating TTL as an idempotency lock. Idempotency records need stable replay markers and retention rules before production.

The `10` requests/second and `20` burst values in the local command are synthesis examples only. Production limits must be set after workload and account quota review. The infrastructure currently has no access log destination or retention/redaction policy; configure those before live traffic.

### DynamoDB keys and indexes

Every base table uses string `PK` / `SK`. Aggregate rows use `SK=META`; `Reservations` also stores pair guards using `PK=PAIR#<requestId>#<inventoryId>`, `SK=GUARD`. GSI key attributes are string-valued and use `ALL` projection. Sparse indexes stay sparse because handlers must omit their GSI attributes when records no longer qualify.

| Table | Base key | GSI partition key / sort key |
|---|---|---|
| `Users` | `PK=USER#<sub>` / `SK=META` | GSI1 `GSI1PK=ROLE#<role>#STATUS#<status>` / `GSI1SK=<createdAt>#USER#<sub>` |
| `Donations` | `PK=DONATION#<id>` / `SK=META` | GSI1 `DONOR#<sub>` / `<createdAt>#DONATION#<id>`; GSI2 `STATUS#<status>#CATEGORY#<category>` / `<createdAt>#DONATION#<id>` |
| `Inventory` | `PK=INVENTORY#<id>` / `SK=META` | GSI1 `AVAILABLE#<category>#AREA#<serviceArea>` / `<createdAt>#INVENTORY#<id>`; GSI2 `DONATION#<donationId>` / `INVENTORY#<id>` |
| `ShelterRequests` | `PK=REQUEST#<id>` / `SK=META` | GSI1 `SHELTER#<sub>` / `<createdAt>#REQUEST#<id>`; GSI2 `MATCHABLE#CATEGORY#<category>` / `<urgencyRank>#<createdAt>#REQUEST#<id>` |
| `Reservations` | Reservation `PK=RESERVATION#<id>` / `SK=META`; pair guard `PK=PAIR#<requestId>#<inventoryId>` / `SK=GUARD` | GSI1 `VOLUNTEER#<sub>` / `<createdAt>#RESERVATION#<id>`; GSI2 `REQUEST#<requestId>` / `<createdAt>#RESERVATION#<id>`; GSI3 `INVENTORY#<inventoryId>` / `<createdAt>#RESERVATION#<id>` |
| `Deliveries` | `PK=DELIVERY#<reservationId>` / `SK=META` | GSI1 `VOLUNTEER#<sub>` / `<createdAt>#DELIVERY#<reservationId>`; GSI2 `SHELTER#<sub>` / `<createdAt>#DELIVERY#<reservationId>`; GSI3 `RESERVATION#<reservationId>` / `DELIVERY#<reservationId>` |
| `Idempotency` | `PK=ACTOR#<sub>#ROUTE#<route>` / `SK=<idempotencyKey>` | None |

Transactions remain handler responsibilities. In particular, reservation success must atomically condition inventory and request quantities, acquire the pair guard, write the deterministic reservation and idempotency result, and update versions. Confirmation, cancellation, and delivery creation must follow the Phase 3B transaction rules; CDK creates no workflow shortcut or client-side authority.

## IAM boundaries

Each Lambda has its own execution role. Policies list only the tables/indexes needed by that workflow and named DynamoDB operations. No role has `dynamodb:*`, `Scan`, or `s3:*`. The proof handler gets `s3:PutObject` and `s3:GetObject` only under `proof/*`; it has no bucket-list or delete grant. API Gateway has invoke permissions for the specific stage route integration and no data-plane permissions. The Cognito trigger can only put a profile row in `Users`. There is no Amplify hosting role in this stack.

## Deployment prerequisites and manual work

Deployment is intentionally unavailable until the AWS account is verified. Before any deployment:

1. Confirm account eligibility, Mumbai service quotas, billing contact, and an approved monthly spend ceiling; configure a budget and alerts.
2. Approve exact web domain, Cognito callback/logout URLs, preview origins, email sender, MFA/recovery, donor/shelter/volunteer approval policy, proof retention, and backup/PITR policy.
3. Review the synthesized template and every IAM policy. Create/approve a restricted deployment role and bootstrap CDK in `ap-south-1` only after explicit deployment authorization.
4. Deploy and configure Cognito hosted/managed-login domain, then wire the server-side OIDC callback and BFF. Keep the generated Cognito client secret server-only.
5. Approve production API rate and burst limits. Configure bounded CloudWatch retention and redacted API/Lambda logs. Implement and test Lambda authorization, transactions, input validation, alarms, proof upload/finalization, backup restore, and operational runbooks before real users.
6. Configure Amplify Gen 3 hosting separately. It does not deploy or own this backend.

Do not run `cdk bootstrap` or `cdk deploy` as part of local checks. There are no credentials in this project and no AWS resources have been created.

## Cost and cleanup

Synthesis creates no billable service. A defensible monthly dollar estimate needs request volume, active users, record and index sizes, proof upload/download volume and retention, backup policy, and the AWS account's current pricing/free-tier eligibility; those inputs are not available yet. Use the AWS Pricing Calculator for Mumbai and set a budget before deployment. A deployed stack can incur Cognito/email delivery, API Gateway requests, Lambda execution and CloudWatch logs, DynamoDB on-demand reads/writes and GSI storage, S3 storage/requests/egress, and optional PITR costs. Transactions consume multiple writes; failed conditional attempts can also consume capacity. The proof lifecycle expires objects after the configured retention period. No VPC, NAT Gateway, KMS key, provisioned DynamoDB capacity, stream, queue, WAF, or replication is added.

Tables, bucket, and user pool use `RETAIN` deletion behavior; tables also enable deletion protection. This reduces accidental data loss but means deleting the stack will leave resources and ongoing storage charges. Cleanup requires an explicitly reviewed data-retention decision, disabling table deletion protection, then separately deleting retained tables, bucket contents/bucket, and Cognito pool in the AWS console or a controlled change. Never use a blanket stack deletion as a cleanup assumption.
