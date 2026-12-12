-- ============================================================================
-- Afterhours (Mumbai) — Complete PostgreSQL Schema, Indexes & RLS Policies
-- Compatible with PostgreSQL 15+ (Supabase) and PGlite (local demo mode)
-- ============================================================================

-- 1. Profiles (extends Supabase auth.users or demo personas)
CREATE TABLE IF NOT EXISTS profiles (
  id text PRIMARY KEY,
  role text NOT NULL DEFAULT 'attendee' CHECK (role IN ('attendee', 'host', 'club_owner', 'promoter', 'staff', 'admin')),
  username text UNIQUE,
  display_name text NOT NULL,
  avatar text,
  phone text,
  city text NOT NULL DEFAULT 'Mumbai',
  bio text NOT NULL DEFAULT '',
  instagram text NOT NULL DEFAULT '',
  is_verified boolean NOT NULL DEFAULT false,
  verification_status text NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('unverified', 'pending', 'verified', 'rejected')),
  suspended boolean NOT NULL DEFAULT false,
  razorpay_account_id text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Clubs (Mumbai nightlife venues)
CREATE TABLE IF NOT EXISTS clubs (
  id text PRIMARY KEY,
  owner_id text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text NOT NULL DEFAULT '',
  address text NOT NULL,
  area text NOT NULL,
  city text NOT NULL DEFAULT 'Mumbai',
  lat double precision,
  lng double precision,
  cover text NOT NULL,
  logo text,
  socials jsonb NOT NULL DEFAULT '{}'::jsonb,
  verification_status text NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected', 'suspended')),
  subscription_tier text NOT NULL DEFAULT 'basic' CHECK (subscription_tier IN ('basic', 'pro', 'enterprise')),
  subscription_status text NOT NULL DEFAULT 'inactive' CHECK (subscription_status IN ('active', 'inactive', 'past_due', 'cancelled')),
  commission_bps int NOT NULL DEFAULT 1200 CHECK (commission_bps BETWEEN 0 AND 10000),
  monthly_fee_paise int NOT NULL DEFAULT 200000 CHECK (monthly_fee_paise >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Club Staff (managers, door scanners, promoter managers)
CREATE TABLE IF NOT EXISTS club_staff (
  id text PRIMARY KEY,
  club_id text NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  user_id text REFERENCES profiles(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('manager', 'scanner', 'promoter_manager')),
  invite_email text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'revoked')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Events (club nights, house parties, private events, festivals, sundowners)
CREATE TABLE IF NOT EXISTS events (
  id text PRIMARY KEY,
  organizer_id text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  club_id text REFERENCES clubs(id) ON DELETE SET NULL,
  title text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text NOT NULL,
  cover text NOT NULL,
  gallery text[] NOT NULL DEFAULT '{}',
  starts_at timestamptz NOT NULL,
  ends_at timestamptz,
  venue_name text NOT NULL,
  venue_address text NOT NULL,
  area text NOT NULL,
  city text NOT NULL DEFAULT 'Mumbai',
  lat double precision,
  lng double precision,
  category text NOT NULL CHECK (category IN ('nightclub', 'house_party', 'private_event', 'college_party', 'music_festival', 'rooftop_party', 'pool_party', 'special_event')),
  music_genres text[] NOT NULL DEFAULT '{}',
  tags text[] NOT NULL DEFAULT '{}',
  age_restriction int NOT NULL DEFAULT 21 CHECK (age_restriction IN (0, 18, 21)),
  is_private boolean NOT NULL DEFAULT false,
  private_invite_code text,
  approval_required boolean NOT NULL DEFAULT false,
  max_capacity int NOT NULL CHECK (max_capacity > 0),
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'cancelled', 'removed', 'completed')),
  refund_policy_bps int NOT NULL DEFAULT 10000 CHECK (refund_policy_bps BETWEEN 0 AND 10000),
  refund_deadline_hours int NOT NULL DEFAULT 24 CHECK (refund_deadline_hours >= 0),
  commission_override_bps int CHECK (commission_override_bps IS NULL OR commission_override_bps BETWEEN 0 AND 10000),
  featured_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Ticket Tiers
CREATE TABLE IF NOT EXISTS ticket_tiers (
  id text PRIMARY KEY,
  event_id text NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name text NOT NULL,
  price_paise int NOT NULL CHECK (price_paise >= 0),
  quantity int NOT NULL CHECK (quantity > 0),
  sold_count int NOT NULL DEFAULT 0 CHECK (sold_count >= 0),
  max_per_order int NOT NULL DEFAULT 6 CHECK (max_per_order > 0),
  sales_starts_at timestamptz,
  sales_ends_at timestamptz,
  is_vip boolean NOT NULL DEFAULT false,
  perks text[] NOT NULL DEFAULT '{}'
);

-- 6. VIP Tables
CREATE TABLE IF NOT EXISTS vip_tables (
  id text PRIMARY KEY,
  club_id text REFERENCES clubs(id) ON DELETE CASCADE,
  event_id text REFERENCES events(id) ON DELETE CASCADE,
  name text NOT NULL,
  image text,
  min_spend_paise int NOT NULL CHECK (min_spend_paise >= 0),
  max_guests int NOT NULL CHECK (max_guests > 0),
  slots int NOT NULL DEFAULT 1 CHECK (slots > 0),
  booked_slots int NOT NULL DEFAULT 0 CHECK (booked_slots >= 0),
  deposit_paise int NOT NULL DEFAULT 0 CHECK (deposit_paise >= 0),
  perks text[] NOT NULL DEFAULT '{}'
);

-- 7. Orders (tickets, VIP table bookings, club subscriptions)
CREATE TABLE IF NOT EXISTS orders (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES profiles(id),
  event_id text REFERENCES events(id),
  club_id text REFERENCES clubs(id),
  tier_id text REFERENCES ticket_tiers(id),
  vip_table_id text REFERENCES vip_tables(id),
  order_type text NOT NULL DEFAULT 'ticket' CHECK (order_type IN ('ticket', 'vip_table', 'subscription')),
  status text NOT NULL CHECK (status IN ('requested', 'approved', 'declined', 'creating', 'pending', 'confirmed', 'cancelled', 'refunded', 'expired', 'failed')),
  quantity int NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price_paise int NOT NULL DEFAULT 0 CHECK (unit_price_paise >= 0),
  total_paise int NOT NULL DEFAULT 0 CHECK (total_paise >= 0),
  platform_fee_paise int NOT NULL DEFAULT 0 CHECK (platform_fee_paise >= 0),
  gateway_fee_paise int NOT NULL DEFAULT 0 CHECK (gateway_fee_paise >= 0),
  organizer_net_paise int NOT NULL DEFAULT 0 CHECK (organizer_net_paise >= 0),
  discount_code text,
  discount_paise int NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
  referral_code text,
  gateway_order_id text UNIQUE,
  gateway_payment_id text UNIQUE,
  expires_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 8. Tickets (issued QR passes)
CREATE TABLE IF NOT EXISTS tickets (
  id text PRIMARY KEY,
  order_id text NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  event_id text NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  tier_id text REFERENCES ticket_tiers(id),
  attendee_name text NOT NULL,
  attendee_email text,
  attendee_phone text,
  qr_code text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'valid' CHECK (status IN ('valid', 'checked_in', 'voided', 'refunded', 'transferred')),
  checked_in_at timestamptz,
  checked_in_by text REFERENCES profiles(id),
  transfer_token text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 9. Promoters
CREATE TABLE IF NOT EXISTS promoters (
  id text PRIMARY KEY,
  user_id text NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
  referral_code text NOT NULL UNIQUE,
  commission_bps int NOT NULL DEFAULT 500 CHECK (commission_bps BETWEEN 0 AND 10000),
  tier text NOT NULL DEFAULT 'silver' CHECK (tier IN ('silver', 'gold', 'platinum')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('pending', 'active', 'suspended')),
  total_earned_paise int NOT NULL DEFAULT 0 CHECK (total_earned_paise >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 10. Referrals
CREATE TABLE IF NOT EXISTS referrals (
  id text PRIMARY KEY,
  promoter_id text NOT NULL REFERENCES promoters(id) ON DELETE CASCADE,
  order_id text NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  event_id text NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  commission_paise int NOT NULL CHECK (commission_paise >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'paid', 'voided')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 11. Payouts (held until event completion / hold_until)
CREATE TABLE IF NOT EXISTS payouts (
  id text PRIMARY KEY,
  order_id text UNIQUE REFERENCES orders(id),
  recipient_id text NOT NULL REFERENCES profiles(id),
  club_id text REFERENCES clubs(id),
  recipient_type text NOT NULL DEFAULT 'organizer' CHECK (recipient_type IN ('organizer', 'club', 'promoter')),
  amount_paise int NOT NULL CHECK (amount_paise >= 0),
  status text NOT NULL DEFAULT 'on_hold' CHECK (status IN ('on_hold', 'pending', 'processed', 'failed', 'reversed')),
  hold_until timestamptz,
  transfer_id text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 12. Subscriptions (club SaaS plans)
CREATE TABLE IF NOT EXISTS subscriptions (
  id text PRIMARY KEY,
  club_id text NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  tier text NOT NULL CHECK (tier IN ('basic', 'pro', 'enterprise')),
  amount_paise int NOT NULL CHECK (amount_paise >= 0),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'past_due', 'cancelled')),
  gateway_subscription_id text UNIQUE,
  current_period_start timestamptz NOT NULL DEFAULT now(),
  current_period_end timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 13. Reviews
CREATE TABLE IF NOT EXISTS reviews (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  event_id text REFERENCES events(id) ON DELETE CASCADE,
  club_id text REFERENCES clubs(id) ON DELETE CASCADE,
  rating int NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (event_id IS NOT NULL OR club_id IS NOT NULL)
);

-- 14. Reports (trust & safety moderation)
CREATE TABLE IF NOT EXISTS reports (
  id text PRIMARY KEY,
  reporter_id text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  event_id text REFERENCES events(id) ON DELETE CASCADE,
  club_id text REFERENCES clubs(id) ON DELETE CASCADE,
  target_user_id text REFERENCES profiles(id) ON DELETE CASCADE,
  reason text NOT NULL,
  details text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'resolved', 'dismissed')),
  resolved_by text REFERENCES profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 15. Follows (users following hosts or clubs)
CREATE TABLE IF NOT EXISTS follows (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  target_profile_id text REFERENCES profiles(id) ON DELETE CASCADE,
  club_id text REFERENCES clubs(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (target_profile_id IS NOT NULL OR club_id IS NOT NULL)
);

-- 16. Favorites (bookmarked/interested events)
CREATE TABLE IF NOT EXISTS favorites (
  user_id text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  event_id text NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, event_id)
);

-- 17. Notifications
CREATE TABLE IF NOT EXISTS notifications (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL,
  kind text NOT NULL DEFAULT 'info' CHECK (kind IN ('info', 'ticket', 'approval', 'payout', 'system')),
  link text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 18. Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id text REFERENCES profiles(id),
  action text NOT NULL,
  entity_type text NOT NULL DEFAULT 'system',
  entity_id text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 19. Platform Config (singleton row id = 1)
CREATE TABLE IF NOT EXISTS platform_config (
  id int PRIMARY KEY CHECK (id = 1),
  default_commission_bps int NOT NULL DEFAULT 1000 CHECK (default_commission_bps BETWEEN 0 AND 10000),
  club_commission_bps int NOT NULL DEFAULT 1200 CHECK (club_commission_bps BETWEEN 0 AND 10000),
  gateway_fee_bps int NOT NULL DEFAULT 236 CHECK (gateway_fee_bps BETWEEN 0 AND 10000),
  promoter_default_bps int NOT NULL DEFAULT 500 CHECK (promoter_default_bps BETWEEN 0 AND 10000),
  club_basic_fee_paise int NOT NULL DEFAULT 200000 CHECK (club_basic_fee_paise >= 0),
  club_pro_fee_paise int NOT NULL DEFAULT 499900 CHECK (club_pro_fee_paise >= 0),
  club_enterprise_fee_paise int NOT NULL DEFAULT 999900 CHECK (club_enterprise_fee_paise >= 0),
  payout_hold_hours int NOT NULL DEFAULT 24 CHECK (payout_hold_hours >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO platform_config (id) VALUES (1) ON CONFLICT DO NOTHING;

-- 20. Discount Codes
CREATE TABLE IF NOT EXISTS discount_codes (
  id text PRIMARY KEY,
  code text NOT NULL UNIQUE,
  event_id text REFERENCES events(id) ON DELETE CASCADE,
  club_id text REFERENCES clubs(id) ON DELETE CASCADE,
  discount_type text NOT NULL CHECK (discount_type IN ('percent', 'flat')),
  discount_value int NOT NULL CHECK (discount_value > 0),
  max_discount_paise int,
  min_order_paise int NOT NULL DEFAULT 0 CHECK (min_order_paise >= 0),
  max_uses int,
  used_count int NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  expires_at timestamptz,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 21. Rate Limits
CREATE TABLE IF NOT EXISTS rate_limits (
  bucket text NOT NULL,
  window_id bigint NOT NULL,
  hits int NOT NULL DEFAULT 1,
  PRIMARY KEY (bucket, window_id)
);

-- ============================================================================
-- Indexes (Required + Performance)
-- ============================================================================

CREATE INDEX IF NOT EXISTS events_status_city_starts_idx ON events(status, city, starts_at);
CREATE INDEX IF NOT EXISTS events_organizer_idx ON events(organizer_id);
CREATE INDEX IF NOT EXISTS events_club_idx ON events(club_id);
CREATE INDEX IF NOT EXISTS events_area_idx ON events(area);
CREATE INDEX IF NOT EXISTS ticket_tiers_event_idx ON ticket_tiers(event_id);
CREATE INDEX IF NOT EXISTS vip_tables_event_idx ON vip_tables(event_id);
CREATE INDEX IF NOT EXISTS vip_tables_club_idx ON vip_tables(club_id);
CREATE INDEX IF NOT EXISTS orders_user_idx ON orders(user_id);
CREATE INDEX IF NOT EXISTS orders_event_status_idx ON orders(event_id, status);
CREATE INDEX IF NOT EXISTS orders_tier_status_idx ON orders(tier_id, status);
CREATE INDEX IF NOT EXISTS tickets_event_idx ON tickets(event_id);
CREATE INDEX IF NOT EXISTS tickets_order_idx ON tickets(order_id);
CREATE INDEX IF NOT EXISTS referrals_promoter_status_idx ON referrals(promoter_id, status);
CREATE INDEX IF NOT EXISTS payouts_recipient_status_idx ON payouts(recipient_id, status);
CREATE INDEX IF NOT EXISTS notifications_user_created_idx ON notifications(user_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS club_staff_unique_member_idx ON club_staff(club_id, user_id) WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS reviews_user_event_idx ON reviews(user_id, event_id) WHERE event_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS reviews_user_club_idx ON reviews(user_id, club_id) WHERE club_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS follows_user_profile_idx ON follows(user_id, target_profile_id) WHERE target_profile_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS follows_user_club_idx ON follows(user_id, club_id) WHERE club_id IS NOT NULL;

-- ============================================================================
-- Row Level Security (RLS) Helpers & Policies on EVERY Table
-- ============================================================================

CREATE OR REPLACE FUNCTION public.current_actor_id()
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    NULLIF(current_setting('app.user_id', true), ''),
    NULLIF(current_setting('request.jwt.claim.sub', true), ''),
    (NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = public.current_actor_id()
      AND role = 'admin'
      AND NOT suspended
  );
$$;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'profiles', 'clubs', 'club_staff', 'events', 'ticket_tiers', 'vip_tables',
    'orders', 'tickets', 'promoters', 'referrals', 'payouts', 'subscriptions',
    'reviews', 'reports', 'follows', 'favorites', 'notifications', 'audit_logs',
    'platform_config', 'discount_codes', 'rate_limits'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;

-- profiles
DROP POLICY IF EXISTS "profiles_public_read" ON profiles;
CREATE POLICY "profiles_public_read" ON profiles
  FOR SELECT USING (NOT suspended OR id = public.current_actor_id() OR public.is_admin());

DROP POLICY IF EXISTS "profiles_self_update" ON profiles;
CREATE POLICY "profiles_self_update" ON profiles
  FOR UPDATE USING (id = public.current_actor_id() OR public.is_admin())
  WITH CHECK (id = public.current_actor_id() OR public.is_admin());

-- clubs
DROP POLICY IF EXISTS "clubs_public_verified_read" ON clubs;
CREATE POLICY "clubs_public_verified_read" ON clubs
  FOR SELECT USING (
    verification_status = 'verified'
    OR owner_id = public.current_actor_id()
    OR EXISTS (SELECT 1 FROM club_staff cs WHERE cs.club_id = clubs.id AND cs.user_id = public.current_actor_id() AND cs.status = 'active')
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "clubs_owner_manage" ON clubs;
CREATE POLICY "clubs_owner_manage" ON clubs
  FOR ALL USING (owner_id = public.current_actor_id() OR public.is_admin())
  WITH CHECK (owner_id = public.current_actor_id() OR public.is_admin());

-- club_staff
DROP POLICY IF EXISTS "club_staff_read" ON club_staff;
CREATE POLICY "club_staff_read" ON club_staff
  FOR SELECT USING (
    user_id = public.current_actor_id()
    OR EXISTS (SELECT 1 FROM clubs c WHERE c.id = club_staff.club_id AND c.owner_id = public.current_actor_id())
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "club_staff_owner_manage" ON club_staff;
CREATE POLICY "club_staff_owner_manage" ON club_staff
  FOR ALL USING (
    EXISTS (SELECT 1 FROM clubs c WHERE c.id = club_staff.club_id AND c.owner_id = public.current_actor_id())
    OR public.is_admin()
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM clubs c WHERE c.id = club_staff.club_id AND c.owner_id = public.current_actor_id())
    OR public.is_admin()
  );

-- events (public reads published non-private events; private events visible only to organizer/club/staff/approved ticket holders/admin)
DROP POLICY IF EXISTS "events_public_read" ON events;
CREATE POLICY "events_public_read" ON events
  FOR SELECT USING (
    (status = 'published' AND is_private = false)
    OR organizer_id = public.current_actor_id()
    OR EXISTS (SELECT 1 FROM clubs c WHERE c.id = events.club_id AND c.owner_id = public.current_actor_id())
    OR EXISTS (SELECT 1 FROM club_staff cs WHERE cs.club_id = events.club_id AND cs.user_id = public.current_actor_id() AND cs.status = 'active')
    OR EXISTS (SELECT 1 FROM orders o WHERE o.event_id = events.id AND o.user_id = public.current_actor_id() AND o.status IN ('approved', 'confirmed'))
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "events_organizer_manage" ON events;
CREATE POLICY "events_organizer_manage" ON events
  FOR ALL USING (
    organizer_id = public.current_actor_id()
    OR EXISTS (SELECT 1 FROM clubs c WHERE c.id = events.club_id AND c.owner_id = public.current_actor_id())
    OR public.is_admin()
  )
  WITH CHECK (
    organizer_id = public.current_actor_id()
    OR EXISTS (SELECT 1 FROM clubs c WHERE c.id = events.club_id AND c.owner_id = public.current_actor_id())
    OR public.is_admin()
  );

-- ticket_tiers
DROP POLICY IF EXISTS "ticket_tiers_read" ON ticket_tiers;
CREATE POLICY "ticket_tiers_read" ON ticket_tiers
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM events e
      WHERE e.id = ticket_tiers.event_id
        AND (
          (e.status = 'published' AND e.is_private = false)
          OR e.organizer_id = public.current_actor_id()
          OR public.is_admin()
        )
    )
  );

DROP POLICY IF EXISTS "ticket_tiers_organizer_manage" ON ticket_tiers;
CREATE POLICY "ticket_tiers_organizer_manage" ON ticket_tiers
  FOR ALL USING (
    EXISTS (SELECT 1 FROM events e WHERE e.id = ticket_tiers.event_id AND e.organizer_id = public.current_actor_id())
    OR public.is_admin()
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM events e WHERE e.id = ticket_tiers.event_id AND e.organizer_id = public.current_actor_id())
    OR public.is_admin()
  );

-- vip_tables
DROP POLICY IF EXISTS "vip_tables_read" ON vip_tables;
CREATE POLICY "vip_tables_read" ON vip_tables
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "vip_tables_manage" ON vip_tables;
CREATE POLICY "vip_tables_manage" ON vip_tables
  FOR ALL USING (
    EXISTS (SELECT 1 FROM clubs c WHERE c.id = vip_tables.club_id AND c.owner_id = public.current_actor_id())
    OR EXISTS (SELECT 1 FROM events e WHERE e.id = vip_tables.event_id AND e.organizer_id = public.current_actor_id())
    OR public.is_admin()
  );

-- orders
DROP POLICY IF EXISTS "orders_owner_read" ON orders;
CREATE POLICY "orders_owner_read" ON orders
  FOR SELECT USING (
    user_id = public.current_actor_id()
    OR EXISTS (SELECT 1 FROM events e WHERE e.id = orders.event_id AND e.organizer_id = public.current_actor_id())
    OR EXISTS (SELECT 1 FROM clubs c WHERE c.id = orders.club_id AND c.owner_id = public.current_actor_id())
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "orders_user_insert" ON orders;
CREATE POLICY "orders_user_insert" ON orders
  FOR INSERT WITH CHECK (user_id = public.current_actor_id() OR public.is_admin());

-- tickets
DROP POLICY IF EXISTS "tickets_authorized_read" ON tickets;
CREATE POLICY "tickets_authorized_read" ON tickets
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM orders o WHERE o.id = tickets.order_id AND o.user_id = public.current_actor_id())
    OR EXISTS (SELECT 1 FROM events e WHERE e.id = tickets.event_id AND e.organizer_id = public.current_actor_id())
    OR EXISTS (
      SELECT 1 FROM events e
      JOIN club_staff cs ON cs.club_id = e.club_id
      WHERE e.id = tickets.event_id AND cs.user_id = public.current_actor_id() AND cs.status = 'active'
    )
    OR public.is_admin()
  );

-- promoters
DROP POLICY IF EXISTS "promoters_read" ON promoters;
CREATE POLICY "promoters_read" ON promoters
  FOR SELECT USING (user_id = public.current_actor_id() OR status = 'active' OR public.is_admin());

DROP POLICY IF EXISTS "promoters_self_manage" ON promoters;
CREATE POLICY "promoters_self_manage" ON promoters
  FOR ALL USING (user_id = public.current_actor_id() OR public.is_admin())
  WITH CHECK (user_id = public.current_actor_id() OR public.is_admin());

-- referrals
DROP POLICY IF EXISTS "referrals_read" ON referrals;
CREATE POLICY "referrals_read" ON referrals
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM promoters p WHERE p.id = referrals.promoter_id AND p.user_id = public.current_actor_id())
    OR EXISTS (SELECT 1 FROM events e WHERE e.id = referrals.event_id AND e.organizer_id = public.current_actor_id())
    OR public.is_admin()
  );

-- payouts
DROP POLICY IF EXISTS "payouts_recipient_read" ON payouts;
CREATE POLICY "payouts_recipient_read" ON payouts
  FOR SELECT USING (recipient_id = public.current_actor_id() OR public.is_admin());

-- subscriptions
DROP POLICY IF EXISTS "subscriptions_owner_read" ON subscriptions;
CREATE POLICY "subscriptions_owner_read" ON subscriptions
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM clubs c WHERE c.id = subscriptions.club_id AND c.owner_id = public.current_actor_id())
    OR public.is_admin()
  );

-- reviews
DROP POLICY IF EXISTS "reviews_public_read" ON reviews;
CREATE POLICY "reviews_public_read" ON reviews FOR SELECT USING (true);

DROP POLICY IF EXISTS "reviews_author_write" ON reviews;
CREATE POLICY "reviews_author_write" ON reviews
  FOR ALL USING (user_id = public.current_actor_id() OR public.is_admin())
  WITH CHECK (user_id = public.current_actor_id() OR public.is_admin());

-- reports
DROP POLICY IF EXISTS "reports_reporter_or_admin" ON reports;
CREATE POLICY "reports_reporter_or_admin" ON reports
  FOR SELECT USING (reporter_id = public.current_actor_id() OR public.is_admin());

DROP POLICY IF EXISTS "reports_insert" ON reports;
CREATE POLICY "reports_insert" ON reports
  FOR INSERT WITH CHECK (reporter_id = public.current_actor_id() OR public.is_admin());

-- follows
DROP POLICY IF EXISTS "follows_read" ON follows;
CREATE POLICY "follows_read" ON follows FOR SELECT USING (true);

DROP POLICY IF EXISTS "follows_self_manage" ON follows;
CREATE POLICY "follows_self_manage" ON follows
  FOR ALL USING (user_id = public.current_actor_id() OR public.is_admin())
  WITH CHECK (user_id = public.current_actor_id() OR public.is_admin());

-- favorites
DROP POLICY IF EXISTS "favorites_self_manage" ON favorites;
CREATE POLICY "favorites_self_manage" ON favorites
  FOR ALL USING (user_id = public.current_actor_id() OR public.is_admin())
  WITH CHECK (user_id = public.current_actor_id() OR public.is_admin());

-- notifications
DROP POLICY IF EXISTS "notifications_self_manage" ON notifications;
CREATE POLICY "notifications_self_manage" ON notifications
  FOR ALL USING (user_id = public.current_actor_id() OR public.is_admin())
  WITH CHECK (user_id = public.current_actor_id() OR public.is_admin());

-- audit_logs
DROP POLICY IF EXISTS "audit_logs_admin_read" ON audit_logs;
CREATE POLICY "audit_logs_admin_read" ON audit_logs
  FOR SELECT USING (public.is_admin());

-- platform_config
DROP POLICY IF EXISTS "platform_config_public_read" ON platform_config;
CREATE POLICY "platform_config_public_read" ON platform_config
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "platform_config_admin_write" ON platform_config;
CREATE POLICY "platform_config_admin_write" ON platform_config
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- discount_codes
DROP POLICY IF EXISTS "discount_codes_public_read" ON discount_codes;
CREATE POLICY "discount_codes_public_read" ON discount_codes
  FOR SELECT USING (active = true OR public.is_admin());

DROP POLICY IF EXISTS "discount_codes_admin_manage" ON discount_codes;
CREATE POLICY "discount_codes_admin_manage" ON discount_codes
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- rate_limits (server-only / admin)
DROP POLICY IF EXISTS "rate_limits_admin_only" ON rate_limits;
CREATE POLICY "rate_limits_admin_only" ON rate_limits
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
