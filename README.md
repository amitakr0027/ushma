# Ushma

**Warmth that reaches everyone.** Ushma is a mobile-first community winter relief experience built with Next.js, TypeScript and Tailwind CSS.

## What is in this workspace

The current implementation is a responsive product preview: a public landing page, how-it-works explainer, sample community board, sample impact figures and a contribution form. The form updates the board in browser memory so the interaction can be tried without an account. It does not send or save a real donation. Sample listings and impact numbers are labelled as illustrative.

The workspace started empty. This first pass establishes the visual system and responsive experience; it does not yet implement the requested Cognito login, secured APIs, DynamoDB, S3, role dashboards, matching, reservations or delivery workflow. No AWS services have been created or deployed.

## Local development

Requires Node.js 20.19 or later (or 22.13 or later) and npm. These versions meet the framework and lint tool engine requirements.

```sh
npm install
npm run dev
```

Open http://localhost:3000. The layout is designed for screens from 320px upward, including touch-sized controls, a mobile navigation menu, stacked content and compact community cards. On wider screens, the same content opens into multi-column layouts.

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

## Design and accessibility

The interface uses warm cream and muted terracotta with quiet sage and blue accents. It preserves visible keyboard focus, uses touch-sized controls, traps and restores focus for the contribution dialog, closes the dialog with Escape, includes reduced-motion support, and reflows the community list for small touch screens. Decorative artwork is drawn with CSS, so the page does not rely on remote image assets.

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

There is no deployed environment or AWS infrastructure in this workspace yet. The intended region from the brief is `ap-south-1` (Mumbai). Before provisioning cloud resources, confirm their expected cost and configure AWS access. `.env.example` contains public client configuration placeholders only; it contains no credentials.
