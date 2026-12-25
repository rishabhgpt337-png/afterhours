import {createHmac,randomUUID,timingSafeEqual} from 'node:crypto'
import {z} from 'zod'
import {demo,one,type DB} from './db'
import {AppError,audit} from './payments'

export function providerEnabled(){
  return process.env.VERCEL_ENV!=='preview' && process.env.IDENTITY_PROVIDER_ENABLED==='true' &&
    Buffer.byteLength(process.env.IDENTITY_WEBHOOK_SECRET?.trim()||'')>=32 &&
    (!demo || Boolean(process.env.NODE_TEST_CONTEXT))
}

// The provider receives only an opaque correlation ID from the private review
// process. Never send identity materials through this app.
export async function beginIdentityCheck(tx:DB,eventId:string,hostId:string,method:'manual'|'provider') {
  if(method==='provider'&&!providerEnabled()) throw new AppError('Provider unavailable. Choose manual review.',503)
  await tx.query(`INSERT INTO host_identity_checks(event_id,host_id,reference,method)
    VALUES($1,$2,$3,$4) ON CONFLICT(event_id) DO UPDATE SET host_id=excluded.host_id,
      reference=excluded.reference,method=excluded.method,consented_at=now(),status='pending',
      business_verified=false,verified_min_age=NULL,phone_verified=false,contact_verified=false,kyc_verified=false,legal_account_verified=false,
      venue_verified=false,reviewed_by=NULL,reviewed_at=NULL`,[eventId,hostId,randomUUID(),method])
}

export async function approveIdentity(tx:DB,eventId:string,adminId:string,reference:string) {
  const row=await one(tx,`UPDATE host_identity_checks i SET status='verified',business_verified=true,
    contact_verified=true,phone_verified=true,verified_min_age=e.age_restriction,kyc_verified=true,legal_account_verified=true,venue_verified=true,
    reviewed_by=$2,reviewed_at=now()
    FROM events e,profiles a
    WHERE i.event_id=$1 AND i.reference=$3 AND i.host_id=e.organizer_id AND e.id=i.event_id
      AND a.id=$2 AND a.id<>i.host_id AND a.role='admin' AND NOT a.suspended
      AND ((i.method='manual' AND i.status='pending') OR (i.method='provider' AND i.status='verified' AND i.verified_min_age>=e.age_restriction AND i.phone_verified AND i.contact_verified AND i.reviewed_by IS NULL))
    AND (i.method<>'provider' OR $4) RETURNING i.event_id`,eventId,adminId,reference,providerEnabled())
  if(!row) throw new AppError('Identity verification is incomplete or the submission changed. Reload the review.',409)
}

const ids={eventId:z.string().uuid(),reference:z.string().uuid()}
const payload=z.discriminatedUnion('status',[
  z.object({...ids,status:z.literal('verified'),identityVerified:z.literal(true),minimumAge:z.number().int().min(18).max(99),
    phoneVerified:z.literal(true),contactVerified:z.literal(true)}).strict(),
  z.object({...ids,status:z.enum(['rejected','revoked'])}).strict()
])

export async function identityCallback(db:DB,raw:string,timestamp:string,signature:string){
  if(!providerEnabled()) throw new AppError('Identity callback disabled.',503)
  if(Buffer.byteLength(raw)>1024 || !/^\d{10}$/.test(timestamp) ||
    Math.abs(Math.floor(Date.now()/1000)-Number(timestamp))>300 || !/^[a-f0-9]{64}$/.test(signature))
    throw new AppError('Invalid callback.',401)
  const mac=createHmac('sha256',process.env.IDENTITY_WEBHOOK_SECRET!.trim()).update(timestamp+'.'+raw).digest()
  if(!timingSafeEqual(mac,Buffer.from(signature,'hex'))) throw new AppError('Invalid callback.',401)
  const body=payload.parse(JSON.parse(raw))
  return db.transaction(async tx=>{
    if(!await one(tx,'INSERT INTO identity_callback_receipts(event_id) VALUES($1) ON CONFLICT DO NOTHING RETURNING event_id',body.eventId))
      throw new AppError('Duplicate callback.',409)
    // Revocation takes precedence over delayed or duplicated positive callbacks.
    const changed=await one<{event_id:string}>(tx,`UPDATE host_identity_checks i SET status=$2,verified_min_age=$3,phone_verified=($2='verified'),contact_verified=($2='verified')
      FROM events e WHERE e.id=i.event_id AND i.reference=$1 AND i.method='provider'
        AND ($2<>'verified' OR $3::int>=e.age_restriction)
        AND (i.status='pending' OR (i.status='verified' AND $2='revoked'))
      RETURNING i.event_id`,body.reference,body.status,body.status==='verified'?body.minimumAge:null)
    if(!changed) throw new AppError('Inactive identity check.',409)
    await audit(tx,null,'identity.'+body.status,changed.event_id,'event')
    return {ok:true}
  })
}
