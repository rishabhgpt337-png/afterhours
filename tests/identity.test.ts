import {POST} from '../app/api/host/identity/callback/route'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHmac,randomUUID} from 'node:crypto'
import {localDb,one} from '../lib/db'
import {beginIdentityCheck,identityCallback} from '../lib/host-identity'
import {assertPaidEventApproved,safetyAction} from '../lib/host-safety'

test('signed identity evidence requires consent, age, phone, email, independent admin and non-replayed callback',async t=>{
  const db=await localDb(true)
  const secret=randomUUID()
  const previous={enabled:process.env.IDENTITY_PROVIDER_ENABLED,secret:process.env.IDENTITY_WEBHOOK_SECRET}
  t.after(async()=>{
    if(previous.enabled===undefined)delete process.env.IDENTITY_PROVIDER_ENABLED
    else process.env.IDENTITY_PROVIDER_ENABLED=previous.enabled
    if(previous.secret===undefined)delete process.env.IDENTITY_WEBHOOK_SECRET
    else process.env.IDENTITY_WEBHOOK_SECRET=previous.secret
    await db.close?.()
  })
  const eventId='evt-hp-chapel-road', host='host-08'
  await assertPaidEventApproved(db,eventId)
  delete process.env.IDENTITY_PROVIDER_ENABLED
  assert.equal((await POST(new Request('https://example.invalid/api/host/identity/callback',{method:'POST'}))).status,503)
  await assert.rejects(beginIdentityCheck(db,eventId,host,'provider'),/unavailable/)
  await assert.rejects(identityCallback(db,'','',''),/disabled/)
  process.env.IDENTITY_PROVIDER_ENABLED='true'
  process.env.IDENTITY_WEBHOOK_SECRET=secret
  await db.query("UPDATE events SET status='draft' WHERE id=$1",[eventId])
  const submit={action:'submit',eventId,providerCase:'KYC_TEST',venueCase:'VENUE_TEST',contact:'review@example.invalid',method:'provider',permits:true,consent:true}
  await assert.rejects(safetyAction(db,host,{...submit,consent:false}))
  await safetyAction(db,host,submit)
  const reference=(await one<{reference:string}>(db,'SELECT reference FROM host_identity_checks WHERE event_id=$1',eventId))!.reference
  const approval={action:'approve',eventId,reference,ageVerified:true,phoneVerified:true,contactVerified:true,
    identity:true,business:true,legalAccount:true,kyc:true,venue:true,policy:true}
  await assert.rejects(safetyAction(db,'demo-admin',approval),/incomplete/)
  const positive={eventId:randomUUID(),reference,status:'verified',identityVerified:true,minimumAge:21,phoneVerified:true,contactVerified:true}
  const send=(fields:object,offset=0,key=secret)=>{
    const raw=JSON.stringify(fields),ts=String(Math.floor(Date.now()/1000)+offset)
    return identityCallback(db,raw,ts,createHmac('sha256',key).update(ts+'.'+raw).digest('hex'))
  }
  await assert.rejects(send(positive,-400),/Invalid callback/)
  await assert.rejects(send(positive,0,randomUUID()),/Invalid callback/)
  await assert.rejects(send({...positive,phoneVerified:false}))
  await assert.rejects(send({...positive,contactVerified:undefined}))
  await assert.rejects(send({...positive,document:'prohibited'}))
  await assert.rejects(send({...positive,minimumAge:18}),/Inactive/)
  await send(positive)
  await assert.rejects(send(positive),/Duplicate/)
  await assert.rejects(assertPaidEventApproved(db,eventId),/approval/)
  await assert.rejects(safetyAction(db,host,approval),/administrator/)
  await safetyAction(db,'demo-admin',approval)
  await assertPaidEventApproved(db,eventId)
  await send({eventId:randomUUID(),reference,status:'revoked'})
  await assert.rejects(assertPaidEventApproved(db,eventId),/approval/)
  await assert.rejects(send({...positive,eventId:randomUUID()}),/Inactive/)
})
