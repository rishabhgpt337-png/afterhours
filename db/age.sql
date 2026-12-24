CREATE TABLE IF NOT EXISTS account_assurance (
 user_id text PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
 dob date NOT NULL,
 phone_e164 text NOT NULL CHECK(phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
 declared_at timestamptz NOT NULL DEFAULT now(),
 verified_min_age integer CHECK(verified_min_age BETWEEN 18 AND 120),
 verified_at timestamptz,
 expires_at timestamptz,
 CHECK ((verified_min_age IS NULL AND verified_at IS NULL AND expires_at IS NULL) OR
 (verified_min_age IS NOT NULL AND verified_at IS NOT NULL AND expires_at IS NOT NULL AND expires_at>verified_at))
);
ALTER TABLE account_assurance ENABLE ROW LEVEL SECURITY;
CREATE TABLE IF NOT EXISTS door_age_checks (
 ticket_id text PRIMARY KEY REFERENCES tickets(id),
 staff_id text NOT NULL REFERENCES profiles(id),
 minimum_age int NOT NULL CHECK(minimum_age>=18),
 verified_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE door_age_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE events DROP CONSTRAINT IF EXISTS events_age_restriction_check;
ALTER TABLE events ADD CONSTRAINT events_age_restriction_check CHECK(age_restriction BETWEEN 18 AND 99) NOT VALID;
