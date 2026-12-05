# Agora Platform Architecture

## Current application

Agora is currently a single Next.js 15 App Router application backed by Firebase Authentication, Cloud Firestore, Firebase Storage, and Firebase Admin SDK. Buyer, seller, and Super Admin experiences share one web application. Capacitor currently packages one marketplace Android application.

The existing seller model is stored under `sellers/{sellerId}` with nested products, orders, customers, messages, and payout methods. Paystack is Agora's payment provider. Order and Premium subscription payments are initialized and verified by server routes; the browser never decides whether payment succeeded or activates a paid plan.

## Identity and capabilities

Firebase `uid` is the canonical identity across all Agora applications. Capabilities belong to the identity, but client-provided capability values are never authorization. Server operations must verify the Firebase token, capability status, resource ownership, and current resource state.

Existing verified accounts remain supported. New marketplace accounts must complete server-validated email OTP before Agora creates a secure marketplace session or grants protected Firestore access. Super Admin authentication requires a verified email, a provisioned `super_admin` role, and a Firebase TOTP second-factor sign-in. The server verifies the TOTP sign-in claim before creating an Admin session, and Firestore rules require the same claim for Super Admin data access. Newly enrolled administrators must sign in again with an authenticator code before receiving a protected session.

### Marketplace email verification

Email/password and new Google sign-ups use a six-digit, ten-minute code delivered server-side through Resend. The Admin SDK stores only a salted HMAC challenge, tracks attempts and resend cooldowns in Firestore, and updates Firebase email verification only after successful code validation. New accounts are gated with the `agora_email_otp_required` and `agora_email_otp_verified` custom claims; secure session creation, marketplace server guards, and Firestore rules enforce the gate. Existing verified profiles are grandfathered during Google sign-in.

Delivery requires `RESEND_API_KEY`, a verified `EMAIL_FROM` sender, a 32-character-or-longer `EMAIL_OTP_HMAC_SECRET`, and the public HTTPS `AGORA_APP_URL` in production. Firebase Admin credentials remain server-only.

The shared type layer now includes:

- `UserCapabilities` for buyer, seller, rider, and admin capabilities.
- `CapabilityStatus` for approval and suspension workflows.
- `RiderProfile` with `AGORA` and `STORE` rider types.
- Expanded seller lifecycle statuses.

Specialized profile records should use these paths:

```text
users/{uid}
sellerProfiles/{uid}
riderProfiles/{uid}
```

Existing `sellers/{sellerId}` records remain supported until seller data is migrated safely.

## Canonical commerce and delivery model

The target model separates commercial and logistics concerns:

```text
Order -> Shipment -> Delivery -> RiderAssignment
```

Proposed top-level collections:

```text
orders/{orderId}
shipments/{shipmentId}
deliveries/{deliveryId}
deliveries/{deliveryId}/events/{eventId}
deliveries/{deliveryId}/attempts/{attemptId}
deliveries/{deliveryId}/assignments/{assignmentId}
deliveryZones/{zoneId}
deliveryPricing/{pricingVersionId}
deliveryProviders/{providerId}
riderEarnings/{earningId}
notifications/{notificationId}
auditLogs/{logId}
```

An order may contain multiple shipments. A shipment normally groups items from one seller or fulfillment source. A delivery is the transport operation and has one provider: `AGORA`, `STORE`, `PARTNER`, or `PICKUP`.

The shared delivery state machine is implemented in `src/lib/delivery/state-machine.ts`. It is pure and side-effect free so server actions, API routes, tests, seller views, rider views, and admin tools can all use the same transition rules.

## Security boundary

Sensitive operations must move behind server actions or API routes before Firestore rules are tightened:

- Confirming paid orders.
- Calculating and charging delivery fees.
- Creating shipments and deliveries.
- Assigning or accepting riders.
- Pickup, arrival, failure, cancellation, and completion transitions.
- OTP verification and proof-of-delivery storage.
- Rider earnings and seller settlement records.

The initial server-only guards live in `src/lib/server/authorization.ts`. They resolve seller ownership and approved rider status through the Admin SDK. They are intentionally not wired into legacy client writes yet; each sensitive flow should migrate to these guards before its Firestore permissions are narrowed.

Every command must validate authentication, capability approval, resource ownership, current state, and an idempotency key where duplicate requests could create financial or operational side effects.

## Rider onboarding and document review

Rider applications use the existing Firebase Auth UID and the canonical `riderProfiles/{uid}` record. Application submission, document metadata registration, administrative review, and approval run through trusted API handlers; clients cannot write rider profiles or review status directly. A buyer or seller keeps those existing capabilities while applying, and rider approval does not set Firebase custom claims.

The `rider-private/{uid}/{documentId}` Storage prefix is private; direct client reads and writes are denied. Applicants can upload and download only their own files through authenticated API routes, while authorized Super Admin previews use a separate protected endpoint. Files are limited to PDF, JPEG, PNG, or WebP and 4 MB. Uploads are multipart POSTs authenticated with the existing Firebase ID token; the server checks the application state, verifies the content signature, generates the object ID, and writes with Firebase Admin without generating a Firebase download token. Both download flows stream the bytes without exposing a Firebase download URL. Firebase Admin SDK operations bypass rules, so corresponding ownership, state, and file validation are enforced in the API.

The `systemSettings/riderVerification` document contains configurable document requirements. The checklist is empty by default: the repository has no approved legal/business document types, expiry rules, or service-zone options. No service zone is collected until those options are approved. An authorized Super Admin must configure document requirements after business approval. Uploaded files remain pending until administratively reviewed; approval requires all enabled mandatory requirements to have an accepted document. This is administrative document review, not independent identity verification. Server-side document streaming requires `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` (or `FIREBASE_ADMIN_STORAGE_BUCKET`) to identify the existing Firebase Storage bucket.

## Migration phases

1. Add shared capabilities, profiles, delivery types, and the pure state machine.
2. Add server authorization helpers and rider/seller profile persistence.
3. Add server-side order confirmation and delivery quote endpoints while preserving legacy reads.
4. Create shipments and deliveries for new orders through the Delivery Engine.
5. Tighten Firestore rules after sensitive writes no longer come directly from clients.
6. Add Seller Delivery Center and store rider invitations.
7. Extend Rider onboarding with document review; delivery requests, pickup, navigation, OTP, and earnings remain later work.
8. Add buyer delivery selection and order tracking.
9. Add Admin logistics views with server-side pagination.
10. Add real-time delivery events, notifications, maps, deep links, and separate Capacitor app profiles.

Each phase must run TypeScript, lint, production build, and focused security/regression tests before the next phase begins.

## Capacitor strategy

Keep shared web source and select the native identity at build time:

```text
marketplace: com.agora.market
seller:      com.agora.seller
rider:       com.agora.rider
```

The profiles should control app name, icon, splash, permissions, deep links, and push configuration. GPS/background location permissions belong only to the rider profile.

## Paystack payment foundation

Buyer orders and seller Premium subscriptions use Paystack. The server calculates the expected amount and currency, initializes the transaction, verifies its status and reference with Paystack, and finalizes fulfillment or subscription activation idempotently. Signed Paystack webhooks use the same finalizers as authenticated buyer verification. Client-side seller writes cannot grant a paid subscription; Basic-plan changes also go through an authenticated server route.

Required server environment variables:

```text
AGORA_ENVIRONMENT=development|staging|production
PAYSTACK_MODE=test|live
AGORA_APP_URL=https://...
PAYSTACK_SECRET_KEY=...
NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY=...
```

The webhook signature is verified using `PAYSTACK_SECRET_KEY`. Paystack key prefixes must match `PAYSTACK_MODE`; development/staging accepts test keys only, and production accepts live keys only. The Paystack secret must never use a `NEXT_PUBLIC_` prefix, appear in Firestore, or be returned from an API route. The authenticated `/api/payments/paystack/status` route only returns safe configuration presence and currency information. Configure the Paystack dashboard webhook to target `/api/payments/paystack/webhook`; see [staging and production readiness](./paystack-staging-readiness.md) for the preflight, deployment checklist, and gates.
