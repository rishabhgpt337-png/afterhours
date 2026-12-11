CREATE TABLE IF NOT EXISTS users (id text PRIMARY KEY, name text NOT NULL, email text, avatar text, bio text DEFAULT '', city text DEFAULT '', instagram text DEFAULT '', role text NOT NULL DEFAULT 'guest' CHECK(role IN ('guest','admin')));
CREATE TABLE IF NOT EXISTS host_profiles (user_id text PRIMARY KEY REFERENCES users(id), status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','suspended')), paid boolean NOT NULL DEFAULT false, account_id text UNIQUE);
CREATE TABLE IF NOT EXISTS events (id text PRIMARY KEY, host_id text NOT NULL REFERENCES host_profiles(user_id), title text NOT NULL, description text NOT NULL, category text NOT NULL, cover text NOT NULL, starts_at timestamptz NOT NULL, city text NOT NULL, area text NOT NULL, address text NOT NULL, capacity int NOT NULL CHECK(capacity>0), age int NOT NULL CHECK(age IN (0,18,21)), approval boolean NOT NULL DEFAULT false, refund_bps int NOT NULL DEFAULT 10000 CHECK(refund_bps BETWEEN 0 AND 10000), status text NOT NULL DEFAULT 'published' CHECK(status IN ('published','cancelled','removed')), tags text[] NOT NULL DEFAULT '{}');
CREATE TABLE IF NOT EXISTS ticket_tiers (id text PRIMARY KEY, event_id text NOT NULL REFERENCES events(id), name text NOT NULL, price int NOT NULL CHECK(price>=0), quantity int NOT NULL CHECK(quantity>0));
CREATE TABLE IF NOT EXISTS platform_config (id int PRIMARY KEY CHECK(id=1), host_fee int NOT NULL CHECK(host_fee>=100), commission_bps int NOT NULL CHECK(commission_bps BETWEEN 0 AND 10000), gateway_bps int NOT NULL CHECK(gateway_bps BETWEEN 0 AND 10000));
INSERT INTO platform_config VALUES (1,49900,500,236) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS orders (id text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id), tier_id text REFERENCES ticket_tiers(id), state text NOT NULL, amount int NOT NULL, commission int NOT NULL DEFAULT 0, gateway_fee int NOT NULL DEFAULT 0, host_net int NOT NULL DEFAULT 0, gateway_order text UNIQUE, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS tickets (id text PRIMARY KEY, order_id text NOT NULL UNIQUE REFERENCES orders(id), checked_in_at timestamptz, voided_at timestamptz);
CREATE TABLE IF NOT EXISTS payments (id text PRIMARY KEY, order_id text NOT NULL UNIQUE REFERENCES orders(id), amount int NOT NULL, gateway_refund text UNIQUE, refund_amount int NOT NULL DEFAULT 0, refund_status text);
CREATE TABLE IF NOT EXISTS payouts (order_id text PRIMARY KEY REFERENCES orders(id), host_id text NOT NULL REFERENCES users(id), net int NOT NULL, state text NOT NULL DEFAULT 'pending', transfer_id text UNIQUE);
CREATE TABLE IF NOT EXISTS follows (user_id text REFERENCES users(id), host_id text REFERENCES host_profiles(user_id), PRIMARY KEY(user_id,host_id));
CREATE TABLE IF NOT EXISTS interests (user_id text REFERENCES users(id), event_id text REFERENCES events(id), PRIMARY KEY(user_id,event_id));
CREATE TABLE IF NOT EXISTS ratings (user_id text REFERENCES users(id), event_id text REFERENCES events(id), stars int CHECK(stars BETWEEN 1 AND 5), PRIMARY KEY(user_id,event_id));
CREATE TABLE IF NOT EXISTS reports (id text PRIMARY KEY, user_id text REFERENCES users(id), event_id text REFERENCES events(id), host_id text REFERENCES host_profiles(user_id), reason text NOT NULL, state text NOT NULL DEFAULT 'open');
CREATE TABLE IF NOT EXISTS notifications (id text PRIMARY KEY, user_id text REFERENCES users(id), body text NOT NULL, created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS audit_logs (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor text, action text NOT NULL, reference text NOT NULL, created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS rate_limits (bucket text NOT NULL, window_id bigint NOT NULL, hits int NOT NULL DEFAULT 1, PRIMARY KEY(bucket,window_id));
CREATE INDEX IF NOT EXISTS events_feed ON events(status,city,starts_at);
CREATE INDEX IF NOT EXISTS events_host ON events(host_id,starts_at);
CREATE INDEX IF NOT EXISTS tiers_event ON ticket_tiers(event_id);
CREATE INDEX IF NOT EXISTS orders_inventory ON orders(tier_id,state);
CREATE INDEX IF NOT EXISTS orders_user ON orders(user_id,created_at);
CREATE UNIQUE INDEX IF NOT EXISTS one_active_order ON orders (user_id,tier_id) WHERE state IN ('requested','approved','creating','pending','confirmed');
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['users','host_profiles','events','ticket_tiers','platform_config','orders','tickets','payments','payouts','follows','interests','ratings','reports','notifications','audit_logs','rate_limits'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
  END LOOP;
END $$;