# dwn2night release guide

## Local QA and cofounder preview

Run npm ci once from the lockfile. Run npm test, npm run typecheck, npm run build and npm run dev. Open http://127.0.0.1:3100/. The login is the first screen. Server fixtures are isolated to Node test workers. A missing database never selects the old .data directory. No production data was changed. With no configured providers, the login buttons remain unavailable and protected pages and APIs stay closed.

### Private preview setup

1. Confirm the intended Vercel team and a dedicated preview project or stable preview branch URL. Require [Vercel Authentication](https://vercel.com/docs/deployment-protection) on every preview alias before sharing. Verify a clean unauthenticated session is blocked and the two reviewers have access under the existing plan. Do not disable protection to make a callback work.
2. Use a separate, empty Supabase staging project. Run the reviewed schema and migration sequence below manually after backup. Verify zero events, profiles, orders, reels and identity records before initial login. Configure the private bucket. Never copy production data, test seeds, payment credentials or ID documents.
3. Use Preview-scoped environment variables only. Set APP_URL to the exact protected HTTPS origin, DEMO_MODE=false and PREVIEW_ALLOWED_EMAILS to the owner's and cofounder's exact comma-separated addresses. Set PREVIEW_ISOLATED=true only after confirming the isolated database, storage and provider projects. The Vercel preview rejects absent allowlists and missing isolation confirmation. Keep IDENTITY_PROVIDER_ENABLED=false. No real provider submissions or sales for preview. Do not enable preview or paid hosting until the corresponding controls have been audited.
4. Follow the Google setup below. Test a complete round trip with an authorized account, including the post-login number and birth date screen. An independent reviewer must establish valid age evidence before product access. Confirm no third account can read data, and that payment, payout and identity submission remain blocked.
5. A clean sign-in route with a 5-second introduction is expected once per tab session. Reduced motion skips the introduction. Returning navigation must not replay it. A static poster remains when data-saving is detected. The clip is decorative only.

## Sign-in and eligibility

Both Google and email use server-side Supabase PKCE. Google Cloud redirects to the Supabase project, which then redirects to APP_URL/auth/callback. A same-site HTTP-only cookie stores the internal return path. Configure an exact application callback without wildcards. Never redirect Google directly to the application callback.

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

## Host identity evidence

Before enabling host applications, obtain separate consent for the approved review method. Provide a non-Aadhaar manual alternative. Manual review is performed outside the app by an independent reviewer. Record the verified age band, verified contact and phone, identity, business, KYC, legal beneficiary, venue and policy decisions with opaque case references. Never place ID images, government numbers, account numbers, credentials or biometrics in any field. Host role alone cannot approve sales.

No Aadhaar or government service is connected. Do not accept an uploaded ID photograph or treat a valid digital signature as proof that the applicant is the holder. Obtain appropriate legal review and provider authorization before contemplating an Aadhaar integration. See the [UIDAI regulations](https://uidai.gov.in/images/The_Aadhaar_Authentication_and_Offline_Verifications_Regulations_2021-_Clean_copy-30122025.pdf) and [OVSE playbook](https://www.uidai.gov.in/images/OVSE_Playbook.pdf).

Provider initiation remains manual. Outside preview only, an approved provider adapter would require IDENTITY_PROVIDER_ENABLED=true and a server-only IDENTITY_WEBHOOK_SECRET of at least 32 random bytes. The POST /api/host/identity/callback contract uses a Unix seconds x-identity-timestamp, a five-minute freshness window and lowercase hex x-identity-signature for HMAC-SHA256 of timestamp, a period and the exact JSON bytes. Each eventId is a unique UUID and reference is the consented case UUID. A verified status requires true identityVerified, phoneVerified and contactVerified plus integer minimumAge meeting the event threshold. Rejected and revoked outcomes contain only eventId, reference and status. Unexpected fields, replay and stale cases are rejected. No provider outcome replaces independent business, account or venue review.

## Login media

The decorative edits use the [Pexels license](https://www.pexels.com/license/). They do not represent dwn2night attendees or endorsements. Only video-only renditions were acquired after inspecting track metadata. Both outputs are H.264, 24 fps, 288 frames, eight 36-frame shots and no audio stream. The last crowd cut runs into the opening shot across the loop. Mobile uses 576 by 1024, desktop 1152 by 648. Each has a WebP poster.

- [Colin Jones, crowd at a concert](https://www.pexels.com/video/a-crowd-of-people-at-a-concert-16501141/) opens and closes the edit.
- [Yan Krukau, dancing in front of a DJ](https://www.pexels.com/video/people-dancing-in-front-of-a-dj-9003388/) supplies shots 2, 5 and 7.
- [StefWithAnF, nightclub dancer](https://www.pexels.com/video/a-woman-dancing-in-a-nightclub-3582892/) supplies shot 3.
- [Alena Darmel, party people](https://www.pexels.com/video/party-people-dancing-in-a-club-7722388/) supplies shots 4 and 6.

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
\i db/identity.sql
\i db/server-access.sql
COMMIT;
```

4. The last script targets Supabase roles. It removes public, anon and authenticated table grants across the app. This prevents direct client access to private addresses, self-assigned roles, order edits and fabricated check-ins. Migrate any direct clients first. Check inherited grants, security-definer functions and views separately. Keep public APIs disabled for these tables. For vanilla Postgres, apply equivalent restrictions to its web roles. Use a dedicated trusted server connection with required table access under RLS. Verify that ordinary authenticated clients cannot read private rows or mutate protected records directly.
5. Set DEMO_MODE=false, DATABASE_URL over TLS, APP_URL to the exact HTTPS origin, NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Configure Auth redirect URLs, QR and gateway secrets per README in a secret manager. Keep SUPABASE_SERVICE_ROLE_KEY server-only. Test with staging accounts and gateway test mode. Verify webhook signatures, role denial, private address redaction and duplicate QR rejection before release.
6. Production migration is manual after staging sign-off and backup. Roll back application code first if necessary. Preserve additive data and restore only reviewed grants from backup. Never drop tables for rollback.

## Private video storage

Create a Supabase Storage bucket named event-reels with Public disabled. Limit to 25,000,000 bytes per object and allow only video/mp4 and video/webm. Check the project-wide limit too. No anonymous or authenticated object policies should allow listing, reading, writing, updating or deleting these objects, including wildcard policies. Disable public CDN paths. Test that direct object requests fail. Keep the service credential off clients.

A verified public-event attendee grants rights and consent, then the server issues a signed upload for a random, non-overwriting key. The browser uploads directly. Finalization verifies object metadata, size and file signature by downloading the object server-side. Moderators must watch the clip, check consent, faces, location, audio rights, duration and safety before approval. The browser checks 90 seconds. There is no server duration probe, malware scanner or transcoder. Test MP4 and WebM on target devices. Node tests use a 3,000,000-byte database fixture limit. Both modes allow five submissions per account per rolling day.

Review pending and reported content in the admin Review tab on /. Withdrawal revokes new feed access. An already issued signed playback URL may work for five minutes, and downloaded copies cannot be recalled. Before enabling uploads, assign moderation coverage and a retention owner. Schedule reconciliation of uploading rows older than the signed upload lifetime, rejected, withdrawn and orphaned objects. Recheck status under lock before expiring uploads and delete via the Storage API after token expiry, subject to any retention holds. Audit failed deletions and retry. Cleanup is operational and is not scheduled by this build.

Budget using decimal GB. 1,000 maximum-size retained clips occupy 25 GB. 10,000 complete plays transfer up to 250 GB before replays, retries and caching. Verification of 1,000 such uploads transfers another 25 GB plus moderator previews. Pending and rejected files consume storage until removed. Monthly incremental cost equals billable GB-months times the project storage rate plus billable cached and uncached egress at their respective rates, compute and other applicable plan charges. Check the project's included quotas and current rates, set alerts and cap submissions before launch.

## Host operations

Use /host/analytics for organizer or club-owner aggregates. Tag links with ?source=instagram or ?source=external. Reels and discovery use reels and discovery. Tags are estimates. Unknown historical sources stay unattributed. Approved or paid promoter referrals take precedence. Confirmed gross and organizer amounts are order snapshots. Hosts see aggregate pending totals. Only the buyer can resume an eligible unexpired checkout through /account/bookings. No messages are sent.

Use the independent completion review on /host/safety for paid events. Never bypass its evidence checks. A trusted operator must verify completion and attendance before marking free events completed. There is no automatic completion job. At least 24 hours after the end, use Check earned points on /host/rewards. Three distinct verified non-host ticket buyers with qualifying scans are required. Each account counts once per event. Points are 50 plus 2 per qualifying account up to 50 accounts, plus 5 per qualifying post-check-in review of four or five stars up to ten reviews. Consecutive qualifying calendar months in Mumbai earn 25 extra points for each subsequent month. Refresh reconciles cancellations and refunds through ledger adjustments. Eligibility is rechecked when requesting and fulfilling rewards.

Leave host_reward_catalog empty until inventory is funded. A trusted operator enters a stable unique id, title, description, positive cost_points, stock_remaining and active flag after arranging fulfilment. Deactivate before changing inventory. Requests reserve stock and debit points. Admins review requested rows and use the authenticated same-origin POST /api/host/rewards action resolve with redemptionId and status cancelled or fulfilled. Cancel to restore stock and points. Coordinate fulfilment separately and record each handoff once. No automatic dispatch or payouts. Demo blocks redemption and fulfilment.

## Supervised staging review

The optional ops/review-age.sql statement is for a trusted database operator only. It is not a migration or a web endpoint. No provider or reviewer is enrolled by deploying code. Keep access pending without an independent trained reviewer and a secure, authenticated operator channel.

1. The reviewer must personally match the adult to valid photo ID, check the declared birthday and observe the signed-in applicant refresh their screen. Accept alternative ID. Never photograph, copy, log or transmit ID details.
2. The operator independently authenticates the reviewer, binds their existing admin profile from the staff roster and resolves the applicant profile from the confirmed account. Never trust a reviewer ID supplied by the applicant. Keep the database connection private and use a parameterized PostgreSQL client against staging.
3. Bind $1 to the reviewer profile ID, $2 to the applicant profile ID, $3 to the live uppercase screen reference and $4 to IN_PERSON_MATCH_18_PLUS only after the reviewer attests all checks. The five-minute reference is a locator, never evidence. The statement checks separate roles and active accounts, records a 30-day minimum age of 18 and returns one audit ID. Zero rows means no approval. Refresh the screen if the time window rolled over.
4. Select Check status. This does not grant host privileges, verify phone ownership, satisfy higher event age limits or replace the venue check. Escalate corrections or revocations to the restricted operator and keep an audit trail. Never issue approvals for testing.
