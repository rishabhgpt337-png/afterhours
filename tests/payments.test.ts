import { test } from 'node:test'
import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { localDb, one, type DB } from '../lib/db'
import { POST as webhook } from '../app/api/webhook/route'
import { createTicketOrder, demoCaptureOrder, requestRefund, sign } from '../lib/payments'
import { cancelSafely } from '../lib/host-safety'

test('production cannot charge, refund, accept a webhook or mark a capture even with keys configured', () => {
  const result = spawnSync(process.execPath, ['--import','tsx','--input-type=module','-e', `
    import assert from 'node:assert/strict'
    import { requireDemoPayments, requestRefund, captureOrderPayment, createSubscriptionCheckout, handleRazorpayWebhook, sign } from './lib/payments.ts'
    const db = new Proxy({}, { get() { throw Error('Unexpected DB access') } })
    assert.throws(requireDemoPayments, {status:503})
    await assert.rejects(requestRefund(db,'order','actor'), {status:503})
    await assert.rejects(captureOrderPayment(db,{}), {status:503})
    await assert.rejects(createSubscriptionCheckout(db,'club','actor','pro'), {status:503})
    await assert.rejects(handleRazorpayWebhook('{}',sign('{}',process.env.RAZORPAY_WEBHOOK_SECRET)), {status:503})
  `], { encoding:'utf8', env:{...process.env, NODE_ENV:'production', DEMO_MODE:'true',
    RAZORPAY_WEBHOOK_SECRET:randomUUID(), RAZORPAY_KEY_ID:'test', RAZORPAY_KEY_SECRET:randomUUID()}})
  assert.equal(result.status,0,result.stderr)
})

test('test gateway rejects bad evidence; retries produce one receipt, one refund and no orphaned passes', async t => {
  const db = await localDb(true)
  const state = globalThis as typeof globalThis & {afterhours?:Promise<DB>}
  const original = state.afterhours
  const secret = randomUUID()
  state.afterhours = Promise.resolve(db)
  process.env.RAZORPAY_WEBHOOK_SECRET = secret
  t.after(async () => { state.afterhours = original; delete process.env.RAZORPAY_WEBHOOK_SECRET; await db.close?.() })

  const input = {userId:'attendee-22',eventId:'evt-bonobo-disco',tierId:'tier-bonobo-rsvp',quantity:1,
    attendeeName:'Local test', ageAccepted:true, referralCode:'KABIR20'}
  const {order} = await createTicketOrder(db,input)
  await db.query("UPDATE orders SET gateway_order_id='mock_gateway' WHERE id=$1",[order.id])
  async function post(change:Record<string,unknown>={}, forged=false) {
    const entity = {id:'mock_payment', order_id:'mock_gateway', amount:order.total_paise, currency:'INR', status:'captured', ...change}
    const body = JSON.stringify({event:'payment.captured',payload:{payment:{entity}}})
    return (await webhook(new Request('http://localhost/api/webhook',{ method:'POST',body,
      headers:{'x-razorpay-signature':sign(body,forged ? randomUUID() : secret)} }))).status
  }
  assert.equal(await post({},true),401)
  assert.equal(await post({order_id:'missing'}),404)
  assert.equal(await post({currency:'USD'}),400)
  assert.equal(await post({status:'authorized'}),400)
  assert.equal(await post({amount:order.total_paise-1}),409)
  assert.equal((await db.query('SELECT * FROM payment_receipts')).length,0)
  assert.deepEqual(await Promise.all([post(),post()]),[200,200])
  assert.equal(await post({amount:order.total_paise+1}),409)
  assert.equal(await post({id:'different_payment'}),409)
  for (const table of ['payment_receipts','tickets','payouts','referrals']) {
    assert.equal((await db.query('SELECT * FROM '+table+' WHERE order_id=$1',[order.id])).length,1)
  }
  assert.ok(await one(db, "SELECT id FROM audit_logs WHERE entity_id=$1 AND action='payment.captured'",order.id))
  await assert.rejects(requestRefund(db,order.id,'attendee-21'),{status:403})
  await db.query("UPDATE tickets SET status='checked_in',checked_in_at=now() WHERE order_id=$1",[order.id])
  await assert.rejects(requestRefund(db,order.id,input.userId),{status:409})
  const refund = await requestRefund(db,order.id,'demo-admin')
  assert.equal(refund.refundPaise,order.total_paise)
  assert.deepEqual(await requestRefund(db,order.id,input.userId),refund)
  assert.equal(await post(),409)
  assert.equal((await db.query('SELECT * FROM payment_refunds WHERE order_id=$1',[order.id])).length,1)
  for (const [table,status] of [['tickets','refunded'],['referrals','voided'],['payouts','reversed']]) {
    assert.deepEqual(await db.query('SELECT status FROM '+table+' WHERE order_id=$1',[order.id]),[{status}])
  }
  const {order:next} = await createTicketOrder(db,input)
  await assert.rejects(demoCaptureOrder(db,next.id,'attendee-21'),{status:403})
  await db.query("UPDATE orders SET expires_at=now()-interval '1 second' WHERE id=$1",[next.id])
  await assert.rejects(demoCaptureOrder(db,next.id,input.userId),{status:409})
  const {order:paid} = await createTicketOrder(db,input)
  const confirmed = await demoCaptureOrder(db,paid.id,input.userId)
  assert.equal((await demoCaptureOrder(db,paid.id,input.userId)).gateway_payment_id,confirmed.gateway_payment_id)
  await db.transaction(tx => cancelSafely(tx,input.eventId,'demo-admin','fraud'))
  assert.deepEqual(await db.query('SELECT status FROM orders WHERE id=$1',[paid.id]),[{status:'refunded'}])
  assert.deepEqual(await db.query('SELECT amount_paise FROM payment_refunds WHERE order_id=$1',[paid.id]),[{amount_paise:paid.total_paise}])
})
