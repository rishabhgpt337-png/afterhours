import { test } from 'node:test'
import assert from 'node:assert/strict'
import { localDb, one } from '../lib/db'
import {
  checkoutSourceFromReferer, getHostAnalytics, getResumableOrder,
  normalizeSource, recordCheckoutSource,
} from '../lib/host-analytics'
import type { Order } from '../lib/types'

test('checkout attribution accepts only coarse campaign tags', () => {
  const api = 'https://test.invalid/api/checkout'
  assert.equal(normalizeSource('reels'), 'reels')
  assert.equal(normalizeSource('promoter'), 'unknown')
  assert.equal(normalizeSource('person@example.org'), 'unknown')
  assert.equal(checkoutSourceFromReferer('https://test.invalid/events/night/checkout?source=instagram&invite=hidden', api), 'instagram')
  assert.equal(checkoutSourceFromReferer('https://other.invalid/events/night/checkout?source=instagram', api), 'unknown')
  assert.equal(checkoutSourceFromReferer('https://test.invalid/account?source=reels', api), 'unknown')
})

test('owner analytics use confirmed orders, authoritative referrals and original buyer holds only', async t => {
  const db = await localDb(true)
  t.after(() => db.close?.())
  const event = 'evt-bonobo-disco'
  const owner = 'club-owner-03'
  const buyer = 'attendee-22'
  const report = () => getHostAnalytics(db, owner, event)
  const before = await report()
  assert.ok(before)
  assert.equal(await getHostAnalytics(db, 'host-07', event), null)
  assert.equal(await getHostAnalytics(db, buyer, event), null)
  assert.ok((await getHostAnalytics(db, owner))?.events.length)

  const order = await one<Order>(db,
    "INSERT INTO orders (id, user_id, event_id, status, total_paise, expires_at) VALUES ('qa-hold', $1, $2, 'pending', 50000, now()+interval '10 minutes') RETURNING *",
    buyer, event)
  assert.ok(order)
  await recordCheckoutSource(db, order, 'attendee-21', 'external')
  await recordCheckoutSource(db, order, buyer, 'reels')
  await recordCheckoutSource(db, order, buyer, 'instagram')
  assert.deepEqual(await db.query('SELECT source FROM checkout_attribution WHERE order_id=$1', [order.id]), [{ source: 'reels' }])

  const resume = () => getResumableOrder(db, buyer, order.id, event)
  assert.equal((await resume())?.id, order.id)
  assert.equal(await getResumableOrder(db, 'attendee-21', order.id, event), undefined)
  assert.equal(await getResumableOrder(db, buyer, order.id, 'other'), undefined)
  assert.equal((await report())?.metrics.pending_count, before.metrics.pending_count + 1)
  await db.query("UPDATE orders SET expires_at=now()-interval '1 minute' WHERE id=$1", [order.id])
  assert.equal(await resume(), undefined)
  assert.equal((await report())?.metrics.expired_count, before.metrics.expired_count + 1)
  await db.query("UPDATE orders SET expires_at=now()+interval '1 minute' WHERE id=$1", [order.id])
  await db.query("UPDATE events SET status='cancelled' WHERE id=$1", [event])
  assert.equal(await resume(), undefined)
  await db.query("UPDATE events SET status='published' WHERE id=$1", [event])

  await db.query("UPDATE orders SET status='confirmed',total_paise=2147483647 WHERE id=$1", [order.id])
  assert.equal(await resume(), undefined)
  const result = await report()
  assert.ok(result)
  assert.equal(result.metrics.gross_paise, before.metrics.gross_paise + 2147483647)
  assert.equal(result.sources.find(s => s.source === 'reels')?.orders, 1)
  assert.doesNotMatch(JSON.stringify(result), /attendee-22|qa-hold|attendee_email|phone|qr_code/)
  await db.query("INSERT INTO referrals (id, promoter_id, order_id, event_id, commission_paise, status) SELECT 'qa-ref', id, $1, $2, 1500, 'approved' FROM promoters WHERE referral_code='KABIR20'", [order.id, event])
  const promoted = await report()
  assert.ok(promoted)
  assert.equal(promoted.sources.some(s => s.source === 'reels'), false)
  assert.equal(promoted.promoters.find(p => p.referral_code === 'KABIR20')?.commission_paise, 1500 + (before.promoters.find(p => p.referral_code === 'KABIR20')?.commission_paise ?? 0))
  await db.query("UPDATE orders SET status='refunded' WHERE id=$1", [order.id])
  assert.deepEqual((await report())?.metrics, before.metrics)
})
