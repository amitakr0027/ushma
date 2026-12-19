# Ushma

**Warmth that reaches everyone.** Ushma is a mobile-first community winter relief experience built with Next.js, TypeScript and Tailwind CSS.

## What is in this workspace

The public landing page remains intact. The app also includes sign-in and registration preview screens plus workspaces for donors, shelters, volunteers and administrators. The dashboards share a session-only demo workspace so the main donor → shelter → volunteer → receipt flow can be previewed across routes. Changes reset on reload and are not sent to a service. Sample records and all admin totals are labelled as demo data.

There is no authentication, authorization, durable storage or AWS integration yet. Login and registration do not create sessions or accounts. Dashboard routes are intentionally open previews, not protected routes. The demo matching and allocation behavior runs in browser memory and does not provide the atomicity or security guarantees required in production. No AWS services have been created or deployed.

## Local development

Requires Node.js 20.19 or later (or 22.13 or later) and npm. These versions meet the framework and lint tool engine requirements.

```sh
npm install
npm run dev
```

Open http://localhost:3000. The public and application layouts use responsive rules for mobile, tablet and desktop screens. Dashboard tables turn into labelled cards on narrow screens, and the sidebar becomes a keyboard-accessible mobile drawer.

Other project commands:

```sh
npm run lint
npm run build
```

## Preview walkthrough

1. Open **Give warmth** in the top navigation.
2. Select **List something to share** and submit an item, count and neighbourhood.
3. See the new item appear at the top of the community preview with a confirmation message.
4. Use the community filter to switch between all sample listings and available listings.
5. Resize to a narrow phone width and open the menu to check the mobile layout.

### Donor → shelter → volunteer → receipt

1. Open `/dashboard/donor`, add a donation (for example, **Jackets**) and a pickup location.
2. Open `/dashboard/shelter`, create a request for the same category, then review its category match.
3. Open `/dashboard/volunteer`, claim the matched assignment, and advance it through pickup, transit and delivered.
4. Choose an image file if you want to see the proof selection state. The image stays local and is not uploaded.
5. Open `/dashboard/shelter` and confirm receipt. Check the changed status in the volunteer and donor previews.
6. Open `/dashboard/admin` to review illustrative aggregate numbers and the current preview inventory.

Reloading the page resets every preview interaction. Use `/dashboard` to choose any role. `/login` and `/register` show the future entry screens; submitting them explains that Cognito is disconnected and never sends credentials.

## Frontend and integration boundaries

- Domain models live in `src/types`; workflow validation and UTC formatting are under `src/lib`.
- `AuthProvider` in `src/lib/auth` defines the Cognito-facing contract without a fake sign-in implementation.
- `UshmaService` in `src/lib/services/contracts.ts` is the typed application API. `createUshmaApiService` maps it to future API Gateway endpoints through `src/lib/api/client.ts`.
- Dashboard views depend on the `WorkspaceStore` view-model contract through `useWorkspace`. `DemoWorkspaceProvider` supplies the session-only preview implementation; a production provider can adapt `UshmaService` without changing the role screens.
- The future API adapter calls same-origin Next.js BFF routes. Cognito tokens stay in server-set HttpOnly cookies; API Gateway and Lambda remain responsible for token and profile authorization checks. Server-only OAuth configuration is documented in `.env.example` and `docs/phase-5b-1-api-auth-foundation.md`.
- Proof selection is a local filename preview. The S3 contract expects a short-lived upload URL; this project does not request or use one yet.

## Design and accessibility

The interface uses warm cream and muted terracotta with quiet sage and blue accents. It preserves visible keyboard focus, uses touch-sized controls, traps and restores focus in dialogs and the mobile drawer, closes them with Escape, includes reduced-motion support, and reflows tables into labelled cards. Decorative landing artwork is drawn with CSS, so the public page does not rely on remote images.

## Planned production architecture

The target design in the supplied brief is Cognito for identity, API Gateway and Lambda for authorization and business operations, DynamoDB for community records and atomic reservations, and private S3 uploads for delivery proof. Production credentials and secrets belong in server-side environment configuration and AWS IAM, never in browser code. These pieces need to be implemented and reviewed before the preview can accept real users or donations.

```mermaid
flowchart LR
  Donor[Donor] --> Web[Next.js web app]
  Shelter[Shelter / NGO] --> Web
  Volunteer[Volunteer] --> Web
  Web --> Auth[Amazon Cognito]
  Web --> API[API Gateway]
  API --> Lambda[Lambda authorization and workflows]
  Lambda --> DB[(DynamoDB)]
  Lambda --> S3[Private S3 proof uploads]
```

## AWS and deployment

There is no deployed environment or AWS infrastructure in AWS yet. A local CDK foundation now lives in [`infrastructure/README.md`](infrastructure/README.md) for the approved `ap-south-1` (Mumbai) architecture. The Phase 5B.1 local OAuth/BFF and API contract foundation is documented in [`docs/phase-5b-1-api-auth-foundation.md`](docs/phase-5b-1-api-auth-foundation.md); it does not make AWS authentication or domain workflows live. `.env.example` contains empty server-only configuration names and no credentials. Authoritative matching and atomic inventory reservations remain future integration work.
