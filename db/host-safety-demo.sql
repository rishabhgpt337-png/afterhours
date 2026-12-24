-- Local mock data only. Never run against an external database.
INSERT INTO host_clearances(host_id,risk_status,provider_case,account_snapshot,reviewed_by,reviewed_at)
SELECT id,'cleared','TEST-KYC-'||id,razorpay_account_id,'demo-admin',now()
FROM profiles WHERE role IN ('host','club_owner') AND razorpay_account_id LIKE 'acc_%'
  AND id IN ('demo-host','demo-club-owner','club-owner-02','club-owner-03','club-owner-04','host-02','host-03','host-04','host-05','host-06','host-08','host-09','host-10')
ON CONFLICT DO NOTHING;
INSERT INTO paid_event_reviews(event_id,venue_case,contact,status,reviewed_by,reviewed_at)
SELECT id,'TEST-VENUE-'||id,'demo@example.invalid','approved','demo-admin',now() FROM events
WHERE id IN ('evt-kittysu-neon','evt-aer-sundowner','evt-antisocial-sub','evt-bonobo-disco','evt-hp-pali-terrace','evt-hp-chapel-road','evt-hp-worli-penthouse','evt-past-kittysu-01')
ON CONFLICT DO NOTHING;
