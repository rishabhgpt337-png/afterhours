# Afterhours

Afterhours is a mobile-first event discovery and ticketing MVP. The local demo includes ten upcoming events and three hosts, a pre-signed-in demo account with admin access, and persistent local PostgreSQL data through PGlite.

## Run locally

Requires Node.js 22 or later and npm.

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:3100. No environment variables are needed for the local demo. Try **Boards & Banter** for a free RSVP, then open **My Tickets** to see its QR code. Use **Create** to publish a free event under the demo account and test check-in from **Host dashboard**. Demo mode skips host signup payment for local event creation.

```sh
npm run typecheck
npm test
npm run build
```

## Design credits

Afterhours' redesign follows [Unslop](https://github.com/heydamir/unslop) by [Damir Sokolovsky](https://heydamir.design/unslop), CC BY 4.0. The featured dinner photograph is by [Stefan Vibes on Unsplash](https://unsplash.com/photos/family-and-friends-at-outdoor-party-nOpSLkSuqlY).

## Project structure

- `app/` — App Router screens, auth callback, JSON actions, attendee CSV, and Razorpay webhook.
- `components/` — responsive screens and reusable UI.
- `lib/` — Drizzle/PGlite adapter, auth, authorization-aware event queries, ticket issuance, server-side fee math, gateway calls, and camera/share adapters.
- `db/schema.sql` — schema, indexes and RLS. The local seed is in `db/seed.sql`.
- `public/` — local cover images, PWA manifest, service worker and offline ticket screen.
- `tests/` — fee arithmetic, webhook signature validation, duplicate capture and concurrent inventory tests.

## Supabase and Razorpay test deployment

1. Copy `.env.example` to `.env.local`, set `DEMO_MODE=false`, and set `APP_URL` to the exact app origin. For the default local command use `http://127.0.0.1:3100`.
2. Run `db/schema.sql` in the Supabase SQL editor. Set `DATABASE_URL` to the Postgres pooler connection string with TLS. RLS uses default-deny for client roles. Authorization is enforced in server routes, which use the database connection. Keep it private. For the first administrator, sign in once, then set `users.role` to `admin` by the verified user’s UUID in SQL.
3. Enable Supabase email and Google Auth, and allow `APP_URL/auth/callback`. Supabase sends a magic link with the default email template. A template containing the token enables code entry. Create a public `event-covers` bucket with a 3 MB size limit and JPEG, PNG, and WebP types.
4. Set Razorpay **test-mode** keys, enable automatic capture and set up Route with a test linked account. The host pays the signup fee, completes KYC/bank setup via Razorpay, and submits the linked account ID for operator verification in the admin panel.
5. Configure `/api/webhook` on a public test deployment for `payment.captured`, `transfer.processed`, `transfer.failed`, `refund.processed`, and `refund.failed`. Use an independent webhook secret. Checkout success is displayed as pending until a signed capture is processed.
6. Deploy to Vercel using the Next.js preset and the same environment variables. Do not expose the local demo database or its built-in admin persona on a public deployment.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `DEMO_MODE` | Set false for real accounts and hosted PostgreSQL. |
| `APP_URL` | Exact canonical app origin for auth, browser origin checks, email and Open Graph metadata. |
| `DATABASE_URL` | Server-only Supabase PostgreSQL connection. |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase Auth configuration. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only key for event image uploads. |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Razorpay test API keys. Only the key ID is returned to Checkout. |
| `RAZORPAY_WEBHOOK_SECRET` | HMAC secret for raw webhook bodies. |
| `TICKET_SECRET` | Long random secret for ticket signatures. Rotation invalidates existing QR codes. |
| `RESEND_API_KEY`, `TICKET_FROM_EMAIL` | Optional confirmation email delivery with a verified sender. |

Money is stored as integer paise. The fee row seeds ₹499, 5% commission, and a configurable 2.36% gateway estimate. Checkout displays the total including the estimate. The order captures the pricing snapshot. Local seed covers are bundled from Unsplash.

## How to wrap this with Capacitor and publish to Play Store / App Store

Deploy the Next.js server, including auth and webhooks, to a public HTTPS origin. Capacitor cannot bundle the Next.js server as static assets. Package a web client that talks to that origin, keeping the existing API and validation on the server. Replace the camera and share adapters with Capacitor plugins. Add native OAuth return links, test Razorpay’s supported native or system-browser checkout flow, and use secure device storage for saved tickets. Push is not currently implemented.

Set distinct Android and iOS app IDs, provide native icons and privacy text for camera access, and test the approved auth, ticket, and payment flows on real devices. Build and sign the Android App Bundle with Android Studio and the iOS archive with Xcode. Submit to the Play Console and App Store Connect with privacy and data declarations, review credentials, and screening instructions.

## Current limits

- A real Razorpay capture, linked-account settlement, refund, Supabase Auth, image upload, and email delivery require external credentials and a public webhook endpoint for integration testing.
- KYC and bank verification are performed in Razorpay, with manual admin approval. The app does not collect banking documents.
- Uncertain Razorpay order/refund submissions require reconciliation rather than issuing potentially duplicate requests. Open paid orders reserve inventory until reconciled. There is no automated expiry or gateway reconciliation worker.
- Editing an event after ticket activity starts is intentionally restricted. Financial dashboard totals are before refunds. Actual payment gateway charges are not reconciled against the configured pass-through estimate.
- Offline tickets are opt-in and stored on the current device. They can be stale until the device reconnects. Check-in always requires a live connection.
- Native builds, app store submission, Vercel deployment, and production operational/legal review are outside this local build.
