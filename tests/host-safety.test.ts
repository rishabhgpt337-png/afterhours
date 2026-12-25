import test from 'node:test'
import assert from 'node:assert/strict'
import { localDb, one } from '../lib/db'
import { assertPaidEventApproved, managePayout, reviewQueue, safetyAction, buyerStatus } from '../lib/host-safety'

test('paid review, independent attendance, hold, disputes, reconciliation and reversal',async t=>{
  const db=await localDb(true)
  t.after(async()=>{await db.close?.()})
  const host='s-host', admin='demo-admin', eventId='s-event'
  await db.query(`INSERT INTO profiles(id,display_name,role,is_verified,razorpay_account_id)
    VALUES ('s-host','Host','host',true,'acc_test_settle'),('s-one','A','attendee',true,null),('s-two','B','attendee',true,null)`)
  await db.query(`INSERT INTO events(id,organizer_id,title,slug,description,cover,starts_at,ends_at,
    venue_name,venue_address,area,category,max_capacity,status)
    VALUES ('s-event','s-host','Safety','s-event','','',now()+interval '1 day',now()+interval '2 days',
    'Test','Example address','Test','nightclub',20,'draft')`)
  await db.query("INSERT INTO ticket_tiers(id,event_id,name,price_paise,quantity) VALUES ('s-tier','s-event','GA',10000,20)")
  const submit={action:'submit',eventId,method:'manual',consent:true,providerCase:'kyc_case',venueCase:'venue_case',contact:'demo@example.invalid',permits:true}
  await assert.rejects(assertPaidEventApproved(db,eventId),/approval/)
  await assert.rejects(safetyAction(db,'demo-host',submit),/organizer/)
  await assert.rejects(safetyAction(db,host,{...submit,consent:false}))
  await safetyAction(db,host,submit)
  const reference=(await reviewQueue(db,host)).events[0].reference
  const approval={action:'approve',eventId,reference,phoneVerified:true,ageVerified:true,contactVerified:true,identity:true,business:true,legalAccount:true,kyc:true,venue:true,policy:true}
  await assert.rejects(safetyAction(db,admin,{...approval,contactVerified:false}))
  await assert.rejects(safetyAction(db,host,approval),/administrator/)
  await assert.rejects(safetyAction(db,admin,{...approval,kyc:false}))
  await safetyAction(db,admin,approval)
  await assertPaidEventApproved(db,eventId)
  assert.equal((await reviewQueue(db,host)).events.length,1)
  await db.query("UPDATE profiles SET razorpay_account_id='acc_other' WHERE id='s-host'")
  await assert.rejects(assertPaidEventApproved(db,eventId),/cleared/)
  await db.query("UPDATE profiles SET razorpay_account_id='acc_test_settle' WHERE id='s-host'")
  await db.query("UPDATE events SET starts_at=now()-interval '54 hours',ends_at=now()-interval '49 hours' WHERE id='s-event'")
  for(const who of ['s-one','s-two']){
    await db.query(`INSERT INTO orders(id,user_id,event_id,status,unit_price_paise,total_paise,platform_fee_paise,gateway_fee_paise,
      organizer_net_paise,gateway_payment_id,paid_at) VALUES ($1,$1,'s-event','confirmed',10000,10236,1000,236,9000,$1,now()-interval '56 hours')`,[who])
    await db.query("INSERT INTO payment_receipts(order_id,payment_id,amount_paise,currency) VALUES ($1,$1,10236,'INR')",[who])
    await db.query(`INSERT INTO tickets(id,order_id,event_id,attendee_name,qr_code,status,checked_in_at,checked_in_by)
      VALUES ($1,$1,'s-event','Test',$1,'checked_in',now()-interval '51 hours','s-host')`,[who])
  }
  await db.query(`INSERT INTO payouts(id,order_id,recipient_id,amount_paise,hold_until)
    VALUES ('s-payout','s-one','s-host',9000,now()+interval '1 hour')`)
  const release=()=>db.transaction(tx=>managePayout(tx,admin,'s-payout','approve'))
  const complete={action:'complete',eventId,proof:'venue_proof'}
  const confirm={action:'confirm',orderId:'s-one'}
  await assert.rejects(safetyAction(db,'s-two',confirm),/booking/)
  await assert.rejects(safetyAction(db,'s-one',confirm),/scan/)
  await db.query("UPDATE tickets SET checked_in_by='demo-staff' WHERE event_id='s-event'")
  await assert.rejects(safetyAction(db,'s-one',confirm),/scan/)
  await db.query("INSERT INTO door_age_checks(ticket_id,staff_id,minimum_age) SELECT id,checked_in_by,21 FROM tickets WHERE event_id='s-event'")
  await safetyAction(db,'s-one',confirm)
  await safetyAction(db,'s-one',confirm)
  await assert.rejects(safetyAction(db,admin,complete),/two independent/)
  await safetyAction(db,'s-two',{...confirm,orderId:'s-two'})
  await safetyAction(db,admin,complete)
  await assert.rejects(release(),/Hold active/)
  await db.query("UPDATE payouts SET hold_until=now()-interval '1 hour' WHERE id='s-payout'")
  await safetyAction(db,'s-one',{action:'dispute',orderId:'s-one',reason:'fraud'})
  await assert.rejects(release(),/Hold active/)
  await assert.rejects(assertPaidEventApproved(db,eventId),/approval/)
  await safetyAction(db,admin,{action:'dismiss',eventId,orderId:'s-one',proof:'venue_investigation'})
  await db.query("UPDATE payouts SET amount_paise=9001 WHERE id='s-payout'")
  await assert.rejects(release(),/Hold active/)
  await db.query("UPDATE payouts SET amount_paise=9000 WHERE id='s-payout'")
  await db.query("UPDATE payment_receipts SET amount_paise=1 WHERE order_id='s-two'")
  await assert.rejects(release(),/Hold active/)
  await db.query("UPDATE payment_receipts SET amount_paise=10236 WHERE order_id='s-two'")
  await release()
  await release()
  assert.equal((await one<{status:string}>(db,"SELECT status FROM payouts WHERE id='s-payout'"))?.status,'processed')
  await safetyAction(db,'s-two',{action:'dispute',orderId:'s-two',reason:'no_show'})
  await safetyAction(db,admin,{action:'cancel',eventId,reason:'no_show'})
  assert.equal((await buyerStatus(db,'s-two','s-two')).dispute,'refunded')
  assert.equal((await one<{status:string}>(db,"SELECT status FROM payouts WHERE id='s-payout'"))?.status,'reversed')
  await assert.rejects(release(),/closed/)
})
