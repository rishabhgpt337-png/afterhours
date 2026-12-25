-- Operator-only parameterized statement, never install as an RPC.
-- $1 independent admin profile, $2 applicant profile, $3 live screen reference,
-- $4 explicit attestation after a face, DOB, account and photo ID match.
WITH eligible AS (
 SELECT a.user_id FROM account_assurance a
 JOIN profiles p ON p.id=a.user_id
 JOIN profiles reviewer ON reviewer.id=$1 AND reviewer.role='admin'
 WHERE p.id=$2 AND p.id<>reviewer.id AND NOT p.suspended AND NOT reviewer.suspended
 AND $4::text='IN_PERSON_MATCH_18_PLUS'
 AND a.dob <= (now() AT TIME ZONE 'Asia/Kolkata')::date - interval '18 years'
 AND upper(left(encode(sha256(convert_to(p.id||':'||floor(extract(epoch FROM now())/300)::text,'UTF8')),'hex'),12))=$3
 FOR UPDATE OF a,p,reviewer
), changed AS (
 UPDATE account_assurance a SET verified_min_age=18, verified_at=now(), expires_at=now()+interval '30 days'
 FROM eligible e WHERE a.user_id=e.user_id AND (a.expires_at IS NULL OR a.expires_at<=now())
 RETURNING a.user_id
)
INSERT INTO audit_logs(actor_id,action,entity_type,entity_id)
SELECT $1,'age.in_person_18_plus','profile',user_id FROM changed RETURNING id;
