# Afterhours Architecture

Afterhours is a Mumbai nightlife, club VIP table, house party, and event-ticketing platform built with Next.js 16 App Router, React 19, TypeScript (strict), Tailwind CSS v4, and PostgreSQL (Supabase in production, PGlite in local Demo Mode).

---

## 1. System Architecture & Data Flow

```text
Browser / PWA Client
  ├── Public Discovery (/ , /events, /events/[slug], /clubs, /clubs/[slug])
  ├── Checkout & Wallet (/events/[slug]/checkout, /account/tickets, /account/bookings)
  ├── Organizer & Partner Portals (/host, /club, /promoter)
  └── Admin Console (/admin, /admin/users, /admin/clubs, /admin/events, /admin/finance, /admin/reports, /admin/settings)
          │
          ▼
Next.js App Router Server Components & Route Handlers (app/api/*)
  ├── Origin CSRF Check (lib/utils.ts -> originCheck)
  ├── Session & Role Guards (lib/auth.ts -> requireUser, requireRole, isEventOrganizerOrStaff)
  ├── Domain Services (lib/events.ts, lib/payments.ts, lib/qr.ts, lib/ics.ts, lib/email.ts)
  └── Database Adapter (lib/db.ts -> database())
          ├── Production: PostgreSQL via postgres + drizzle-orm (Supabase)
          └── Demo Mode:  @electric-sql/pglite (.data/local) seeded from db/schema.sql + db/seed.sql
```

### Key Layers
- **Server Components (`app/**/page.tsx`)**: Fetch initial state directly on the server via `lib/events.ts`, `lib/auth.ts`, and `app/api/admin/admin-queries.ts`. Sensitive fields (such as private event street addresses) are filtered at the SQL projection level before any payload reaches React hydration.
- **Route Handlers (`app/api/*`)**: Validate mutations with `zod` v4, enforce `originCheck(req)` on state-changing requests, apply role/ownership checks, execute inside SQL transactions, and emit `audit_logs`.
- **Database Abstraction (`lib/db.ts`)**: Exposes a uniform `DB` interface (`query<T>(sql, params)` and `transaction(fn)`) backed by either `drizzle-orm/postgres-js` or `@electric-sql/pglite`.

---

## 2. Database Schema, Supabase RLS & Private-Address Protection

### Schema Overview (`db/schema.sql`)
21 relational tables enforce domain constraints in PostgreSQL:
- **Identity & Venues**: `profiles`, `clubs`, `club_staff`
- **Events & Inventory**: `events`, `ticket_tiers`, `vip_tables`
- **Commerce & Settlement**: `orders`, `tickets`, `promoters`, `referrals`, `payouts`, `subscriptions`, `discount_codes`
- **Community & Governance**: `reviews`, `reports`, `follows`, `favorites`, `notifications`, `audit_logs`, `platform_config`, `rate_limits`

Required performance and uniqueness indexes include:
- `events_status_city_starts_idx` on `events(status, city, starts_at)`
- `events_organizer_idx` on `events(organizer_id)`
- `orders_user_idx` on `orders(user_id)`
- `tickets.qr_code` (`UNIQUE`)
- `referrals_promoter_status_idx` on `referrals(promoter_id, status)`

### Row Level Security (RLS)
`db/schema.sql` enables `ENABLE ROW LEVEL SECURITY` on all 21 tables and defines helper functions:
- `public.current_actor_id()`: Resolves the authenticated actor from `app.user_id` or Supabase JWT claims (`request.jwt.claim.sub`).
- `public.is_admin()`: `SECURITY DEFINER` predicate verifying `role = 'admin' AND NOT suspended`.

Public read policies allow unauthenticated reads only for published, non-private events (`status = 'published' AND is_private = false`) and verified clubs (`verification_status = 'verified'`). Orders, tickets, payouts, reports, and audit logs are restricted to owners, authorized organizers/staff, or admins.

### Private-Event Street Address Protection
Mumbai house parties and vetted private gatherings (`events.is_private = true`) share only their neighborhood (`area`, e.g., `Bandra West`, `Worli`) publicly:
1. **`discoverEvents()` (`lib/events.ts`)**: Excludes `is_private = true` events by default and never selects `venue_address` or `private_invite_code` in `PUBLIC_EVENT_SELECT`.
2. **`getEventBySlugOrId()` (`lib/events.ts`)**: Uses `CASE WHEN e.is_private THEN NULL ELSE e.venue_address END` (and nulls `lat`/`lng`), setting `venue_address: null` and `has_locked_address: true` in the returned `EventDetail`.
3. **`getUnlockedPrivateAddress(eventId, userId)` (`lib/events.ts`)**: Server-only query called on `/account/tickets` and authorized event views. Returns `{ venue_name, venue_address, area, city, lat, lng }` **only** if:
   - The user passes `isEventOrganizerOrStaff(db, eventId, userId)` (organizer, club owner, active club staff, or admin), **or**
   - The user holds an `orders` row for that event with `status IN ('approved', 'confirmed')`, **or**
   - The user holds a `tickets` row for that order with `status IN ('valid', 'checked_in')`.
   Pending (`requested`) or declined orders never unlock the address.

---

## 3. Payment & Razorpay Route Lifecycle

All currency values are stored and calculated in **integer paise** (1 INR = 100 paise) in `lib/payments.ts`.

### Server-Side Fee & Discount Math (`calculateOrderAmounts`)
1. `subtotalPaise = unitPricePaise * quantity`
2. Discount validated server-side via `validateDiscountCode` (checks active flag, expiry, `max_uses`, event/club scope, `min_order_paise`, and `max_discount_paise` cap).
3. `netTicketPaise = subtotalPaise - clampedDiscount`
4. Commission rate resolves dynamically:
   `events.commission_override_bps ?? clubs.commission_bps ?? platform_config.club_commission_bps` (for club events) or `platform_config.default_commission_bps` (for independent hosts).
5. `platformFeePaise = Math.round((netTicketPaise * commissionBps) / 10000)`
6. `gatewayFeePaise = netTicketPaise > 0 ? Math.round((netTicketPaise * gatewayFeeBps) / 10000) : 0`
7. `totalPaise = netTicketPaise > 0 ? netTicketPaise + gatewayFeePaise : 0`
8. `organizerNetPaise = Math.max(0, netTicketPaise - platformFeePaise)`

### Concurrency-Safe Inventory Reservation (`createTicketOrder` / `createVipTableOrder`)
- Inside `db.transaction`, `createTicketOrder` locks the event (`FOR UPDATE OF e`) and target tier (`FOR UPDATE`) to serialize concurrent buyers.
- Available capacity is computed as:
  `tier.quantity - tier.sold_count - unexpired_holds` **and** `events.max_capacity - total_event_sold - unexpired_event_holds`.
- Paid orders enter `pending` with a 15-minute `expires_at` hold; free (`0` paise) non-approval orders confirm immediately; `approval_required` events enter `requested` until approved by the host.

### Razorpay Order, Route Hold, Webhook & Idempotency
1. **Order Creation**: Calls Razorpay `POST /v1/orders` with `amount: order.total_paise` and, when the organizer/club owner has a linked `razorpay_account_id`, attaches a Razorpay Route transfer with `on_hold: true` and `on_hold_until = max(now + 24h, starts_at + 24h)`.
2. **Webhook Signature Gate (`handleRazorpayWebhook` & `app/api/webhook/route.ts`)**:
   - Reads the raw request body (`await req.text()`) and `x-razorpay-signature`.
   - Verifies HMAC-SHA256 (`validSignature` using `crypto.timingSafeEqual`) against `RAZORPAY_WEBHOOK_SECRET` **before** opening any database connection or parsing JSON. Invalid/tampered requests immediately return `401`.
3. **Idempotent Capture (`captureOrderPayment`)**:
   - Locks the order row (`SELECT * FROM orders ... FOR UPDATE`).
   - If `order.status === 'confirmed'` with the same `gateway_payment_id`, returns the existing order immediately without re-issuing tickets, incrementing `sold_count`, duplicating promoter commissions, or creating duplicate payouts.
   - Rejects mismatched `amountPaise` with `409`.
   - Atomically marks order `confirmed`, issues signed QR `tickets`, increments `ticket_tiers.sold_count` (or `vip_tables.booked_slots`), records promoter referral (`ON CONFLICT (order_id) DO NOTHING`), and inserts an `on_hold` row into `payouts` (`hold_until = max(now, starts_at) + platform_config.payout_hold_hours`).
4. **Refunds (`requestRefund`)**:
   - Enforces `events.refund_policy_bps` and `refund_deadline_hours` (admins and cancelled events bypass deadline and receive 100% policy override).
   - Marks order & valid tickets `refunded`, restores tier/VIP slot inventory, reverses `on_hold`/`pending` payouts (`status = 'reversed'`), voids pending/approved promoter referrals, and calls Razorpay `payments/:id/refund` (`reverse_all: true`) in live mode.

---

## 4. QR Token Security & Offline Door Check-In

Implemented in `lib/qr.ts` and `/api/checkin`:
- **Token Format**: `AH1.<ticketId>.<eventId>.<hmacHex>`
- **Signing & Verification**:
  - `signTicketPayload(ticketId, eventId)` computes HMAC-SHA256 over `${ticketId}.${eventId}` using `TICKET_SECRET` (or `DEMO_TICKET_SECRET` only when `demo === true`; production fails closed with `503` if `TICKET_SECRET` is unset).
  - `verifyTicketToken(token)` validates the `AH1` prefix, 4-part structure, and 64-char hex digest via `crypto.timingSafeEqual`.
- **Atomic Door Check-In (`checkInTicket`)**:
  1. Verifies HMAC signature (`invalid_signature` if forged/tampered).
  2. Verifies `eventId` scope if scanner is locked to a specific event (`wrong_event`).
  3. Verifies staff authorization via `isEventOrganizerOrStaff(db, eventId, staffUserId)` (`unauthorized`).
  4. Locks ticket row (`SELECT ... FROM tickets ... FOR UPDATE OF t`) inside a transaction.
  5. Rejects cancelled/removed events or non-valid ticket states (`voided`, `refunded`, `transferred`).
  6. If already checked in, returns `{ valid: false, code: 'already_checked_in', message: 'Already checked in at HH:MM IST' }` formatted in `Asia/Kolkata` 24-hour time.
  7. Updates `status = 'checked_in'`, `checked_in_at = now()`, `checked_in_by = staffUserId`, and writes an immutable `ticket.checked_in` row to `audit_logs`.
- **Offline Door Resilience**: Door staff can pre-cache valid event tickets in browser `localStorage`, record scans offline while connectivity drops at basement/rooftop venues, and batch-sync queued tokens to `POST /api/checkin` once back online.

---

## 5. Demo Mode Fallback & Admin Governance

- **Demo Mode Activation**: `demo` in `lib/db.ts` is `true` when `DEMO_MODE=true` or when `DATABASE_URL` is unset (and `DEMO_MODE !== 'false'`). Local PGlite automatically initializes `.data/local` from `db/schema.sql` and `db/seed.sql` (6 Mumbai clubs, 20 events, 85 profiles, 42 QR passes, VIP tables, orders, payouts, reports, and discount codes).
- **Demo Personas**: Switching roles via the header switcher or `/auth` sets the `ah_demo_user` cookie to one of 6 seeded accounts (`demo-attendee`, `demo-host`, `demo-club-owner`, `demo-promoter`, `demo-staff`, `demo-admin`).
- **Demo Checkout**: `demoCaptureOrder()` is strictly gated behind `if (!demo) throw AppError(..., 403)` so demo captures can never be invoked in production.
- **Admin Governance (`app/api/admin/route.ts` & `app/admin/*`)**: Every admin endpoint enforces `requireRole(['admin'])`, validates payloads with `zod`, runs mutations transactionally, writes `audit_logs`, and exposes live `platform_config` pricing controls that propagate immediately into `calculateOrderAmounts()` at checkout.
