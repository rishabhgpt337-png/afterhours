import { NextResponse } from 'next/server'
import { z } from 'zod'
import { AuthError, requireUser } from '@/lib/auth'
import { database, one } from '@/lib/db'
import { checkoutSourceFromReferer, normalizeSource, getResumableOrder, recordCheckoutSource } from '@/lib/host-analytics'
import {
  AppError,
  calculateOrderAmounts,
  createTicketOrder,
  createVipTableOrder,
  demoCaptureOrder,
  requireDemoPayments,
  getPlatformConfig,
  validateDiscountCode,
} from '@/lib/payments'
import type { Order } from '@/lib/types'
import { originCheck } from '@/lib/utils'

export const dynamic = 'force-dynamic'

const validateDiscountSchema = z.object({
  action: z.literal('validate-discount'),
  code: z.string().trim().min(1).max(40),
  eventId: z.string().min(1).optional().nullable(),
  clubId: z.string().min(1).optional().nullable(),
  tierId: z.string().min(1).optional().nullable(),
  vipTableId: z.string().min(1).optional().nullable(),
  quantity: z.number().int().min(1).max(20).optional().default(1),
})

const validateReferralSchema = z.object({
  action: z.literal('validate-referral'),
  code: z.string().trim().min(1).max(40),
})

const createTicketOrderSchema = z.object({
  action: z.literal('create-ticket-order'),
  eventId: z.string().min(1),
  tierId: z.string().min(1),
  quantity: z.number().int().min(1).max(20),
  attendeeName: z.string().trim().min(2, 'Enter attendee full name.').max(100),
  attendeeEmail: z.string().trim().email('Enter a valid email address.').optional().or(z.literal('')),
  attendeePhone: z
    .string()
    .trim()
    .min(8, 'Enter a valid mobile number.')
    .max(20)
    .optional()
    .or(z.literal('')),
  discountCode: z.string().trim().max(40).optional().nullable(),
  referralCode: z.string().trim().max(40).optional().nullable(),
  inviteCode: z.string().trim().max(40).optional().nullable(),
  ageAccepted: z.boolean(),
})

const createVipOrderSchema = z.object({
  action: z.literal('create-vip-order'),
  vipTableId: z.string().min(1),
  attendeeName: z.string().trim().min(2, 'Enter guest name.').max(100),
  attendeeEmail: z.string().trim().email('Enter a valid email address.').optional().or(z.literal('')),
  attendeePhone: z
    .string()
    .trim()
    .min(8, 'Enter a valid mobile number.')
    .max(20)
    .optional()
    .or(z.literal('')),
  referralCode: z.string().trim().max(40).optional().nullable(),
  ageAccepted: z.boolean(),
})

const resumeSchema = z.object({
  action: z.literal('resume-order'),
  orderId: z.string().min(1),
  eventId: z.string().min(1),
})

const demoCaptureSchema = z.object({
  action: z.literal('demo-capture'),
  orderId: z.string().min(1),
})

export async function GET(req: Request) {
  try {
    const user = await requireUser()
    const { searchParams } = new URL(req.url)
    const orderId = searchParams.get('orderId')
    if (!orderId) {
      return NextResponse.json({ error: 'orderId is required.' }, { status: 400 })
    }
    const db = await database()
    const order = await one<Order>(
      db,
      'SELECT * FROM orders WHERE id = $1 AND user_id = $2',
      orderId,
      user.id
    )
    if (!order) {
      return NextResponse.json({ error: 'Order not found.' }, { status: 404 })
    }
    return NextResponse.json({ order }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    console.error('GET /api/checkout error:', error)
    return NextResponse.json({ error: 'Could not load order.' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    if (!originCheck(req)) {
      return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
    }

    const user = await requireUser()
    const db = await database()

    const limit = await one<{ hits: number }>(
      db,
      `INSERT INTO rate_limits (bucket, window_id) VALUES ($1, $2)
       ON CONFLICT (bucket, window_id) DO UPDATE SET hits = rate_limits.hits + 1
       RETURNING hits`,
      `checkout:${user.id}`,
      Math.floor(Date.now() / 60000)
    )
    if ((limit?.hits ?? 0) > 40) {
      return NextResponse.json(
        { error: 'Too many checkout requests. Try again in a minute.' },
        { status: 429 }
      )
    }

    const raw = await req.json()
    const action = typeof raw?.action === 'string' ? raw.action : ''

    if (action === 'validate-discount') {
      const parsed = validateDiscountSchema.parse(raw)
      let unitPricePaise = 0
      let eventId = parsed.eventId ?? null
      let clubId = parsed.clubId ?? null

      if (parsed.tierId) {
        const tier = await one<{
          price_paise: number
          event_id: string
          club_id: string | null
          commission_override_bps: number | null
          club_commission_bps: number | null
        }>(
          db,
          `SELECT tt.price_paise, tt.event_id, e.club_id, e.commission_override_bps, c.commission_bps AS club_commission_bps
           FROM ticket_tiers tt
           JOIN events e ON e.id = tt.event_id
           LEFT JOIN clubs c ON c.id = e.club_id
           WHERE tt.id = $1`,
          parsed.tierId
        )
        if (!tier) throw new AppError('Ticket tier not found.', 404)
        unitPricePaise = tier.price_paise
        eventId = tier.event_id
        clubId = tier.club_id

        const subtotalPaise = unitPricePaise * parsed.quantity
        const { discount, discountPaise } = await validateDiscountCode(db, {
          code: parsed.code,
          eventId,
          clubId,
          subtotalPaise,
        })
        const cfg = await getPlatformConfig(db)
        const commissionBps =
          tier.commission_override_bps ??
          (clubId ? tier.club_commission_bps ?? cfg.club_commission_bps : cfg.default_commission_bps)

        const breakdown = calculateOrderAmounts({
          unitPricePaise,
          quantity: parsed.quantity,
          discountPaise,
          commissionBps,
          gatewayFeeBps: cfg.gateway_fee_bps,
        })
        return NextResponse.json({ discount, discountPaise, breakdown })
      }

      if (parsed.vipTableId) {
        const table = await one<{
          deposit_paise: number
          min_spend_paise: number
          event_id: string | null
          club_id: string | null
          commission_bps: number | null
        }>(
          db,
          `SELECT vt.deposit_paise, vt.min_spend_paise, vt.event_id, vt.club_id, c.commission_bps
           FROM vip_tables vt
           LEFT JOIN clubs c ON c.id = vt.club_id
           WHERE vt.id = $1`,
          parsed.vipTableId
        )
        if (!table) throw new AppError('VIP table not found.', 404)
        const chargeBase = table.deposit_paise > 0 ? table.deposit_paise : table.min_spend_paise
        const { discount, discountPaise } = await validateDiscountCode(db, {
          code: parsed.code,
          eventId: table.event_id,
          clubId: table.club_id,
          subtotalPaise: chargeBase,
        })
        const cfg = await getPlatformConfig(db)
        const breakdown = calculateOrderAmounts({
          unitPricePaise: chargeBase,
          quantity: 1,
          discountPaise,
          commissionBps: table.commission_bps ?? cfg.club_commission_bps,
          gatewayFeeBps: cfg.gateway_fee_bps,
        })
        return NextResponse.json({ discount, discountPaise, breakdown })
      }

      throw new AppError('Select a ticket tier or VIP table before applying a discount.', 400)
    }

    if (action === 'validate-referral') {
      const parsed = validateReferralSchema.parse(raw)
      const normalized = parsed.code.toUpperCase()
      const promoter = await one<{
        id: string
        user_id: string
        referral_code: string
        display_name: string
      }>(
        db,
        `SELECT pr.id, pr.user_id, pr.referral_code, p.display_name
         FROM promoters pr
         JOIN profiles p ON p.id = pr.user_id
         WHERE UPPER(pr.referral_code) = $1 AND pr.status = 'active'`,
        normalized
      )
      if (!promoter) {
        return NextResponse.json({ error: 'Promoter referral code not found.' }, { status: 404 })
      }
      if (promoter.user_id === user.id) {
        return NextResponse.json(
          { error: 'You cannot apply your own promoter referral code.' },
          { status: 400 }
        )
      }
      return NextResponse.json({
        valid: true,
        referralCode: promoter.referral_code,
        promoterName: promoter.display_name,
      })
    }

    // Never fail an already-created reservation because analytics is unavailable.
    async function attribute(order: Order) {
      const source = raw.source == null
        ? checkoutSourceFromReferer(req.headers.get('referer'), req.url)
        : normalizeSource(raw.source)
      try {
        await recordCheckoutSource(db, order, user.id, source)
      } catch {
        console.warn('Checkout attribution unavailable')
      }
    }

    if (action === 'create-ticket-order') {
      const parsed = createTicketOrderSchema.parse(raw)
      const result = await createTicketOrder(db, {
        userId: user.id,
        eventId: parsed.eventId,
        tierId: parsed.tierId,
        quantity: parsed.quantity,
        attendeeName: parsed.attendeeName,
        attendeeEmail: parsed.attendeeEmail || null,
        attendeePhone: parsed.attendeePhone || null,
        discountCode: parsed.discountCode || null,
        referralCode: parsed.referralCode || null,
        inviteCode: parsed.inviteCode || null,
        ageAccepted: parsed.ageAccepted,
      })
      await attribute(result.order)
      return NextResponse.json(result)
    }

    if (action === 'create-vip-order') {
      const parsed = createVipOrderSchema.parse(raw)
      const result = await createVipTableOrder(db, {
        userId: user.id,
        vipTableId: parsed.vipTableId,
        attendeeName: parsed.attendeeName,
        attendeeEmail: parsed.attendeeEmail || null,
        attendeePhone: parsed.attendeePhone || null,
        referralCode: parsed.referralCode || null,
        ageAccepted: parsed.ageAccepted,
      })
      await attribute(result.order)
      return NextResponse.json(result)
    }

    if (action === 'resume-order') {
      requireDemoPayments()
      const parsed = resumeSchema.parse(raw)
      const order = await getResumableOrder(db, user.id, parsed.orderId, parsed.eventId)
      if (!order) throw new AppError('This reservation is no longer available to resume.', 409)
      return NextResponse.json({ order, demoCheckout: true, razorpay: null }, { headers: { 'Cache-Control': 'no-store' } })
    }

    if (action === 'demo-capture') {
      requireDemoPayments()
      const parsed = demoCaptureSchema.parse(raw)
      const order = await demoCaptureOrder(db, parsed.orderId, user.id)
      return NextResponse.json({ order })
    }

    return NextResponse.json({ error: 'Unknown checkout action.' }, { status: 400 })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0]?.message || 'Invalid checkout input.' },
        { status: 400 }
      )
    }
    if (error instanceof AppError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    console.error('POST /api/checkout error:', error)
    return NextResponse.json({ error: 'Checkout failed. Please try again.' }, { status: 500 })
  }
}
