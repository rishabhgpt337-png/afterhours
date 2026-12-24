-- Additive. Server-only receipts for verified local payment simulations.
CREATE TABLE IF NOT EXISTS payment_receipts (
  order_id text PRIMARY KEY REFERENCES orders(id),
  payment_id text UNIQUE NOT NULL,
  gateway_order_id text UNIQUE,
  amount_paise int NOT NULL CHECK (amount_paise > 0),
  currency text NOT NULL CHECK (currency = 'INR'),
  mode text NOT NULL DEFAULT 'demo' CHECK (mode='demo'),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS payment_refunds (
  order_id text PRIMARY KEY REFERENCES orders(id),
  refund_id text NOT NULL UNIQUE,
  amount_paise int NOT NULL CHECK (amount_paise >= 0),
  status text NOT NULL DEFAULT 'refunded' CHECK (status='refunded'),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ticket_transfer_links (
  previous_ticket_id text PRIMARY KEY REFERENCES tickets(id),
  next_ticket_id text NOT NULL UNIQUE REFERENCES tickets(id),
  CHECK (previous_ticket_id <> next_ticket_id)
);
ALTER TABLE payment_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_transfer_links ENABLE ROW LEVEL SECURITY;
