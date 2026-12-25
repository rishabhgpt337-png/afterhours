# dwn2night

Mumbai event discovery and ticketing with moderated attendee Reels, QR entry, host analytics and earned rewards. Start with [the launch guide](LAUNCH.md) for the current access, migration and settlement requirements.

## Local development

Use Node.js 22+ and npm. Run npm ci once, then npm run dev. Visit http://127.0.0.1:3100/. Without the intended staging connection, sign-in remains unavailable. npm test uses isolated fixtures. The normal web process has no sample personas or fallback database. Run npm run typecheck and npm run build before preview.

## Supabase & Razorpay Test Setup (Production / Staging)

1. **Environment Variables**: Copy `.env.example` to `.env.local` and set `DEMO_MODE=false`.
2. **PostgreSQL & RLS**: Follow [LAUNCH.md](LAUNCH.md) for the base schema, migrations, and server access grants. Set `DATABASE_URL` to your Supabase Pooler connection string with SSL enabled.
3. **Auth & Storage**:
   - Configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.
   - Enable Email OTP / Magic Link and Google OAuth in Supabase Auth, adding `APP_URL/auth/callback` as an allowed redirect URL.
   - Create a public `event-covers` storage bucket (3 MB max, `image/jpeg`, `image/png`, `image/webp`).
4. **Payments**. Real settlement and gateway calls are disabled. See [the provider requirements](LAUNCH.md) before considering a separate integration.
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
