-- Host rewards: run through the trusted DB migration connection after schema.sql.
-- Keep catalogue empty until real rewards are funded and fulfilment is defined.
CREATE TABLE IF NOT EXISTS host_reward_catalog (
  id text PRIMARY KEY,
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 100),
  description text NOT NULL DEFAULT '',
  cost_points int NOT NULL CHECK (cost_points > 0),
  stock_remaining int NOT NULL DEFAULT 0 CHECK (stock_remaining >= 0),
  active boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS host_reward_redemptions (
  id text PRIMARY KEY,
  host_id text NOT NULL REFERENCES profiles(id),
  reward_id text NOT NULL REFERENCES host_reward_catalog(id),
  request_key text NOT NULL,
  title_snapshot text NOT NULL,
  cost_points int NOT NULL CHECK (cost_points > 0),
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'fulfilled', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (host_id, request_key)
);

CREATE TABLE IF NOT EXISTS host_reward_ledger (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  host_id text NOT NULL REFERENCES profiles(id),
  source_type text NOT NULL CHECK (source_type IN ('event', 'consistency', 'redemption', 'adjustment')),
  source_id text NOT NULL,
  points int NOT NULL CHECK (points <> 0),
  description text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((source_type IN ('event', 'consistency') AND points > 0)
    OR (source_type = 'redemption' AND points < 0) OR source_type = 'adjustment'),
  UNIQUE(host_id, source_type, source_id)
);
CREATE INDEX IF NOT EXISTS host_reward_ledger_host_created_idx ON host_reward_ledger(host_id, created_at DESC);
-- No public/client policies: only the trusted server database role may query rows or write.
ALTER TABLE host_reward_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE host_reward_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE host_reward_ledger ENABLE ROW LEVEL SECURITY;


-- Corrections point to the original award. A cancelled request has no award link.
ALTER TABLE host_reward_ledger ADD COLUMN IF NOT EXISTS award_id bigint REFERENCES host_reward_ledger(id);
CREATE INDEX IF NOT EXISTS host_reward_ledger_award_idx ON host_reward_ledger (award_id) WHERE award_id IS NOT NULL;
