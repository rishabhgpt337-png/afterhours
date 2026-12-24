-- Trusted server only. Store opaque case references, never identity documents or bank details.
CREATE TABLE IF NOT EXISTS host_clearances (
  host_id text PRIMARY KEY REFERENCES profiles(id),
  risk_status text NOT NULL DEFAULT 'pending' CHECK (risk_status IN ('pending','cleared','blocked')),
  provider_case text NOT NULL,
  account_snapshot text,
  reviewed_by text REFERENCES profiles(id),
  reviewed_at timestamptz,
  CHECK (reviewed_by IS DISTINCT FROM host_id),
  CHECK (risk_status <> 'cleared' OR (reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND length(account_snapshot)>0 AND account_snapshot IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS paid_event_reviews (
  event_id text PRIMARY KEY REFERENCES events(id),
  venue_case text NOT NULL,
  contact text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','cancelled')),
  reviewed_by text REFERENCES profiles(id),
  reviewed_at timestamptz,
  completion_case text,
  completed_by text REFERENCES profiles(id),
  completed_at timestamptz,
  CHECK(status <> 'approved' OR (reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS attendance_confirmations (
  order_id text PRIMARY KEY REFERENCES orders(id),
  user_id text NOT NULL REFERENCES profiles(id),
  confirmed_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS safety_cases (
  order_id text PRIMARY KEY REFERENCES orders(id),
  event_id text NOT NULL REFERENCES events(id),
  reason text NOT NULL CHECK(reason IN ('no_show','fraud','cancelled','other')),
  status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','resolved','refunded')),
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_by text REFERENCES profiles(id),
  review_case text
);
CREATE INDEX IF NOT EXISTS safety_open_event ON safety_cases(event_id) WHERE status='open';
ALTER TABLE host_clearances ENABLE ROW LEVEL SECURITY;
ALTER TABLE paid_event_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance_confirmations ENABLE ROW LEVEL SECURITY;
ALTER TABLE safety_cases ENABLE ROW LEVEL SECURITY;
