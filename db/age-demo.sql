CREATE TABLE IF NOT EXISTS local_login (
 token text PRIMARY KEY, valid_until timestamptz NOT NULL, age_years int, as_of date
);
ALTER TABLE local_login ENABLE ROW LEVEL SECURITY;
CREATE TABLE IF NOT EXISTS local_reservation_age(
 user_id text NOT NULL, event_id text NOT NULL, checked_age int NOT NULL, PRIMARY KEY(user_id,event_id)
);
