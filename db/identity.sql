-- Independent verification records only. No ID numbers, documents or callback bodies.
CREATE TABLE IF NOT EXISTS host_identity_checks (
  event_id text PRIMARY KEY REFERENCES paid_event_reviews(event_id) ON DELETE CASCADE,
  host_id text NOT NULL REFERENCES profiles(id),
  reference uuid NOT NULL UNIQUE,
  method text NOT NULL CHECK(method IN ('manual','provider','demo')),
  consented_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','verified','rejected','revoked')),
  business_verified boolean NOT NULL DEFAULT false,
  contact_verified boolean NOT NULL DEFAULT false,
  kyc_verified boolean NOT NULL DEFAULT false,
  legal_account_verified boolean NOT NULL DEFAULT false,
  venue_verified boolean NOT NULL DEFAULT false,
  reviewed_by text REFERENCES profiles(id),
  reviewed_at timestamptz,
  CHECK (reviewed_by IS DISTINCT FROM host_id)
);
CREATE TABLE IF NOT EXISTS identity_callback_receipts (
  event_id uuid PRIMARY KEY,
  received_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE host_identity_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity_callback_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE host_identity_checks ADD COLUMN IF NOT EXISTS verified_min_age int CHECK (verified_min_age BETWEEN 18 AND 99);
ALTER TABLE host_identity_checks ADD COLUMN IF NOT EXISTS phone_verified boolean NOT NULL DEFAULT false;
