import { test } from 'node:test'
import assert from 'node:assert/strict'
import { localDb,one } from '../lib/db'
import { capture,feeBreakdown,reserve,sign,validSignature } from '../lib/payments'
import { POST } from '../app/api/webhook/route'

test('fee calculation works in integer paise',()=>{
  assert.deepEqual(feeBreakdown(49900,500,236),{commission:2495,gatewayFee:1178,amount:51078,hostNet:47405})
  assert.deepEqual(feeBreakdown(0,500,236),{commission:0,gatewayFee:0,amount:0,hostNet:0})
})
test('webhook rejects altered and malformed signatures before opening the database',async()=>{
  process.env.RAZORPAY_WEBHOOK_SECRET='test-secret'
  const raw='{"event":"payment.captured"}'
  const signature=sign(raw,'test-secret')
  assert.equal(validSignature(raw,signature,'test-secret'),true)
  assert.equal(validSignature(raw,'garbage','test-secret'),false)
  const res=await POST(new Request('http://localhost/api/webhook',{method:'POST',headers:{'x-razorpay-signature':signature},body:raw+' '}))
  assert.equal(res.status,401)
})
test('concurrent reservations for the final seat cannot oversell',async()=>{
  const db=await localDb(true)
  await db.query("UPDATE events SET capacity=1 WHERE id='board-games'")
  const results=await Promise.allSettled([reserve(db,'demo','board-games-general',false),reserve(db,'dev','board-games-general',false)])
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1)
  assert.match(String((results.find(r=>r.status==='rejected') as PromiseRejectedResult).reason),/sold out/)
  assert.equal((await one<{n:number}>(db,'SELECT count(*)::int AS n FROM tickets')).n,1)
})
test('capture matches expected price and issues only one ticket on webhook replay',async()=>{
  const db=await localDb(true)
  await db.query("INSERT INTO orders(id,user_id,tier_id,state,amount,host_net,gateway_order) VALUES('test','demo','rooftop-frequency-general','pending',51078,47405,'order_test')")
  const payment={id:'pay_test',order_id:'order_test',amount:51078,currency:'INR',status:'captured'}
  await assert.rejects(capture(db,{...payment,amount:1}),/does not match/)
  await capture(db,payment)
  await capture(db,payment)
  assert.equal((await one<{n:number}>(db,'SELECT count(*)::int AS n FROM tickets')).n,1)
  assert.equal((await one<{n:number}>(db,'SELECT count(*)::int AS n FROM payouts')).n,1)
})