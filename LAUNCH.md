# dwn2night release guide

## Local QA

Run npm ci once from the lockfile, then npm test, npm run typecheck, npm run build and npm run dev. Open http://127.0.0.1:3100/ to sign in and open the feed, /discover for the original home and /events for search. The desktop demo menu switches roles. Test only with demo data. Never expose the dev server publicly.

Local development with no database URL and DEMO_MODE unset or true creates .data/local. Only a fresh public schema receives schema.sql and seed.sql. The feature migrations and local fixtures run on local start. If a legacy local schema fails, preserve the directory and use a fresh isolated checkout. Production never initializes a database or falls back to demo identities. DEMO_MODE=true with an external connection or in production fails closed.

## Sign-in and eligibility

Open http://127.0.0.1:3100 in development. Start with a sample email, a valid-format number and a fictional adult date. This is a local simulation. No email or SMS is sent. Demo sessions expire after eight hours. Change demo role from Profile after setup. Use Reset Demo to sign out. Profile, booking, venue and media routes require a completed session, including API calls. Public access is limited to sign-in, legal and help pages, static assets and the signed webhook entry.

1. On a private HTTPS staging deployment set APP_URL to the exact canonical origin without a trailing slash. The Next proxy must be able to reach this origin's uncached /api/login endpoint. Restrict trusted reverse proxies and reject other Host headers. Set SUPPORT_EMAIL to a monitored address. Configure database and Supabase keys as below. Never set a secret in a public variable.
2. In Supabase Authentication enable email with Confirm email on, disable anonymous access and configure transactional SMTP, abuse controls and rate limits. Use the default confirmation link with the PKCE flow. The same browser that starts the request must open the link. This is passwordless. No normal SMS OTP, passwords or password-reset flows are needed.
3. In Google Cloud configure branding, consent and test accounts. Create a web OAuth client. Add the exact site origin to authorized JavaScript origins. Under authorized redirect URIs paste the provider callback shown by Supabase, normally https://PROJECT_REF.supabase.co/auth/v1/callback. Under Supabase Authentication → Providers → Google enter the client ID and secret, then enable Google. Set the Supabase Site URL to APP_URL. Allow only this site's /auth/callback as the application callback. Use separate projects and credentials for staging and production. See [Supabase Google setup](https://supabase.com/docs/guides/auth/social-login/auth-google) and [redirect URL configuration](https://supabase.com/docs/guides/auth/redirect-urls).
4. Test email and Google in staging, including cancellation, invalid PKCE, expired links, cross-account sessions, forged redirects, revoked access, unconfirmed email and sign-out. Both methods require a provider-confirmed email. The server parses a valid international number, stored privately in E.164 format. Ownership remains unverified.
5. In production, self-declaration is insufficient. An incomplete account has no product access. Onboarding creates a private account_assurance row. No browser action may populate verified_min_age, verified_at or expires_at. A contracted age provider or trained independent reviewer must verify a match to the person, bind the result to the correct authenticated account and record only a minimum age band and validity period through a trusted server integration. This integration is not connected. Accounts stay pending until valid evidence exists. Revoke stale decisions, restrict reviewer access, provide a private correction and appeal process, and establish deletion periods for DOB and phone. Never request Aadhaar, identity numbers, photo uploads or scans.
6. Review existing event minimums below 18, correct each with its venue and validate events_age_restriction_check before opening listings. The app floor is 18 and the event form supports 18 or 21. Only use event settings sufficient for the venue. Verify local licensing, permits, age limits and restrictions with the relevant authorities before listing. The app does not authorize alcohol sales. Require an independent door reviewer with an active scanner or manager assignment, or independent admin. Check the original photo ID in person against the guest and the event minimum every time. Keep offline scans provisional until the server confirms entry.

## Payment and host safeguards

Production paid checkout, refund, payout and receipt processing are intentionally blocked, even if API credentials exist. No real provider implementation is active. Legacy published listings need an independent audit and must be paused before accepting traffic. Seeded sample clearances are demo-only. Never run age-demo.sql or host-safety-demo.sql on hosted systems.

- Hosts submit paid drafts and private references at /host/safety. Independently verify host identity, business registration as applicable, payment provider KYC, legal payout beneficiary, venue permission, event times, contact, refund and cancellation policy, permits and capacity. Keep supporting documents with restricted providers. A user role alone grants no clearance. A different admin must verify the references. Never publish them.
- The buyer can report fraud, a cancellation or a no-show through Profile → Orders, retain their receipt and contact Support for appeal. Investigate independently and document proof. In the mock workflow, hold unresolved complaints and mismatches. Confirmed event cancellation triggers simulated reversal and refund handling. Escalate already settled transactions for provider reconciliation.
- The demo release test requires verified captured funds, a matching beneficiary, event completion evidence accepted by an independent reviewer, at least two independent verified buyers with scans and attendance confirmations, no unresolved hold and at least 48 hours after the end. Only an admin can act. This policy is a proposed minimum, subject to the provider agreement. Missing evidence keeps settlement on hold.
- Before enabling real payments, arrange provider-managed linked accounts, KYC, delayed settlement, reconciliation, refund, reversal and dispute handling. Review [Razorpay Route](https://razorpay.com/route/) and [Route webhooks](https://razorpay.com/docs/webhooks/route/). Implement and separately audit provider APIs and signed webhook processing, including event retries, out-of-order deliveries, account changes, amount and currency mismatches, post-payout reversals, timeouts and settlement failures. Never treat a browser success screen as a receipt. Do not collect money into an app wallet.

## Login media

Original procedural club-light animation built for this QA app. No Pinterest downloads, stock footage, identifiable people, third-party marks or music. The eight hard cuts use 36 frames per shot at 24 fps, 720 × 1280 H.264, 12 seconds total. The MP4 contains only video. The WebP poster is used for reduced motion and low-data fallback. It illustrates the login background and is never inserted into the attendee feed.

## Hosted database

1. Back up the database including roles and grants. Verify restoration on a private staging copy. Inventory PostgREST consumers, views, RPCs and other clients using direct grants. Review all migrations against the deployed schema and data before running them.
2. On a new dedicated database only, review and run db/schema.sql. For an existing database, verify the base tables and types match first. Reconcile any differences manually. Never use seed.sql on a hosted database.
3. Use a trusted migration connection from the repository root. In psql, with the intended staging database already selected, run the following. Check the database name first. Stop on errors and roll back any open failed transaction.

```sql
SELECT current_database(), current_user;
\set ON_ERROR_STOP on
BEGIN;
\i db/reels.sql
\i db/host-rewards.sql
\i db/host-analytics.sql
\i db/age.sql
\i db/payments.sql
\i db/host-safety.sql
\i db/server-access.sql
COMMIT;
```

4. The last script targets Supabase roles. It removes public, anon and authenticated table grants across the app. This prevents direct client access to private addresses, self-assigned roles, order edits and fabricated check-ins. Migrate any direct clients first. Check inherited grants, security-definer functions and views separately. Keep public APIs disabled for these tables. For vanilla Postgres, apply equivalent restrictions to its web roles. Use a dedicated trusted server connection with required table access under RLS. Verify that ordinary authenticated clients cannot read private rows or mutate protected records directly.
5. Set DEMO_MODE=false, DATABASE_URL over TLS, APP_URL to the exact HTTPS origin, NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Configure Auth redirect URLs, QR and gateway secrets per README in a secret manager. Keep SUPABASE_SERVICE_ROLE_KEY server-only. Test with staging accounts and gateway test mode. Verify webhook signatures, role denial, private address redaction and duplicate QR rejection before release.
6. Production migration is manual after staging sign-off and backup. Roll back application code first if necessary. Preserve additive data and restore only reviewed grants from backup. Never drop tables for rollback.

## Private video storage

Create a Supabase Storage bucket named event-reels with Public disabled. Limit to 25,000,000 bytes per object and allow only video/mp4 and video/webm. Check the project-wide limit too. No anonymous or authenticated object policies should allow listing, reading, writing, updating or deleting these objects, including wildcard policies. Disable public CDN paths. Test that direct object requests fail. Keep the service credential off clients.

A verified public-event attendee grants rights and consent, then the server issues a signed upload for a random, non-overwriting key. The browser uploads directly. Finalization verifies object metadata, size and file signature by downloading the object server-side. Moderators must watch the clip, check consent, faces, location, audio rights, duration and safety before approval. The browser checks 90 seconds. There is no server duration probe, malware scanner or transcoder. Test MP4 and WebM on target devices. Demo uses a 3,000,000-byte database fixture limit. Both modes allow five submissions per account per rolling day.

Review pending and reported content in the admin Review tab on /. Withdrawal revokes new feed access. An already issued signed playback URL may work for five minutes, and downloaded copies cannot be recalled. Before enabling uploads, assign moderation coverage and a retention owner. Schedule reconciliation of uploading rows older than the signed upload lifetime, rejected, withdrawn and orphaned objects. Recheck status under lock before expiring uploads and delete via the Storage API after token expiry, subject to any retention holds. Audit failed deletions and retry. Cleanup is operational and is not scheduled by this build.

Budget using decimal GB. 1,000 maximum-size retained clips occupy 25 GB. 10,000 complete plays transfer up to 250 GB before replays, retries and caching. Verification of 1,000 such uploads transfers another 25 GB plus moderator previews. Pending and rejected files consume storage until removed. Monthly incremental cost equals billable GB-months times the project storage rate plus billable cached and uncached egress at their respective rates, compute and other applicable plan charges. Check the project's included quotas and current rates, set alerts and cap submissions before launch.

## Host operations

Use /host/analytics for organizer or club-owner aggregates. Tag links with ?source=instagram or ?source=external. Reels and discovery use reels and discovery. Tags are estimates. Unknown historical sources stay unattributed. Approved or paid promoter referrals take precedence. Confirmed gross and organizer amounts are order snapshots. Hosts see aggregate pending totals. Only the buyer can resume an eligible unexpired checkout through /account/bookings. No messages are sent.

Use the independent completion review on /host/safety for paid events. Never bypass its evidence checks. A trusted operator must verify completion and attendance before marking free events completed. There is no automatic completion job. At least 24 hours after the end, use Check earned points on /host/rewards. Three distinct verified non-host ticket buyers with qualifying scans are required. Each account counts once per event. Points are 50 plus 2 per qualifying account up to 50 accounts, plus 5 per qualifying post-check-in review of four or five stars up to ten reviews. Consecutive qualifying calendar months in Mumbai earn 25 extra points for each subsequent month. Refresh reconciles cancellations and refunds through ledger adjustments. Eligibility is rechecked when requesting and fulfilling rewards.

Leave host_reward_catalog empty until inventory is funded. A trusted operator enters a stable unique id, title, description, positive cost_points, stock_remaining and active flag after arranging fulfilment. Deactivate before changing inventory. Requests reserve stock and debit points. Admins review requested rows and use the authenticated same-origin POST /api/host/rewards action resolve with redemptionId and status cancelled or fulfilled. Cancel to restore stock and points. Coordinate fulfilment separately and record each handoff once. No automatic dispatch or payouts. Demo blocks redemption and fulfilment.
