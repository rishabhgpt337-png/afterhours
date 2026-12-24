import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { database, demo, one, type DB } from './db'
import { assertBuyerAge } from './age'
import { assertPaidEventApproved } from './host-safety'
import { signTicketPayload } from './qr'
import type {
  ClubSubscriptionTier,
  DiscountCode,
  Order,
  PlatformConfig,
} from './types'

export class AppError extends Error {
  constructor(
    message: string,
    public status: number = 400,
    public definitive: boolean = false
  ) {
    super(message)
  }
}

export const sign = (value: string, secret: string): string =>
  createHmac('sha256', secret).update(value).digest('hex')

export function validSignature(value: string, signature: string, secret: string): boolean {
  return (
    /^[a-f0-9]{64}$/i.test(signature) &&
    timingSafeEqual(
      Buffer.from(sign(value, secret), 'hex'),
      Buffer.from(signature.toLowerCase(), 'hex')
    )
  )
}

import { feeBreakdown, calculateOrderAmounts } from './pricing'
export { feeBreakdown, calculateOrderAmounts }

const DEFAULT_CONFIG: Omit<PlatformConfig, 'id' | 'updated_at'> = {
  default_commission_bps: 1000,
  club_commission_bps: 1200,
  gateway_fee_bps: 236,
  promoter_default_bps: 500,
  club_basic_fee_paise: 200000,
  club_pro_fee_paise: 499900,
  club_enterprise_fee_paise: 999900,
  payout_hold_hours: 24,
}

export async function getPlatformConfig(db: DB): Promise<PlatformConfig> {
  const row = await one<PlatformConfig>(db, 'SELECT * FROM platform_config WHERE id = 1')
  return (
    row ?? {
      id: 1,
      ...DEFAULT_CONFIG,
      updated_at: new Date().toISOString(),
    }
  )
}

export async function audit(
  db: DB,
  actorId: string | null,
  action: string,
  entityId: string,
  entityType = 'system',
  metadata: Record<string, unknown> = {}
) {
  await db.query(
    `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [actorId, action, entityType, entityId, JSON.stringify(metadata)]
  )
}

// No live provider is enabled. This check precedes every financial mutation.
export function requireDemoPayments() {
  if (!demo || process.env.NODE_ENV === 'production') {
    throw new AppError('Payments and refunds are unavailable until provider onboarding is complete.', 503)
  }
}

export async function checkBuyerAge(db: DB, userId: string, eventId: string) {
  try {
    await assertBuyerAge(db, userId, eventId)
  } catch {
    throw new AppError('Verify your date of birth and meet the event age requirement to continue.', 403)
  }
}

async function checkEventPayment(db: DB, userId: string, eventId: string, amount: number) {
  if (amount > 0) requireDemoPayments()
  await checkBuyerAge(db, userId, eventId)
  if (amount > 0) await assertPaidEventApproved(db, eventId)
}

export async function validateDiscountCode(
  db: DB,
  params: { code: string; eventId?: string | null; clubId?: string | null; subtotalPaise: number }
): Promise<{ discount: DiscountCode; discountPaise: number }> {
  const normalized = params.code.trim().toUpperCase()
  if (!normalized) throw new AppError('Enter a valid discount code.', 400)

  const row = await one<DiscountCode>(
    db,
    'SELECT * FROM discount_codes WHERE UPPER(code) = $1 AND active = true',
    normalized
  )
  if (!row) throw new AppError('Discount code not found or inactive.', 404)
  if (row.expires_at && new Date(row.expires_at) <= new Date()) {
    throw new AppError('This discount code has expired.', 409)
  }
  if (row.max_uses !== null && row.used_count >= row.max_uses) {
    throw new AppError('This discount code has reached its redemption limit.', 409)
  }
  if (row.event_id && row.event_id !== params.eventId) {
    throw new AppError('Discount code is not valid for this event.', 400)
  }
  if (row.club_id && row.club_id !== params.clubId) {
    throw new AppError('Discount code is not valid for this venue.', 400)
  }
  if (params.subtotalPaise < row.min_order_paise) {
    throw new AppError(
      `Minimum order of ₹${Math.round(row.min_order_paise / 100)} required for ${row.code}.`,
      400
    )
  }

  let discountPaise =
    row.discount_type === 'percent'
      ? Math.round((params.subtotalPaise * row.discount_value) / 100)
      : row.discount_value

  if (row.max_discount_paise !== null) {
    discountPaise = Math.min(discountPaise, row.max_discount_paise)
  }
  discountPaise = Math.min(params.subtotalPaise, Math.max(0, discountPaise))

  return { discount: row, discountPaise }
}

async function issueTicketsForOrder(
  tx: DB,
  order: Pick<Order, 'id' | 'user_id' | 'event_id' | 'tier_id' | 'quantity' | 'order_type'>,
  attendee: { name: string; email?: string | null; phone?: string | null }
) {
  if (!order.event_id) return
  const count = order.order_type === 'vip_table' ? 1 : order.quantity
  for (let i = 0; i < count; i++) {
    const ticketId = `tkt-${randomUUID().slice(0, 12)}`
    const qrCode = signTicketPayload(ticketId, order.event_id)
    const guestLabel = count > 1 && i > 0 ? `${attendee.name} (Guest ${i})` : attendee.name
    await tx.query(
      `INSERT INTO tickets (id, order_id, event_id, tier_id, attendee_name, attendee_email, attendee_phone, qr_code, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'valid')`,
      [
        ticketId,
        order.id,
        order.event_id,
        order.tier_id,
        guestLabel,
        attendee.email ?? null,
        attendee.phone ?? null,
        qrCode,
      ]
    )
  }
}

async function finalizeConfirmedOrderSideEffects(
  tx: DB,
  order: Order,
  attendee: { name: string; email?: string | null; phone?: string | null }
) {
  await issueTicketsForOrder(tx, order, attendee)

  if (order.order_type === 'ticket' && order.tier_id) {
    await tx.query(
      'UPDATE ticket_tiers SET sold_count = sold_count + $1 WHERE id = $2',
      [order.quantity, order.tier_id]
    )
  } else if (order.order_type === 'vip_table' && order.vip_table_id) {
    await tx.query(
      'UPDATE vip_tables SET booked_slots = booked_slots + 1 WHERE id = $1',
      [order.vip_table_id]
    )
  }

  if (order.discount_code) {
    await tx.query(
      'UPDATE discount_codes SET used_count = used_count + 1 WHERE UPPER(code) = $1',
      [order.discount_code.toUpperCase()]
    )
  }

  // Promoter referral commission (prevent self-referral)
  if (order.referral_code && order.event_id) {
    const promoter = await one<{ id: string; user_id: string; commission_bps: number }>(
      tx,
      `SELECT id, user_id, commission_bps FROM promoters
       WHERE UPPER(referral_code) = $1 AND status = 'active'`,
      order.referral_code.trim().toUpperCase()
    )
    if (promoter && promoter.user_id !== order.user_id) {
      const netTicketBase = Math.max(0, order.total_paise - order.gateway_fee_paise)
      const commissionPaise = Math.round((netTicketBase * promoter.commission_bps) / 10000)
      if (commissionPaise > 0) {
        await tx.query(
          `INSERT INTO referrals (id, promoter_id, order_id, event_id, commission_paise, status)
           VALUES ($1, $2, $3, $4, $5, 'approved')
           ON CONFLICT (order_id) DO NOTHING`,
          [`ref-${randomUUID().slice(0, 12)}`, promoter.id, order.id, order.event_id, commissionPaise]
        )
        await tx.query(
          'UPDATE promoters SET total_earned_paise = total_earned_paise + $1 WHERE id = $2',
          [commissionPaise, promoter.id]
        )
      }
    }
  }

  // Create on_hold payout ledger entry for organizer / club
  if (order.organizer_net_paise > 0 && order.event_id) {
    const evt = await one<{
      organizer_id: string
      club_id: string | null
      club_owner_id: string | null
      starts_at: string
    }>(
      tx,
      `SELECT e.organizer_id, e.club_id, c.owner_id AS club_owner_id, COALESCE(e.ends_at,e.starts_at+interval '4 hours') AS starts_at
       FROM events e
       LEFT JOIN clubs c ON c.id = e.club_id
       WHERE e.id = $1`,
      order.event_id
    )
    if (evt) {
      const cfg = await getPlatformConfig(tx)
      const recipientId = evt.club_owner_id || evt.organizer_id
      const recipientType = evt.club_id ? 'club' : 'organizer'
      const holdBase = Math.max(Date.now(), new Date(evt.starts_at).getTime())
      const holdUntil = new Date(holdBase + Math.max(48, cfg.payout_hold_hours) * 3600 * 1000).toISOString()

      await tx.query(
        `INSERT INTO payouts (id, order_id, recipient_id, club_id, recipient_type, amount_paise, status, hold_until)
         VALUES ($1, $2, $3, $4, $5, $6, 'on_hold', $7)
         ON CONFLICT (order_id) DO NOTHING`,
        [
          `pay-${randomUUID().slice(0, 12)}`,
          order.id,
          recipientId,
          evt.club_id,
          recipientType,
          order.organizer_net_paise,
          holdUntil,
        ]
      )
    }
  }

  await tx.query(
    `INSERT INTO notifications (id, user_id, title, body, kind, link)
     VALUES ($1, $2, $3, $4, 'ticket', '/account/tickets')`,
    [
      `notif-${randomUUID().slice(0, 12)}`,
      order.user_id,
      order.order_type === 'vip_table' ? 'VIP table booking confirmed' : 'Tickets confirmed',
      'Your QR pass is ready in My Tickets.',
    ]
  )
}

export interface CreateTicketOrderInput {
  userId: string
  eventId: string
  tierId: string
  quantity: number
  attendeeName: string
  attendeeEmail?: string | null
  attendeePhone?: string | null
  discountCode?: string | null
  referralCode?: string | null
  inviteCode?: string | null
  ageAccepted: boolean
}

export interface CheckoutResponse {
  order: Order
  demoCheckout: boolean
  razorpay: {
    key: string
    orderId: string
    amount: number
  } | null
}

/**
 * Reserve inventory and create a ticket order (or approval request / instant free confirmation).
 */
export async function createTicketOrder(
  db: DB,
  input: CreateTicketOrderInput
): Promise<CheckoutResponse> {
  if (!Number.isInteger(input.quantity) || input.quantity < 1) {
    throw new AppError('Select at least 1 ticket.', 400)
  }

  const result = await db.transaction(async (tx) => {
    const evt = await one<{
      id: string
      organizer_id: string
      club_id: string | null
      title: string
      status: string
      starts_at: string
      ends_at: string | null
      age_restriction: number
      is_private: boolean
      private_invite_code: string | null
      approval_required: boolean
      max_capacity: number
      commission_override_bps: number | null
      club_commission_bps: number | null
    }>(
      tx,
      `SELECT e.*, c.commission_bps AS club_commission_bps
       FROM events e
       LEFT JOIN clubs c ON c.id = e.club_id
       WHERE e.id = $1
       FOR UPDATE OF e`,
      input.eventId
    )

    if (!evt || evt.status !== 'published') {
      throw new AppError('This event is not open for booking.', 409)
    }
    if (new Date(evt.starts_at) <= new Date()) {
      throw new AppError('Booking for this event has closed.', 409)
    }
    if (evt.age_restriction > 0 && !input.ageAccepted) {
      throw new AppError(`You must confirm you are ${evt.age_restriction}+ to book.`, 400)
    }
    if (evt.is_private && evt.private_invite_code) {
      const provided = (input.inviteCode || '').trim().toUpperCase()
      const approvedOrder = await one<{ id: string }>(
        tx,
        `SELECT id FROM orders
         WHERE user_id = $1 AND event_id = $2 AND status IN ('approved', 'confirmed')
         LIMIT 1`,
        input.userId,
        evt.id
      )
      if (!approvedOrder && provided !== evt.private_invite_code.toUpperCase() && !evt.approval_required) {
        throw new AppError('A valid invite code is required for this private event.', 403)
      }
    }

    const tier = await one<{
      id: string
      event_id: string
      name: string
      price_paise: number
      quantity: number
      sold_count: number
      max_per_order: number
      sales_starts_at: string | null
      sales_ends_at: string | null
    }>(
      tx,
      'SELECT * FROM ticket_tiers WHERE id = $1 AND event_id = $2 FOR UPDATE',
      input.tierId,
      evt.id
    )
    if (!tier) throw new AppError('Ticket tier not found.', 404)
    if (input.quantity > tier.max_per_order) {
      throw new AppError(`Maximum ${tier.max_per_order} tickets allowed per order.`, 400)
    }
    const now = new Date()
    if (tier.sales_starts_at && new Date(tier.sales_starts_at) > now) {
      throw new AppError('Ticket sales for this tier have not started yet.', 409)
    }
    if (tier.sales_ends_at && new Date(tier.sales_ends_at) < now) {
      throw new AppError('Ticket sales for this tier have ended.', 409)
    }

    // Check both sold_count and active unexpired holds
    const activeHolds = await one<{ tier_held: number; event_held: number }>(
      tx,
      `SELECT
        COALESCE(SUM(quantity) FILTER (WHERE tier_id = $1), 0)::int AS tier_held,
        COALESCE(SUM(quantity), 0)::int AS event_held
       FROM orders
       WHERE event_id = $2
         AND order_type = 'ticket'
         AND status IN ('creating', 'pending')
         AND (expires_at IS NULL OR expires_at > now())`,
      tier.id,
      evt.id
    )
    const eventSoldRow = await one<{ total_sold: number }>(
      tx,
      'SELECT COALESCE(SUM(sold_count), 0)::int AS total_sold FROM ticket_tiers WHERE event_id = $1',
      evt.id
    )

    const tierRemaining = tier.quantity - tier.sold_count - (activeHolds?.tier_held ?? 0)
    const eventRemaining =
      evt.max_capacity - (eventSoldRow?.total_sold ?? 0) - (activeHolds?.event_held ?? 0)

    if (tierRemaining < input.quantity || eventRemaining < input.quantity) {
      throw new AppError('This ticket tier has sold out.', 409)
    }

    const cfg = await getPlatformConfig(tx)
    const commissionBps =
      evt.commission_override_bps ??
      (evt.club_id ? evt.club_commission_bps ?? cfg.club_commission_bps : cfg.default_commission_bps)

    const subtotalPaise = tier.price_paise * input.quantity
    let discountPaise = 0
    let normalizedDiscountCode: string | null = null
    if (input.discountCode?.trim() && subtotalPaise > 0) {
      const validated = await validateDiscountCode(tx, {
        code: input.discountCode,
        eventId: evt.id,
        clubId: evt.club_id,
        subtotalPaise,
      })
      discountPaise = validated.discountPaise
      normalizedDiscountCode = validated.discount.code
    }

    const amounts = calculateOrderAmounts({
      unitPricePaise: tier.price_paise,
      quantity: input.quantity,
      discountPaise,
      commissionBps,
      gatewayFeeBps: cfg.gateway_fee_bps,
    })

    await checkEventPayment(tx, input.userId, evt.id, amounts.totalPaise)

    // Check if user already has an approved request for this event/tier
    const approvedExisting = await one<Order>(
      tx,
      `SELECT * FROM orders
       WHERE user_id = $1 AND event_id = $2 AND tier_id = $3 AND status = 'approved'
       ORDER BY created_at DESC LIMIT 1`,
      input.userId,
      evt.id,
      tier.id
    )

    const needsApproval = evt.approval_required && !approvedExisting
    const nextStatus = needsApproval
      ? 'requested'
      : amounts.totalPaise === 0
        ? 'confirmed'
        : 'pending'

    const orderId = approvedExisting?.id || `ord-${randomUUID().slice(0, 12)}`
    const expiresAt =
      nextStatus === 'pending' ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null
    const paidAt = nextStatus === 'confirmed' ? new Date().toISOString() : null
    const referralCode = input.referralCode?.trim().toUpperCase() || null

    if (approvedExisting) {
      await tx.query(
        `UPDATE orders SET
          status = $1, quantity = $2, unit_price_paise = $3, total_paise = $4,
          platform_fee_paise = $5, gateway_fee_paise = $6, organizer_net_paise = $7,
          discount_code = $8, discount_paise = $9, referral_code = $10,
          expires_at = $11, paid_at = $12
         WHERE id = $13`,
        [
          nextStatus,
          input.quantity,
          tier.price_paise,
          amounts.totalPaise,
          amounts.platformFeePaise,
          amounts.gatewayFeePaise,
          amounts.organizerNetPaise,
          normalizedDiscountCode,
          amounts.discountPaise,
          referralCode,
          expiresAt,
          paidAt,
          orderId,
        ]
      )
    } else {
      await tx.query(
        `INSERT INTO orders (
          id, user_id, event_id, club_id, tier_id, order_type, status,
          quantity, unit_price_paise, total_paise, platform_fee_paise,
          gateway_fee_paise, organizer_net_paise, discount_code, discount_paise,
          referral_code, expires_at, paid_at
        ) VALUES ($1,$2,$3,$4,$5,'ticket',$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
        [
          orderId,
          input.userId,
          evt.id,
          evt.club_id,
          tier.id,
          nextStatus,
          input.quantity,
          tier.price_paise,
          amounts.totalPaise,
          amounts.platformFeePaise,
          amounts.gatewayFeePaise,
          amounts.organizerNetPaise,
          normalizedDiscountCode,
          amounts.discountPaise,
          referralCode,
          expiresAt,
          paidAt,
        ]
      )
    }

    const order = (await one<Order>(tx, 'SELECT * FROM orders WHERE id = $1', orderId))!

    if (nextStatus === 'confirmed') {
      await finalizeConfirmedOrderSideEffects(tx, order, {
        name: input.attendeeName,
        email: input.attendeeEmail,
        phone: input.attendeePhone,
      })
    } else if (nextStatus === 'requested') {
      await tx.query(
        `INSERT INTO notifications (id, user_id, title, body, kind, link)
         VALUES ($1, $2, 'New guestlist request', $3, 'approval', '/host/approvals')`,
        [
          `notif-${randomUUID().slice(0, 12)}`,
          evt.organizer_id,
          `${input.attendeeName} requested ${input.quantity} pass(es) for ${evt.title}.`,
        ]
      )
    }

    await audit(tx, input.userId, `order.${nextStatus}`, order.id, 'order')

    return { order }
  })

  return { order: result.order, demoCheckout: result.order.status === 'pending', razorpay: null }
}

export interface CreateVipTableOrderInput {
  userId: string
  vipTableId: string
  attendeeName: string
  attendeeEmail?: string | null
  attendeePhone?: string | null
  referralCode?: string | null
  ageAccepted: boolean
}

/** Reserve a VIP table slot and create a deposit checkout order. */
export async function createVipTableOrder(
  db: DB,
  input: CreateVipTableOrderInput
): Promise<CheckoutResponse> {
  if (!input.ageAccepted) {
    throw new AppError('Confirm the venue age requirement (21+) to reserve a VIP table.', 400)
  }

  const order = await db.transaction(async (tx) => {
    const table = await one<{
      id: string
      club_id: string | null
      event_id: string | null
      name: string
      deposit_paise: number
      min_spend_paise: number
      slots: number
      booked_slots: number
    }>(tx, 'SELECT * FROM vip_tables WHERE id = $1 FOR UPDATE', input.vipTableId)

    if (!table) throw new AppError('VIP table not found.', 404)

    const held = await one<{ count: number }>(
      tx,
      `SELECT count(*)::int AS count FROM orders
       WHERE vip_table_id = $1 AND status IN ('creating', 'pending')
         AND (expires_at IS NULL OR expires_at > now())`,
      table.id
    )
    if (table.booked_slots + (held?.count ?? 0) >= table.slots) {
      throw new AppError('All slots for this VIP table are currently booked.', 409)
    }

    const cfg = await getPlatformConfig(tx)
    let commissionBps = cfg.club_commission_bps
    if (table.club_id) {
      const club = await one<{ commission_bps: number }>(
        tx,
        'SELECT commission_bps FROM clubs WHERE id = $1',
        table.club_id
      )
      if (club) commissionBps = club.commission_bps
    }

    const chargeBase = table.deposit_paise > 0 ? table.deposit_paise : table.min_spend_paise
    const amounts = calculateOrderAmounts({
      unitPricePaise: chargeBase,
      quantity: 1,
      discountPaise: 0,
      commissionBps,
      gatewayFeeBps: cfg.gateway_fee_bps,
    })

    if (table.event_id) {
      const event = await one<{ id: string }>(tx,
        "SELECT id FROM events WHERE id=$1 AND club_id=$2 AND status='published' AND starts_at>now() AND NOT is_private AND NOT approval_required FOR UPDATE",
        table.event_id, table.club_id)
      if (!event) throw new AppError('This event is unavailable for direct VIP booking.', 409)
      await checkEventPayment(tx, input.userId, table.event_id, amounts.totalPaise)
    } else if (amounts.totalPaise > 0) {
      throw new AppError('Paid VIP bookings require an approved event.', 403)
    } else {
      // No event age or attendance evidence can be tied to a standalone table.
      throw new AppError('Choose a VIP table linked to a published event.', 409)
    }
    const orderId = 'ord-' + randomUUID().slice(0, 12)
    const status = amounts.totalPaise === 0 ? 'confirmed' : 'pending'
    const expiresAt =
      status === 'pending' ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null
    const paidAt = status === 'confirmed' ? new Date().toISOString() : null

    await tx.query(
      `INSERT INTO orders (
        id, user_id, event_id, club_id, vip_table_id, order_type, status,
        quantity, unit_price_paise, total_paise, platform_fee_paise,
        gateway_fee_paise, organizer_net_paise, referral_code, expires_at, paid_at
      ) VALUES ($1,$2,$3,$4,$5,'vip_table',$6,1,$7,$8,$9,$10,$11,$12,$13,$14)`,
      [
        orderId,
        input.userId,
        table.event_id,
        table.club_id,
        table.id,
        status,
        chargeBase,
        amounts.totalPaise,
        amounts.platformFeePaise,
        amounts.gatewayFeePaise,
        amounts.organizerNetPaise,
        input.referralCode?.trim().toUpperCase() || null,
        expiresAt,
        paidAt,
      ]
    )

    const created = (await one<Order>(tx, 'SELECT * FROM orders WHERE id = $1', orderId))!
    if (status === 'confirmed') {
      await finalizeConfirmedOrderSideEffects(tx, created, {
        name: input.attendeeName,
        email: input.attendeeEmail,
        phone: input.attendeePhone,
      })
    }
    await audit(tx, input.userId, 'vip_table.ordered', created.id, 'order')
    return created
  })

  return { order, demoCheckout: order.status === 'pending', razorpay: null }
}

export interface CapturePaymentInput {
  orderId?: string
  gatewayOrderId?: string
  gatewayPaymentId: string
  amountPaise: number
  currency: string
  status: string
}

/**
 * Idempotently capture payment for an order, issue QR tickets, book VIP slot,
 * record promoter referral commission, and stage an on_hold payout ledger entry.
 */
export async function captureOrderPayment(
  db: DB,
  payment: CapturePaymentInput
): Promise<Order | undefined> {
  requireDemoPayments()
  if (payment.currency !== 'INR' || payment.status !== 'captured' ||
      !Number.isSafeInteger(payment.amountPaise) || payment.amountPaise <= 0 ||
      typeof payment.gatewayPaymentId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(payment.gatewayPaymentId) ||
      (!payment.orderId && !payment.gatewayOrderId)) {
    throw new AppError('Invalid payment evidence.', 400)
  }

  const confirmedOrder = await db.transaction(async (tx) => {
    const order = payment.orderId
      ? await one<Order>(tx, 'SELECT * FROM orders WHERE id = $1 FOR UPDATE', payment.orderId)
      : await one<Order>(
          tx,
          'SELECT * FROM orders WHERE gateway_order_id = $1 FOR UPDATE',
          payment.gatewayOrderId
        )

    if (!order) throw new AppError('Order not found for payment capture.', 404)

    if ((payment.gatewayOrderId ?? null) !== order.gateway_order_id ||
        order.total_paise !== payment.amountPaise) {
      throw new AppError('Captured amount or identifier does not match order.', 409)
    }
    if (order.status === 'confirmed') {
      if (order.gateway_payment_id !== payment.gatewayPaymentId) {
        throw new AppError('Payment does not match the captured order.', 409)
      }
      return order
    }
    if (order.status !== 'pending' || !order.expires_at || new Date(order.expires_at).getTime() <= Date.now()) {
      throw new AppError('This payment hold is unavailable or expired.', 409)
    }
    if (order.event_id) {
      const active = await one(tx, "SELECT id FROM events WHERE id=$1 AND status='published' AND starts_at>now() FOR UPDATE", order.event_id)
      if (!active) throw new AppError('This event is no longer available.', 409)
      await checkEventPayment(tx, order.user_id, order.event_id, order.total_paise)
    } else if (order.order_type !== 'subscription') {
      throw new AppError('Missing event for payment.', 409)
    }
    const receipt = await one(tx,
      "INSERT INTO payment_receipts(order_id,payment_id,gateway_order_id,amount_paise,currency) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING order_id",
      order.id, payment.gatewayPaymentId, payment.gatewayOrderId, payment.amountPaise, payment.currency)
    if (!receipt) throw new AppError('Payment reference already recorded.', 409)

    await tx.query(
      `UPDATE orders
       SET status = 'confirmed', gateway_payment_id = $1, paid_at = now()
       WHERE id = $2`,
      [payment.gatewayPaymentId, order.id]
    )

    const updated = (await one<Order>(tx, 'SELECT * FROM orders WHERE id = $1', order.id))!

    if (updated.order_type === 'subscription' && updated.club_id) {
      const subRow = await one<{ id: string; tier: ClubSubscriptionTier }>(
        tx,
        `SELECT id,
           CASE
             WHEN $2 >= (SELECT club_enterprise_fee_paise FROM platform_config WHERE id = 1) THEN 'enterprise'
             WHEN $2 >= (SELECT club_pro_fee_paise FROM platform_config WHERE id = 1) THEN 'pro'
             ELSE 'basic'
           END AS tier
         FROM clubs WHERE id = $1`,
        updated.club_id,
        updated.unit_price_paise
      )
      if (subRow) {
        await tx.query(
          `UPDATE clubs SET subscription_tier = $1, subscription_status = 'active', monthly_fee_paise = $2
           WHERE id = $3`,
          [subRow.tier, updated.unit_price_paise, updated.club_id]
        )
        await tx.query(
          `INSERT INTO subscriptions (id, club_id, tier, amount_paise, status, gateway_subscription_id, current_period_start, current_period_end)
           VALUES ($1, $2, $3, $4, 'active', $5, now(), now() + interval '30 days')`,
          [
            `sub-${randomUUID().slice(0, 12)}`,
            updated.club_id,
            subRow.tier,
            updated.unit_price_paise,
            payment.gatewayPaymentId,
          ]
        )
      }
    } else {
      const buyer = await one<{ display_name: string; phone: string | null }>(
        tx,
        'SELECT display_name, phone FROM profiles WHERE id = $1',
        updated.user_id
      )
      await finalizeConfirmedOrderSideEffects(tx, updated, {
        name: buyer?.display_name || 'Guest',
        phone: buyer?.phone ?? null,
      })
    }

    await audit(tx, updated.user_id, 'payment.captured', updated.id, 'order', {
      gateway_payment_id: payment.gatewayPaymentId,
      amount_paise: payment.amountPaise,
    })

    return updated
  })

  return confirmedOrder
}

/** Complete a pending order in Demo Mode without hitting Razorpay's external API. */
export async function demoCaptureOrder(
  db: DB,
  orderId: string,
  userId: string
): Promise<Order> {
  if (!demo) {
    throw new AppError('Demo payment capture is disabled outside Demo Mode.', 403)
  }
  const existing = await one<Order>(db, 'SELECT * FROM orders WHERE id = $1', orderId)
  if (!existing) throw new AppError('Order not found.', 404)
  if (existing.user_id !== userId) throw new AppError('You cannot capture another user’s order.', 403)

  const captured = await captureOrderPayment(db, {
    orderId: existing.id,
    gatewayPaymentId: 'pay_demo_' + existing.id,
    amountPaise: existing.total_paise,
    currency: 'INR',
    status: 'captured',
  })
  if (!captured) throw new AppError('Demo capture failed.', 500)
  return captured
}

/** Verify and process Razorpay webhooks (signature verified BEFORE DB access). */
export async function handleRazorpayWebhook(
  rawBody: string,
  signature: string
): Promise<{ status: number; body: Record<string, unknown> | string }> {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET
  if (!secret) return { status: 503, body: 'Webhook secret missing' }
  if (!validSignature(rawBody, signature, secret)) {
    return { status: 401, body: 'Invalid signature' }
  }

  let data: {
    event?: string
    payload?: {
      payment?: { entity?: { id: string; order_id: string; amount: number; currency: string; status: string } }
    }
  }
  try {
    data = JSON.parse(rawBody)
  } catch {
    return { status: 400, body: 'Invalid payload' }
  }

  requireDemoPayments()
  const p = data?.payload?.payment?.entity
  if (data?.event !== 'payment.captured' || !p || typeof p.order_id !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(p.order_id)) {
    return { status: 400, body: 'Unsupported or invalid payment event' }
  }
  await captureOrderPayment(await database(), {
    gatewayOrderId: p.order_id, gatewayPaymentId: p.id, amountPaise: p.amount,
    currency: p.currency, status: p.status,
  })

  return { status: 200, body: { ok: true } }
}

/** Only call inside the transaction marking an event cancelled. */
export async function refundCancelledEvent(tx: DB, eventId: string, actorId: string) {
  const cancelled = await one(tx, "SELECT id FROM events WHERE id=$1 AND status='cancelled' FOR UPDATE", eventId)
  if (!cancelled) throw new AppError('Event must be cancelled before reversal.', 409)
  const orders = await tx.query<Order>(
    "SELECT * FROM orders WHERE event_id=$1 AND status='confirmed' AND id NOT LIKE 'ord-trf-%' ORDER BY id FOR UPDATE",
    [eventId])
  for (const order of orders) {
    if (order.total_paise > 0) {
      requireDemoPayments()
      await reverseOrder(tx, order, actorId, order.total_paise)
    }
  }
  await tx.query("UPDATE orders SET status='cancelled' WHERE event_id=$1 AND status IN ('requested','approved','pending','creating','confirmed')", [eventId])
  await tx.query("UPDATE tickets SET status='voided', transfer_token=NULL WHERE event_id=$1 AND status <> 'refunded'", [eventId])
}

async function reverseOrder(tx: DB, order: Order, actorId: string, refundPaise: number) {
  const refundId = 'rf_demo_' + randomUUID()
  await tx.query('INSERT INTO payment_refunds (order_id,refund_id,amount_paise) VALUES ($1,$2,$3)', [order.id, refundId, refundPaise])
  // Transferred passes follow the original purchase. Never restore stock twice.
  await tx.query(
    `WITH RECURSIVE chain(id) AS (
       SELECT id FROM tickets WHERE order_id=$1
       UNION SELECT l.next_ticket_id FROM ticket_transfer_links l JOIN chain ON chain.id=l.previous_ticket_id
     ), invalidated AS (
       UPDATE tickets SET status='refunded',transfer_token=NULL WHERE id IN (SELECT id FROM chain) RETURNING order_id
     )
     UPDATE orders SET status='refunded' WHERE id=$1 OR id IN (SELECT order_id FROM invalidated)`,
    [order.id])
  if (order.order_type === 'ticket' && order.tier_id) {
    await tx.query('UPDATE ticket_tiers SET sold_count=GREATEST(0,sold_count-$1) WHERE id=$2', [order.quantity, order.tier_id])
  } else if (order.order_type === 'vip_table' && order.vip_table_id) {
    await tx.query('UPDATE vip_tables SET booked_slots=GREATEST(0,booked_slots-1) WHERE id=$1', [order.vip_table_id])
  }
  if (order.discount_code) {
    await tx.query('UPDATE discount_codes SET used_count=GREATEST(0,used_count-1) WHERE UPPER(code)=UPPER($1)', [order.discount_code])
  }
  await tx.query("UPDATE payouts SET status='reversed' WHERE order_id=$1", [order.id])
  await tx.query(
    `WITH reversed AS (
       UPDATE referrals SET status='voided' WHERE order_id=$1 AND status IN ('approved','paid')
       RETURNING promoter_id,commission_paise
     ) UPDATE promoters p SET total_earned_paise=GREATEST(0,p.total_earned_paise-r.commission_paise)
       FROM reversed r WHERE p.id=r.promoter_id`, [order.id])
  await tx.query("UPDATE referrals SET status='voided' WHERE order_id=$1 AND status='pending'", [order.id])
  await tx.query(
    `INSERT INTO notifications (id,user_id,title,body,kind,link)
     VALUES ($1,$2,'Demo refund recorded',$3,'payout','/account/bookings')`,
    ['notif-' + randomUUID(), order.user_id, 'INR ' + (refundPaise / 100).toFixed(2) + ' for ' + order.id + '. No money moved.'])
  await audit(tx, actorId, 'order.refunded', order.id, 'order', { refund_paise: refundPaise, refund_id: refundId, mode: 'demo' })
  return { orderId: order.id, refundId, refundPaise, status: 'refunded' }
}

/** Buyer refunds follow event policy. Admin remediation and cancellations are full reversals. */
export async function requestRefund(db: DB, orderId: string, actorId: string) {
  requireDemoPayments()
  return db.transaction(async tx => {
    const order = await one<Order>(tx, 'SELECT * FROM orders WHERE id=$1 FOR UPDATE', orderId)
    const actor = await one<{role:string}>(tx, 'SELECT role FROM profiles WHERE id=$1 AND NOT suspended', actorId)
    const admin = actor?.role === 'admin'
    if (!actor || !order || (!admin && order.user_id !== actorId)) throw new AppError('Order unavailable.', 403)
    if (order.status === 'refunded') {
      const receipt = await one<{refund_id:string; amount_paise:number}>(tx, 'SELECT refund_id,amount_paise FROM payment_refunds WHERE order_id=$1', order.id)
      if (receipt) return { orderId, refundId: receipt.refund_id, refundPaise: receipt.amount_paise, status: 'refunded' }
    }
    if (order.status !== 'confirmed' || order.id.startsWith('ord-trf-') || !order.event_id) {
      throw new AppError('Only original confirmed event orders can be refunded.', 409)
    }
    const event = await one<{starts_at:string; status:string; refund_policy_bps:number; refund_deadline_hours:number}>(tx,
      'SELECT starts_at,status,refund_policy_bps,refund_deadline_hours FROM events WHERE id=$1', order.event_id)
    if (!event) throw new AppError('Event unavailable.', 409)
    const tickets = await tx.query<{status:string}>('SELECT status FROM tickets WHERE order_id=$1 FOR UPDATE', [order.id])
    let amount = order.total_paise
    if (!admin && event.status !== 'cancelled') {
      if (tickets.some(t => t.status !== 'valid')) throw new AppError('Used or transferred passes cannot be refunded.', 409)
      if (Date.now() >= new Date(event.starts_at).getTime() - event.refund_deadline_hours * 3600000) {
        throw new AppError('The refund window has closed.', 409)
      }
      if (!event.refund_policy_bps) throw new AppError('This event is non-refundable.', 409)
      amount = Math.round(amount * event.refund_policy_bps / 10000)
    }
    return reverseOrder(tx, order, actorId, amount)
  })
}

/** Create a club SaaS subscription checkout order. */
export async function createSubscriptionCheckout(
  db: DB,
  clubId: string,
  ownerId: string,
  tier: ClubSubscriptionTier
): Promise<CheckoutResponse> {
  requireDemoPayments()
  const club = await one<{ id: string; owner_id: string; name: string }>(
    db,
    'SELECT id, owner_id, name FROM clubs WHERE id = $1',
    clubId
  )
  if (!club) throw new AppError('Club not found.', 404)
  if (club.owner_id !== ownerId) throw new AppError('Only the club owner can manage billing.', 403)

  const cfg = await getPlatformConfig(db)
  const monthlyPaise =
    tier === 'enterprise'
      ? cfg.club_enterprise_fee_paise
      : tier === 'pro'
        ? cfg.club_pro_fee_paise
        : cfg.club_basic_fee_paise

  const orderId = `ord-sub-${randomUUID().slice(0, 10)}`
  await db.query(
    `INSERT INTO orders (
      id, user_id, club_id, order_type, status, quantity,
      unit_price_paise, total_paise, platform_fee_paise, gateway_fee_paise, organizer_net_paise, expires_at
    ) VALUES ($1, $2, $3, 'subscription', 'pending', 1, $4, $4, $4, 0, 0, now()+interval '15 minutes')`,
    [orderId, ownerId, club.id, monthlyPaise]
  )

  const order = (await one<Order>(db, 'SELECT * FROM orders WHERE id = $1', orderId))!
  return { order, demoCheckout: true, razorpay: null }
}

/** Compatibility helper for legacy callers. */
export function ticketCode(ticketId: string, eventId = 'legacy'): string {
  return signTicketPayload(ticketId, eventId)
}
