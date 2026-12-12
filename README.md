# Afterhours — Mumbai Nightlife & Event Ticketing

Afterhours is a full-stack nightlife discovery, VIP table booking, private house-party guestlist, promoter referral, and QR door check-in platform built for Mumbai.

## Key Capabilities

- **Mumbai Discovery (`/`, `/events`, `/clubs`)**: Filter by Mumbai neighborhoods (`Bandra West`, `Juhu`, `Lower Parel`, `Worli`, `Andheri`, `Colaba`, `Khar`, `Powai`), music genres, categories, date windows, and price tiers.
- **Private House-Party Privacy**: Events marked `is_private` display neighborhood area only (`area`) in public listings and detail pages; exact street addresses (`venue_address`) are locked server-side until host approval and confirmed payment (`getUnlockedPrivateAddress`).
- **Integer-Paise Checkout & Razorpay Route (`/events/[slug]/checkout`)**: Server-side fee calculation with discount codes (`AFTER10`, `BANDRA200`, `VIP500`), promoter referral tracking (`KABIR20`, etc.), 15-minute inventory reservation holds, Razorpay Route `on_hold` payouts, and HMAC-SHA256 verified webhooks (`/api/webhook`).
- **QR Ticket Wallet & Offline Door Scanner (`/account/tickets`, `/host`, `/club`)**: HMAC-signed `AH1.<ticketId>.<eventId>.<hmac>` passes, `.ics` calendar export, ticket transfers, self-serve policy refunds, and `@zxing/browser` camera/offline-queue door check-in (`/api/checkin`).
- **Admin Console (`/admin/*`)**: Platform overview, 85+ user management, club & host KYC verification queues, event moderation, payout approvals & admin refunds, safety reports + audit log viewer, and live `platform_config` pricing controls.

---

## Local Quickstart (Demo Mode)

Requires **Node.js 22+** and **npm**.

```sh
npm ci
npm run dev
```

Open [http://127.0.0.1:3100](http://127.0.0.1:3100).

When `DATABASE_URL` is omitted (or `DEMO_MODE=true`), Afterhours boots automatically against local **PGlite** (`.data/local`) seeded from `db/schema.sql` and `db/seed.sql` with:
- **6 Mumbai clubs**: Kitty Su Mumbai, Aer, Trilogy, Escobar, antiSOCIAL, Bonobo
- **20 Mumbai events**: club nights, 8 house parties (including private invite/approval events), college fest, rooftop sundowner, pool party, music festival, and 3 past events
- **85 profiles**: 50 attendees, 10 hosts, 15 promoters, 4 club owners, 4 door staff, 2 admins

### Seeded Demo Personas

Switch roles anytime via the header role switcher or `/auth`:

| Persona | Role | ID | Highlights |
| --- | --- | --- | --- |
| **Aarav Mehta** | `attendee` | `demo-attendee` | Confirmed QR tickets, unlocked Pali Hill address, favorites |
| **Ananya Verma** | `host` | `demo-host` | Pali Hill Rooftop Afterhours, pending guest approvals, door scanner |
| **Vikramaditya Oberoi** | `club_owner` | `demo-club-owner` | Kitty Su & Aer, VIP tables, staff, analytics, payouts |
| **Kabir Malhotra** | `promoter` | `demo-promoter` | Referral code `KABIR20`, live commission ledger |
| **Rohan Sawant** | `staff` | `demo-staff` | Door QR scanner & offline check-in mode |
| **Siddharth Rao** | `admin` | `demo-admin` | Full `/admin` console, KYC queues, payout releases, fee settings |

---

## Scripts

```sh
npm run dev        # Start Next.js dev server at http://127.0.0.1:3100
npm run typecheck  # Run TypeScript strict typecheck (tsc --noEmit)
npm test           # Run automated test suite (tsx --test tests/*.test.ts)
npm run build      # Production Next.js build
npm start          # Serve production build on port 3100
```

---

## Supabase & Razorpay Test Setup (Production / Staging)

1. **Environment Variables**: Copy `.env.example` to `.env.local` and set `DEMO_MODE=false`.
2. **PostgreSQL & RLS**: Run `db/schema.sql` in the Supabase SQL Editor (creates all 21 tables, indexes, and RLS policies). Set `DATABASE_URL` to your Supabase Pooler connection string with SSL enabled.
3. **Auth & Storage**:
   - Configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.
   - Enable Email OTP / Magic Link and Google OAuth in Supabase Auth, adding `APP_URL/auth/callback` as an allowed redirect URL.
   - Create a public `event-covers` storage bucket (3 MB max, `image/jpeg`, `image/png`, `image/webp`).
4. **Razorpay & Route**:
   - Set **test-mode** `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`.
   - Enable Razorpay Route linked accounts for club owners/hosts (`acc_...`).
   - Point a Razorpay webhook to `https://<your-domain>/api/webhook` subscribed to `payment.captured`, `transfer.processed`, `transfer.failed`, `refund.processed`, and `refund.failed`.
5. **QR Signing Secret**: Set `TICKET_SECRET` to a random 32+ character string before deploying.

### Environment Variables Reference

| Variable | Purpose |
| --- | --- |
| `DEMO_MODE` | `true` for local PGlite sandbox; `false` in production. |
| `APP_URL` | Canonical origin (`http://127.0.0.1:3100` locally) for CSRF origin checks and OAuth callbacks. |
| `DATABASE_URL` | PostgreSQL / Supabase connection string. |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase client publishable/anon key. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only key for Storage uploads and server operations. |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Razorpay API credentials (only `KEY_ID` is exposed to Checkout). |
| `RAZORPAY_WEBHOOK_SECRET` | Secret for HMAC-SHA256 webhook signature verification. |
| `TICKET_SECRET` | Secret for HMAC-SHA256 signing of `AH1` QR ticket payloads. |
| `RESEND_API_KEY`, `TICKET_FROM_EMAIL` | Optional Resend credentials for ticket confirmation emails. |

---

## Project Structure

- `app/` — App Router pages (`admin/*`, `account/*`, `events/*`, `clubs/*`, `host/*`, `club/*`, `promoter/*`, `auth/*`) and API Route Handlers (`app/api/*`).
- `components/` — UI primitives (`components/ui/*`), shells (`components/layout/*`), shared cards/scanner (`components/shared/*`), and domain clients (`components/admin/*`, etc.).
- `lib/` — DB adapter (`db.ts`), auth/RBAC (`auth.ts`), discovery & privacy queries (`events.ts`), paise checkout & Razorpay lifecycle (`payments.ts`), QR signing & check-in (`qr.ts`), `.ics` export (`ics.ts`), and domain types/formatters (`types.ts`).
- `db/` — `schema.sql` (21 tables + RLS + indexes) and `seed.sql` (Mumbai venues, events, users, tickets).
- `tests/` — Automated Node test suite (`tests/core.test.ts`).
- `ARCHITECTURE.md` — Deep dive on RLS, private-address isolation, payment idempotency, and QR security.
