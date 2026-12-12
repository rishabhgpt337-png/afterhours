import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { database, demo, one, type DB } from './db'
import { sendTicketEmail } from './email'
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

export async function razor<T>(endpoint: string, body: unknown): Promise<T> {
  const { RAZORPAY_KEY_ID: key, RAZORPAY_KEY_SECRET: secret } = process.env
  if (!key || !secret) {
    throw new AppError('Paid checkout requires Razorpay credentials.', 503)
  }
  const response = await fetch('https://api.razorpay.com/v1/' + endpoint, {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + Buffer.from(`${key}:${secret}`).toString('base64'),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) {
    throw new AppError(
      'Razorpay rejected the request. Check the provider dashboard.',
      502,
      response.status >= 400 && response.status < 500 && response.status !== 429
    )
  }
  return (await response.json()) as T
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
      `SELECT e.organizer_id, e.club_id, c.owner_id AS club_owner_id, e.starts_at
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
      const holdUntil = new Date(holdBase + cfg.payout_hold_hours * 3600 * 1000).toISOString()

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
      organizer_rzp_id: string | null
    }>(
      tx,
      `SELECT e.*, c.commission_bps AS club_commission_bps,
              COALESCE(co.razorpay_account_id, org.razorpay_account_id) AS organizer_rzp_id
       FROM events e
       LEFT JOIN clubs c ON c.id = e.club_id
       LEFT JOIN profiles co ON co.id = c.owner_id
       JOIN profiles org ON org.id = e.organizer_id
       WHERE e.id = $1
       FOR UPDATE OF e`,
      input.eventId
    )

    if (!evt || evt.status !== 'published') {
      throw new AppError('This event is not open for booking.', 409)
    }
    const cutoff = evt.ends_at
      ? new Date(evt.ends_at)
      : new Date(new Date(evt.starts_at).getTime() + 4 * 3600 * 1000)
    if (cutoff <= new Date()) {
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

    return {
      order,
      organizerRzpId: evt.organizer_rzp_id,
      startsAt: evt.starts_at,
    }
  })

  if (result.order.status === 'confirmed') {
    await sendTicketEmail(db, result.order.id).catch(() => {})
    return { order: result.order, demoCheckout: false, razorpay: null }
  }

  if (result.order.status === 'requested') {
    return { order: result.order, demoCheckout: false, razorpay: null }
  }

  // Pending paid order
  const hasRazorpay = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET)
  if (demo || !hasRazorpay) {
    if (!demo && !hasRazorpay) {
      throw new AppError('Paid checkout requires Razorpay credentials.', 503)
    }
    return { order: result.order, demoCheckout: true, razorpay: null }
  }

  const holdUntil = Math.max(
    Math.floor(Date.now() / 1000) + 86400,
    Math.floor(new Date(result.startsAt).getTime() / 1000) + 86400
  )
  const provider = await razor<{ id: string }>('orders', {
    amount: result.order.total_paise,
    currency: 'INR',
    receipt: result.order.id,
    notes: { local_order_id: result.order.id },
    ...(result.organizerRzpId && result.order.organizer_net_paise > 0
      ? {
          transfers: [
            {
              account: result.organizerRzpId,
              amount: result.order.organizer_net_paise,
              currency: 'INR',
              on_hold: true,
              on_hold_until: holdUntil,
            },
          ],
        }
      : {}),
  })

  await db.query('UPDATE orders SET gateway_order_id = $1 WHERE id = $2', [
    provider.id,
    result.order.id,
  ])
  const updatedOrder = (await one<Order>(db, 'SELECT * FROM orders WHERE id = $1', result.order.id))!

  return {
    order: updatedOrder,
    demoCheckout: false,
    razorpay: {
      key: process.env.RAZORPAY_KEY_ID!,
      orderId: provider.id,
      amount: updatedOrder.total_paise,
    },
  }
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

    const orderId = `ord-${randomUUID().slice(0, 12)}`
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

  if (order.status === 'confirmed') {
    return { order, demoCheckout: false, razorpay: null }
  }

  const hasRazorpay = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET)
  if (demo || !hasRazorpay) {
    if (!demo && !hasRazorpay) {
      throw new AppError('Paid VIP reservation requires Razorpay credentials.', 503)
    }
    return { order, demoCheckout: true, razorpay: null }
  }

  const provider = await razor<{ id: string }>('orders', {
    amount: order.total_paise,
    currency: 'INR',
    receipt: order.id,
    notes: { local_order_id: order.id, type: 'vip_table' },
  })
  await db.query('UPDATE orders SET gateway_order_id = $1 WHERE id = $2', [provider.id, order.id])
  const updated = (await one<Order>(db, 'SELECT * FROM orders WHERE id = $1', order.id))!

  return {
    order: updated,
    demoCheckout: false,
    razorpay: {
      key: process.env.RAZORPAY_KEY_ID!,
      orderId: provider.id,
      amount: updated.total_paise,
    },
  }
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
  if (payment.currency !== 'INR' || payment.status !== 'captured') return undefined

  const confirmedOrder = await db.transaction(async (tx) => {
    const order = payment.orderId
      ? await one<Order>(tx, 'SELECT * FROM orders WHERE id = $1 FOR UPDATE', payment.orderId)
      : await one<Order>(
          tx,
          'SELECT * FROM orders WHERE gateway_order_id = $1 FOR UPDATE',
          payment.gatewayOrderId
        )

    if (!order) throw new AppError('Order not found for payment capture.', 404)

    if (order.status === 'confirmed') {
      if (order.gateway_payment_id && order.gateway_payment_id !== payment.gatewayPaymentId) {
        throw new AppError('Payment does not match the captured order.', 409)
      }
      return order
    }

    if (!['pending', 'creating', 'approved'].includes(order.status)) {
      throw new AppError(`Cannot capture payment for order in status "${order.status}".`, 409)
    }
    if (order.total_paise !== payment.amountPaise) {
      throw new AppError('Captured amount does not match order total.', 409)
    }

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

  if (confirmedOrder.order_type === 'ticket') {
    await sendTicketEmail(db, confirmedOrder.id).catch(() => {})
  }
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
    gatewayPaymentId: `pay_demo_${randomUUID().slice(0, 10)}`,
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
      transfer?: { entity?: { id: string; source: string; amount: number } }
      refund?: { entity?: { id: string; payment_id: string; amount: number } }
    }
  }
  try {
    data = JSON.parse(rawBody)
  } catch {
    return { status: 400, body: 'Invalid payload' }
  }

  const db = await database()
  if (data.event === 'payment.captured' && data.payload?.payment?.entity) {
    const p = data.payload.payment.entity
    await captureOrderPayment(db, {
      gatewayOrderId: p.order_id,
      gatewayPaymentId: p.id,
      amountPaise: p.amount,
      currency: p.currency,
      status: p.status,
    })
  } else if (
    (data.event === 'transfer.processed' || data.event === 'transfer.failed') &&
    data.payload?.transfer?.entity
  ) {
    const t = data.payload.transfer.entity
    const nextStatus = data.event === 'transfer.processed' ? 'processed' : 'failed'
    await db.query(
      `UPDATE payouts p SET transfer_id = $1, status = $2
       FROM orders o
       WHERE p.order_id = o.id
         AND (o.gateway_order_id = $3 OR o.gateway_payment_id = $3)
         AND p.amount_paise = $4`,
      [t.id, nextStatus, t.source, t.amount]
    )
    await audit(db, null, data.event, t.id, 'payout')
  } else if (
    (data.event === 'refund.processed' || data.event === 'refund.failed') &&
    data.payload?.refund?.entity
  ) {
    const r = data.payload.refund.entity
    if (data.event === 'refund.processed') {
      await db.query(
        `UPDATE orders SET status = 'refunded' WHERE gateway_payment_id = $1`,
        [r.payment_id]
      )
    }
    await audit(db, null, data.event, r.id, 'refund')
  }

  return { status: 200, body: { ok: true } }
}

/** Process a user or organizer refund request obeying event refund_policy_bps & deadline. */
export async function requestRefund(
  db: DB,
  orderId: string,
  actorId: string
): Promise<{ orderId: string; refundPaise: number; status: string }> {
  const result = await db.transaction(async (tx) => {
    const order = await one<Order>(tx, 'SELECT * FROM orders WHERE id = $1 FOR UPDATE', orderId)
    if (!order) throw new AppError('Order not found.', 404)

    const actor = await one<{ role: string }>(tx, 'SELECT role FROM profiles WHERE id = $1', actorId)
    const isAdmin = actor?.role === 'admin'
    if (order.user_id !== actorId && !isAdmin) {
      throw new AppError('You are not authorized to refund this order.', 403)
    }
    if (order.status !== 'confirmed') {
      throw new AppError(`Cannot refund an order in "${order.status}" state.`, 409)
    }

    let refundBps = 10000
    if (order.event_id) {
      const evt = await one<{
        starts_at: string
        status: string
        refund_policy_bps: number
        refund_deadline_hours: number
      }>(tx, 'SELECT starts_at, status, refund_policy_bps, refund_deadline_hours FROM events WHERE id = $1', order.event_id)
      if (evt) {
        refundBps = evt.status === 'cancelled' ? 10000 : evt.refund_policy_bps
        if (evt.status !== 'cancelled' && !isAdmin) {
          const deadlineMs =
            new Date(evt.starts_at).getTime() - evt.refund_deadline_hours * 3600 * 1000
          if (Date.now() > deadlineMs) {
            throw new AppError(
              `Refund window closed (${evt.refund_deadline_hours}h before event start).`,
              409
            )
          }
          if (refundBps === 0) {
            throw new AppError('Tickets for this event are non-refundable.', 409)
          }
        }
      }
    }

    const checkedIn = await one<{ count: number }>(
      tx,
      `SELECT count(*)::int AS count FROM tickets WHERE order_id = $1 AND status = 'checked_in'`,
      order.id
    )
    if ((checkedIn?.count ?? 0) > 0 && !isAdmin) {
      throw new AppError('Checked-in tickets cannot be refunded.', 409)
    }

    const refundPaise = Math.round((order.total_paise * refundBps) / 10000)

    await tx.query(`UPDATE orders SET status = 'refunded' WHERE id = $1`, [order.id])
    await tx.query(
      `UPDATE tickets SET status = 'refunded' WHERE order_id = $1 AND status IN ('valid', 'transferred')`,
      [order.id]
    )

    if (order.order_type === 'ticket' && order.tier_id) {
      await tx.query(
        'UPDATE ticket_tiers SET sold_count = GREATEST(0, sold_count - $1) WHERE id = $2',
        [order.quantity, order.tier_id]
      )
    } else if (order.order_type === 'vip_table' && order.vip_table_id) {
      await tx.query(
        'UPDATE vip_tables SET booked_slots = GREATEST(0, booked_slots - 1) WHERE id = $1',
        [order.vip_table_id]
      )
    }

    await tx.query(
      `UPDATE payouts SET status = 'reversed' WHERE order_id = $1 AND status IN ('on_hold', 'pending')`,
      [order.id]
    )
    await tx.query(
      `UPDATE referrals SET status = 'voided' WHERE order_id = $1 AND status IN ('pending', 'approved')`,
      [order.id]
    )

    await tx.query(
      `INSERT INTO notifications (id, user_id, title, body, kind, link)
       VALUES ($1, $2, 'Refund processed', $3, 'payout', '/account/bookings')`,
      [
        `notif-${randomUUID().slice(0, 12)}`,
        order.user_id,
        `Refund of ₹${(refundPaise / 100).toFixed(0)} initiated for order ${order.id}.`,
      ]
    )
    await audit(tx, actorId, 'order.refunded', order.id, 'order', { refund_paise: refundPaise })

    return { orderId: order.id, refundPaise, gatewayPaymentId: order.gateway_payment_id }
  })

  if (
    !demo &&
    result.gatewayPaymentId &&
    result.refundPaise > 0 &&
    process.env.RAZORPAY_KEY_ID &&
    process.env.RAZORPAY_KEY_SECRET
  ) {
    await razor(`payments/${result.gatewayPaymentId}/refund`, {
      amount: result.refundPaise,
      reverse_all: true,
      receipt: result.orderId,
    })
  }

  return { orderId: result.orderId, refundPaise: result.refundPaise, status: 'refunded' }
}

/** Create a club SaaS subscription checkout order. */
export async function createSubscriptionCheckout(
  db: DB,
  clubId: string,
  ownerId: string,
  tier: ClubSubscriptionTier
): Promise<CheckoutResponse> {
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
      unit_price_paise, total_paise, platform_fee_paise, gateway_fee_paise, organizer_net_paise
    ) VALUES ($1, $2, $3, 'subscription', 'pending', 1, $4, $4, $4, 0, 0)`,
    [orderId, ownerId, club.id, monthlyPaise]
  )

  const order = (await one<Order>(db, 'SELECT * FROM orders WHERE id = $1', orderId))!
  const hasRazorpay = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET)

  if (demo || !hasRazorpay) {
    if (!demo && !hasRazorpay) {
      throw new AppError('Subscription checkout requires Razorpay credentials.', 503)
    }
    return { order, demoCheckout: true, razorpay: null }
  }

  const provider = await razor<{ id: string }>('orders', {
    amount: order.total_paise,
    currency: 'INR',
    receipt: order.id,
    notes: { club_id: club.id, tier },
  })
  await db.query('UPDATE orders SET gateway_order_id = $1 WHERE id = $2', [provider.id, order.id])
  const updated = (await one<Order>(db, 'SELECT * FROM orders WHERE id = $1', order.id))!

  return {
    order: updated,
    demoCheckout: false,
    razorpay: {
      key: process.env.RAZORPAY_KEY_ID!,
      orderId: provider.id,
      amount: updated.total_paise,
    },
  }
}

/** Compatibility helper for legacy callers. */
export function ticketCode(ticketId: string, eventId = 'legacy'): string {
  return signTicketPayload(ticketId, eventId)
}
