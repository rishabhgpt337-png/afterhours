-- Idempotent, additive migration. Apply to the hosted DB only after review.
-- Records a coarse link attribution, never full URL, IP, name, or device identifier.
CREATE TABLE IF NOT EXISTS checkout_attribution (
  order_id text PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
  source text NOT NULL CHECK (source IN ('reels','discovery','instagram','external','unknown')),
  recorded_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE checkout_attribution ENABLE ROW LEVEL SECURITY;
-- No direct client policies: server routes are the only write/read path.
CREATE INDEX IF NOT EXISTS checkout_attribution_source_idx ON checkout_attribution(source);

