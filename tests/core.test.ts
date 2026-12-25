import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { POST as webhookPost } from '../app/api/webhook/route'
import { GET as adminGet, POST as adminPost } from '../app/api/admin/route'
import { database, localDb as rawLocalDb, one, type DB } from '../lib/db'

const openedDbs: DB[] = []
async function localDb(memory = false) {
  const db = await rawLocalDb(memory)
  openedDbs.push(db)
  return db
}

after(async () => {
  await Promise.allSettled(openedDbs.map((db) => db.close?.()))
  try {
    const shared = await database()
    await shared.close?.()
  } catch {
    // ignore if shared db was not opened
  }
})
import {
  discoverEvents,
  getEventBySlugOrId,
  getUnlockedPrivateAddress,
} from '../lib/events'
import {
  calculateOrderAmounts,
  captureOrderPayment,
  createTicketOrder,
  feeBreakdown,
  sign,
  validateDiscountCode,
  validSignature,
} from '../lib/payments'
import {
  checkInTicket,
  signTicketPayload,
  verifyTicketToken,
} from '../lib/qr'
import type { Order } from '../lib/types'

test('1. integer-paise fee calculation & discount math are exact', async () => {
  assert.deepEqual(feeBreakdown(49900, 1200, 236), {
    commission: 5988,
    gatewayFee: 1178,
    amount: 51078,
    hostNet: 43912,
  })
  assert.deepEqual(feeBreakdown(0, 1200, 236), {
    commission: 0,
    gatewayFee: 0,
    amount: 0,
    hostNet: 0,
  })

  // 2 tickets @ ₹1,500 (150000 paise each) = 300000 subtotal, ₹300 (30000) discount -> 270000 net
  // 10% (1000 bps) commission = 27000, 2.36% (236 bps) gateway = 6372
  const amounts = calculateOrderAmounts({
    unitPricePaise: 150000,
    quantity: 2,
    discountPaise: 30000,
    commissionBps: 1000,
    gatewayFeeBps: 236,
  })
  assert.deepEqual(amounts, {
    subtotalPaise: 300000,
    discountPaise: 30000,
    netTicketPaise: 270000,
    platformFeePaise: 27000,
    gatewayFeePaise: 6372,
    totalPaise: 276372,
    organizerNetPaise: 243000,
  })

  // Discount larger than subtotal clamps cleanly to 0 total with 0 gateway fee
  const zeroed = calculateOrderAmounts({
    unitPricePaise: 50000,
    quantity: 1,
    discountPaise: 999999,
    commissionBps: 1000,
    gatewayFeeBps: 236,
  })
  assert.equal(zeroed.discountPaise, 50000)
  assert.equal(zeroed.totalPaise, 0)
  assert.equal(zeroed.gatewayFeePaise, 0)
  assert.equal(zeroed.organizerNetPaise, 0)

  // Validate seeded discount code AFTER10 (10% up to ₹500 max)
  const db = await localDb(true)
  const validDisc = await validateDiscountCode(db, {
    code: 'after10',
    subtotalPaise: 300000,
  })
  assert.equal(validDisc.discount.code, 'AFTER10')
  assert.equal(validDisc.discountPaise, 30000)
})

test('2. private event venue_address is stripped publicly and unlocked only after approval + confirmed payment', async () => {
  const pubDiscovery = await discoverEvents({ includePrivate: false, limit: 50 })
  assert.ok(pubDiscovery.events.length > 0)
  for (const evt of pubDiscovery.events) {
    assert.equal(evt.is_private, false)
    assert.equal('venue_address' in evt, false)
    assert.equal('private_invite_code' in evt, false)
  }

  // Even if includePrivate is passed to discoverEvents, venue_address must never be selected
  const withPrivate = await discoverEvents({ includePrivate: true, limit: 50 })
  const privateCard = withPrivate.events.find((e) => e.id === 'evt-hp-worli-penthouse')
  assert.ok(privateCard)
  assert.equal('venue_address' in privateCard, false)

  // Public detail query returns null venue_address and has_locked_address = true
  const detail = await getEventBySlugOrId('worli-sea-link-penthouse-42')
  assert.ok(detail)
  assert.equal(detail.is_private, true)
  assert.equal(detail.venue_address, null)
  assert.equal(detail.lat, null)
  assert.equal(detail.lng, null)
  assert.equal(detail.has_locked_address, true)

  // Random user without order cannot unlock private address
  const unauthUnlock = await getUnlockedPrivateAddress('evt-hp-worli-penthouse', 'attendee-30')
  assert.equal(unauthUnlock, null)

  // User with only a 'requested' (unapproved) order cannot unlock private address
  const pendingUnlock = await getUnlockedPrivateAddress('evt-hp-worli-penthouse', 'demo-attendee')
  assert.equal(pendingUnlock, null)

  // User with a confirmed order on private Pali Hill party CAN unlock the exact street address
  const confirmedUnlock = await getUnlockedPrivateAddress('evt-hp-pali-terrace', 'demo-attendee')
  assert.ok(confirmedUnlock)
  assert.match(confirmedUnlock.venue_address, /Zig Zag Road/)

  // Organizer of the private event can always view their own venue address
  const hostUnlock = await getUnlockedPrivateAddress('evt-hp-worli-penthouse', 'host-07')
  assert.ok(hostUnlock)
  assert.match(hostUnlock.venue_address, /Worli Sea Face/)
})

test('3. Razorpay webhook rejects invalid and tampered HMAC signatures with 401 before DB access', async () => {
  process.env.RAZORPAY_WEBHOOK_SECRET = 'afterhours-webhook-test-secret'
  const raw = '{"event":"payment.captured","payload":{"payment":{"entity":{"id":"pay_1"}}}}'
  const validSig = sign(raw, 'afterhours-webhook-test-secret')

  assert.equal(validSignature(raw, validSig, 'afterhours-webhook-test-secret'), true)
  assert.equal(validSignature(raw, 'deadbeef', 'afterhours-webhook-test-secret'), false)

  // Tampered body (trailing space) -> 401
  const tamperedRes = await webhookPost(
    new Request('http://localhost/api/webhook', {
      method: 'POST',
      headers: { 'x-razorpay-signature': validSig },
      body: raw + ' ',
    })
  )
  assert.equal(tamperedRes.status, 401)

  // Missing signature -> 401
  const missingSigRes = await webhookPost(
    new Request('http://localhost/api/webhook', {
      method: 'POST',
      body: raw,
    })
  )
  assert.equal(missingSigRes.status, 401)
})

test('4. concurrent reservations for the final ticket cannot oversell', async () => {
  const db = await localDb(true)

  // tier-bonobo-rsvp has quantity 180, sold_count 74, event max_capacity 180.
  // Leave exactly 1 ticket remaining on tier-bonobo-rsvp.
  await db.query('UPDATE ticket_tiers SET quantity = 75, sold_count = 74 WHERE id = $1', [
    'tier-bonobo-rsvp',
  ])

  const results = await Promise.allSettled([
    createTicketOrder(db, {
      userId: 'attendee-20',
      eventId: 'evt-bonobo-disco',
      tierId: 'tier-bonobo-rsvp',
      quantity: 1,
      attendeeName: 'Parth Naik',
      ageAccepted: true,
    }),
    createTicketOrder(db, {
      userId: 'attendee-21',
      eventId: 'evt-bonobo-disco',
      tierId: 'tier-bonobo-rsvp',
      quantity: 1,
      attendeeName: 'Aanya Sengupta',
      ageAccepted: true,
    }),
  ])

  const fulfilled = results.filter((r) => r.status === 'fulfilled')
  const rejected = results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[]

  assert.equal(fulfilled.length, 1)
  assert.equal(rejected.length, 1)
  assert.match(String(rejected[0].reason), /sold out/i)

  const heldRow = await one<{ count: number }>(
    db,
    `SELECT count(*)::int AS count FROM orders WHERE tier_id = $1 AND status = 'pending'`,
    'tier-bonobo-rsvp'
  )
  assert.equal(heldRow?.count, 1)
})

test('5. webhook replay / duplicate payment capture is strictly idempotent', async () => {
  const db = await localDb(true)

  const checkout = await createTicketOrder(db, {
    userId: 'attendee-22',
    eventId: 'evt-bonobo-disco',
    tierId: 'tier-bonobo-rsvp',
    quantity: 2,
    attendeeName: 'Neel Kamath',
    attendeeEmail: 'neel@example.com',
    referralCode: 'KABIR20',
    ageAccepted: true,
  })
  const pendingOrder = checkout.order
  assert.equal(pendingOrder.status, 'pending')

  await db.query('UPDATE orders SET gateway_order_id = $1 WHERE id = $2', [
    'order_rzp_replay_01',
    pendingOrder.id,
  ])

  const tierBefore = await one<{ sold_count: number }>(
    db,
    'SELECT sold_count FROM ticket_tiers WHERE id = $1',
    'tier-bonobo-rsvp'
  )

  // Amount mismatch must reject cleanly
  await assert.rejects(
    captureOrderPayment(db, {
      gatewayOrderId: 'order_rzp_replay_01',
      gatewayPaymentId: 'pay_rzp_replay_01',
      amountPaise: 100,
      currency: 'INR',
      status: 'captured',
    }),
    /does not match/
  )

  // Capture twice (simulating Razorpay webhook delivery retry)
  const first = await captureOrderPayment(db, {
    gatewayOrderId: 'order_rzp_replay_01',
    gatewayPaymentId: 'pay_rzp_replay_01',
    amountPaise: pendingOrder.total_paise,
    currency: 'INR',
    status: 'captured',
  })
  const second = await captureOrderPayment(db, {
    gatewayOrderId: 'order_rzp_replay_01',
    gatewayPaymentId: 'pay_rzp_replay_01',
    amountPaise: pendingOrder.total_paise,
    currency: 'INR',
    status: 'captured',
  })

  assert.equal(first?.status, 'confirmed')
  assert.equal(second?.status, 'confirmed')

  const ticketCount = await one<{ count: number }>(
    db,
    'SELECT count(*)::int AS count FROM tickets WHERE order_id = $1',
    pendingOrder.id
  )
  const payoutCount = await one<{ count: number }>(
    db,
    'SELECT count(*)::int AS count FROM payouts WHERE order_id = $1',
    pendingOrder.id
  )
  const referralCount = await one<{ count: number }>(
    db,
    'SELECT count(*)::int AS count FROM referrals WHERE order_id = $1',
    pendingOrder.id
  )
  const tierAfter = await one<{ sold_count: number }>(
    db,
    'SELECT sold_count FROM ticket_tiers WHERE id = $1',
    'tier-bonobo-rsvp'
  )

  assert.equal(ticketCount?.count, 2)
  assert.equal(payoutCount?.count, 1)
  assert.equal(referralCount?.count, 1)
  assert.equal(tierAfter?.sold_count, (tierBefore?.sold_count ?? 0) + 2)
})

test('6. QR ticket signing, authorized check-in, duplicate scan rejection (HH:MM IST), and forged token rejection', async () => {
  const db = await localDb(true)

  const signed = signTicketPayload('tkt-01', 'evt-kittysu-neon')
  assert.deepEqual(verifyTicketToken(signed), {
    ticketId: 'tkt-01',
    eventId: 'evt-kittysu-neon',
  })

  // Forged signature rejected
  const forged = signed.slice(0, -4) + '0000'
  assert.equal(verifyTicketToken(forged), null)
  const forgedScan = await checkInTicket(db, {
    qrToken: forged,
    staffUserId: 'demo-staff',
  })
  assert.equal(forgedScan.valid, false)
  assert.equal(forgedScan.code, 'invalid_signature')

  // Unauthorized attendee cannot scan door tickets
  const unauthScan = await checkInTicket(db, {
    qrToken: signed,
    staffUserId: 'attendee-02',
  })
  assert.equal(unauthScan.valid, false)
  assert.equal(unauthScan.code, 'unauthorized')

  // Authorized door staff checks in ticket once
  const missingAgeCheck = await checkInTicket(db, {
    qrToken: signed,
    staffUserId: 'demo-staff',
    eventId: 'evt-kittysu-neon',
  })
  assert.equal(missingAgeCheck.valid, false)
  const minimumAge = (await db.query<{minimum:number}>("SELECT age_restriction AS minimum FROM events WHERE id='evt-kittysu-neon'"))[0].minimum
  for(const scan of [
    {staffUserId:'demo-staff',minimumAge:minimumAge-1},
    {staffUserId:'demo-club-owner',minimumAge}
  ]) assert.equal((await checkInTicket(db,{...scan,qrToken:signed,photoIdChecked:true})).valid,false)
  const firstScan = await checkInTicket(db, {
    photoIdChecked: true, minimumAge,
    qrToken: signed,
    staffUserId: 'demo-staff',
    eventId: 'evt-kittysu-neon',
  })
  assert.equal(firstScan.valid, true)
  assert.equal(firstScan.code, 'checked_in')
  assert.equal(firstScan.ticket?.status, 'checked_in')

  // Duplicate scan rejects with exact "Already checked in at HH:MM IST"
  const duplicateScan = await checkInTicket(db, {
    qrToken: signed,
    staffUserId: 'demo-staff',
    eventId: 'evt-kittysu-neon',
  })
  assert.equal(duplicateScan.valid, false)
  assert.equal(duplicateScan.code, 'already_checked_in')
  assert.match(duplicateScan.message, /^Already checked in at \d{2}:\d{2} IST$/)
})

test('7. admin platform_config commission update propagates to new order fee breakdown & admin API enforces RBAC', async () => {
  const db = await localDb(true)

  // Verify admin API rejects non-admin caller (default demo persona outside request cookies is demo-attendee)
  const unauthAdminGet = await adminGet(new Request('http://localhost:3100/api/admin?section=overview'))
  assert.equal(unauthAdminGet.status, 403)

  const badOriginPost = await adminPost(
    new Request('http://localhost:3100/api/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', origin: 'https://evil.example' },
      body: JSON.stringify({ action: 'user-action', userId: 'demo-host', operation: 'verify' }),
    })
  )
  assert.equal(badOriginPost.status, 403)

  // Update platform_config commission to 15% (1500 bps) and gateway fee to 3% (300 bps)
  await db.query(
    'UPDATE platform_config SET default_commission_bps = $1, gateway_fee_bps = $2 WHERE id = 1',
    [1500, 300]
  )

  // Create order on an independent host event (evt-hp-chapel-road, price 79900 paise, no approval required)
  const { order } = await createTicketOrder(db, {
    userId: 'attendee-23',
    eventId: 'evt-hp-chapel-road',
    tierId: 'tier-hp-chapel-ga',
    quantity: 1,
    attendeeName: 'Zara Rodrigues',
    ageAccepted: true,
  })

  const expected = calculateOrderAmounts({
    unitPricePaise: 79900,
    quantity: 1,
    discountPaise: 0,
    commissionBps: 1500,
    gatewayFeeBps: 300,
  })

  assert.equal(order.platform_fee_paise, expected.platformFeePaise)
  assert.equal(order.gateway_fee_paise, expected.gatewayFeePaise)
  assert.equal(order.total_paise, expected.totalPaise)
  assert.equal(order.organizer_net_paise, expected.organizerNetPaise)
  assert.equal((order as Order).platform_fee_paise, Math.round((79900 * 1500) / 10000))
})
