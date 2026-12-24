-- Additive migration: event-linked, consented, moderation-first reels.
-- Apply to Supabase database before enabling uploads. Do not make the bucket public.
CREATE TABLE IF NOT EXISTS reels (
  id text PRIMARY KEY,
  author_id text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  event_id text NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  caption text NOT NULL CHECK (char_length(caption) <= 300),
  media_key text NOT NULL UNIQUE,
  mime_type text NOT NULL CHECK (mime_type IN ('video/mp4','video/webm')),
  size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 25000000),
  status text NOT NULL DEFAULT 'uploading' CHECK (status IN ('uploading','pending','approved','rejected','withdrawn')),
  consent_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by text REFERENCES profiles(id) ON DELETE SET NULL,
  demo_bytes bytea
);
CREATE INDEX IF NOT EXISTS reels_feed_idx ON reels (status, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS reels_author_idx ON reels (author_id, created_at DESC);
CREATE TABLE IF NOT EXISTS reel_likes (
  reel_id text NOT NULL REFERENCES reels(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (reel_id,user_id)
);
CREATE TABLE IF NOT EXISTS reel_reports (
  reel_id text NOT NULL REFERENCES reels(id) ON DELETE CASCADE,
  reporter_id text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (reason IN ('privacy','unsafe','rights','other')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (reel_id,reporter_id)
);
-- Clients must pass through Next.js authorization; no direct table access.
ALTER TABLE reels ENABLE ROW LEVEL SECURITY;
ALTER TABLE reel_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE reel_reports ENABLE ROW LEVEL SECURITY;

