import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { AuthError, isClubManagerOrOwner, requireUser } from '@/lib/auth'
import { getClubWorkspaceData } from '@/lib/dashboard-data'
import { database, demo, one } from '@/lib/db'
import { AppError, audit, checkBuyerAge, getPlatformConfig } from '@/lib/payments'
import { signTicketPayload } from '@/lib/qr'
import { MUMBAI_AREAS } from '@/lib/types'
import { originCheck, safeImageUrl, slugify } from '@/lib/utils'

const CLUB_TIER_FEES = {
  basic: 200000,
  pro: 500000,
  enterprise: 999900,
} as const

export async function GET() {
  try {
    const user = await requireUser()
    const data = await getClubWorkspaceData(user.id, user.role === 'admin')
    return Response.json(data)
  } catch (err) {
    if (err instanceof AuthError || err instanceof AppError) {
      return Response.json({ error: err.message }, { status: err.status })
    }
    console.error('GET /api/club failed:', err)
    return Response.json({ error: 'Failed to load club workspace.' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    if (!originCheck(req)) {
      throw new AppError('Invalid request origin.', 403)
    }

    const user = await requireUser()
    const db = await database()
    const body = (await req.json()) as Record<string, unknown>
    const actionName = String(body.action || '')

    if (actionName === 'onboarding-submit') {
      const parsed = z
        .object({
          clubId: z.string().optional(),
          name: z.string().trim().min(2).max(120),
          area: z.enum(MUMBAI_AREAS),
          address: z.string().trim().min(5).max(300),
          description: z.string().trim().min(10).max(2000),
          instagram: z.string().trim().max(80).optional(),
          cover: z
            .string()
            .trim()
            .min(5)
            .max(1000)
            .refine(
              (v) => safeImageUrl(v, demo),
              'Invalid cover image URL.'
            ),
          razorpayAccountId: z
            .string()
            .trim()
            .regex(/^acc_[a-zA-Z0-9]+$/, 'Razorpay Route ID must start with acc_')
            .optional()
            .or(z.literal('')),
          subscriptionTier: z.enum(['basic', 'pro', 'enterprise']),
        })
        .parse(body)

      const cfg = await getPlatformConfig(db)
      const feePaise =
        parsed.subscriptionTier === 'enterprise'
          ? cfg.club_enterprise_fee_paise
          : parsed.subscriptionTier === 'pro'
            ? 500000
            : cfg.club_basic_fee_paise

      const clubResult = await db.transaction(async (tx) => {
        if (parsed.razorpayAccountId) {
          await tx.query('UPDATE profiles SET razorpay_account_id = $1 WHERE id = $2', [
            parsed.razorpayAccountId,
            user.id,
          ])
        }
        if (demo && user.role === 'attendee') {
          await tx.query(`UPDATE profiles SET role = 'club_owner' WHERE id = $1`, [user.id])
        }

        const socials = JSON.stringify({
          instagram: parsed.instagram?.trim() || '',
        })

        if (parsed.clubId) {
          const ok = await isClubManagerOrOwner(tx, parsed.clubId, user.id)
          if (!ok) throw new AppError('You cannot edit this club.', 403)

          await tx.query(
            `UPDATE clubs SET
              name = $1, area = $2, address = $3, description = $4,
              cover = $5, socials = $6::jsonb,
              subscription_tier = $7,
              subscription_status = CASE WHEN $8 THEN 'active' ELSE subscription_status END,
              monthly_fee_paise = $9
             WHERE id = $10`,
            [
              parsed.name,
              parsed.area,
              parsed.address,
              parsed.description,
              parsed.cover,
              socials,
              parsed.subscriptionTier,
              demo,
              feePaise,
              parsed.clubId,
            ]
          )
          await audit(tx, user.id, 'club.updated', parsed.clubId, 'club')
          return { clubId: parsed.clubId, created: false }
        }

        const clubId = `club-${randomUUID().slice(0, 10)}`
        const slug = `${slugify(parsed.name) || 'mumbai-club'}-${randomUUID().slice(0, 4)}`
        await tx.query(
          `INSERT INTO clubs (
            id, owner_id, name, slug, description, address, area, city,
            cover, socials, verification_status, subscription_tier,
            subscription_status, commission_bps, monthly_fee_paise
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, 'Mumbai',
            $8, $9::jsonb, $10, $11,
            $12, $13, $14
          )`,
          [
            clubId,
            user.id,
            parsed.name,
            slug,
            parsed.description,
            parsed.address,
            parsed.area,
            parsed.cover,
            socials,
            demo ? 'verified' : 'pending',
            parsed.subscriptionTier,
            demo ? 'active' : 'inactive',
            cfg.club_commission_bps,
            feePaise,
          ]
        )

        if (demo) {
          await tx.query(
            `INSERT INTO subscriptions (id, club_id, tier, amount_paise, status, current_period_start, current_period_end)
             VALUES ($1, $2, $3, $4, 'active', now(), now() + interval '30 days')`,
            [`sub-${randomUUID().slice(0, 10)}`, clubId, parsed.subscriptionTier, feePaise]
          )
        }

        await audit(tx, user.id, 'club.onboarded', clubId, 'club', {
          tier: parsed.subscriptionTier,
          area: parsed.area,
        })
        return { clubId, created: true }
      })

      return Response.json({
        ok: true,
        ...clubResult,
        monthly_fee_paise: feePaise ?? CLUB_TIER_FEES[parsed.subscriptionTier],
      })
    }

    if (actionName === 'save-vip-table') {
      const parsed = z
        .object({
          id: z.string().optional(),
          clubId: z.string().min(1),
          eventId: z.string().nullable().optional(),
          name: z.string().trim().min(2).max(100),
          min_spend_paise: z.number().int().min(0).max(100_000_000),
          max_guests: z.number().int().min(1).max(40),
          slots: z.number().int().min(1).max(50),
          deposit_paise: z.number().int().min(0).max(50_000_000),
          perks: z.array(z.string().trim().min(1).max(120)).max(10),
          image: z
            .string()
            .trim()
            .max(1000)
            .refine((v) => safeImageUrl(v, demo), 'Invalid VIP table image URL.')
            .nullable()
            .optional(),
        })
        .parse(body)

      const allowed = await isClubManagerOrOwner(db, parsed.clubId, user.id)
      if (!allowed) throw new AppError('Unauthorized to manage VIP tables for this club.', 403)

      if (parsed.eventId && !(await one(db, 'SELECT id FROM events WHERE id=$1 AND club_id=$2', parsed.eventId, parsed.clubId))) {
        throw new AppError('Choose an event belonging to this club.', 403)
      }
      const defaultImg =
        'https://images.unsplash.com/photo-1566737236500-c8ac43014a67?auto=format&fit=crop&w=1400&q=80'

      if (parsed.id) {
        const existing = await one<{ booked_slots: number }>(
          db,
          'SELECT booked_slots FROM vip_tables WHERE id = $1 AND club_id = $2',
          parsed.id,
          parsed.clubId
        )
        if (!existing) throw new AppError('VIP table not found.', 404)
        if (parsed.slots < existing.booked_slots) {
          throw new AppError(`Slots cannot be below ${existing.booked_slots} already booked.`, 400)
        }
        await db.query(
          `UPDATE vip_tables SET
            name = $1, min_spend_paise = $2, max_guests = $3, slots = $4,
            deposit_paise = $5, perks = ARRAY(SELECT jsonb_array_elements_text($6::jsonb)),
            image = COALESCE($7, image), event_id = $8
           WHERE id = $9 AND club_id = $10`,
          [
            parsed.name,
            parsed.min_spend_paise,
            parsed.max_guests,
            parsed.slots,
            parsed.deposit_paise,
            JSON.stringify(parsed.perks),
            parsed.image ?? null,
            parsed.eventId ?? null,
            parsed.id,
            parsed.clubId,
          ]
        )
        await audit(db, user.id, 'vip_table.updated', parsed.id, 'vip_table')
        return Response.json({ ok: true, id: parsed.id })
      }

      const tableId = `vip-${randomUUID().slice(0, 10)}`
      await db.query(
        `INSERT INTO vip_tables (id, club_id, event_id, name, image, min_spend_paise, max_guests, slots, booked_slots, deposit_paise, perks)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 0, $9, ARRAY(SELECT jsonb_array_elements_text($10::jsonb)))`,
        [
          tableId,
          parsed.clubId,
          parsed.eventId ?? null,
          parsed.name,
          parsed.image || defaultImg,
          parsed.min_spend_paise,
          parsed.max_guests,
          parsed.slots,
          parsed.deposit_paise,
          JSON.stringify(parsed.perks),
        ]
      )
      await audit(db, user.id, 'vip_table.created', tableId, 'vip_table')
      return Response.json({ ok: true, id: tableId })
    }

    if (actionName === 'delete-vip-table') {
      const parsed = z.object({ id: z.string().min(1), clubId: z.string().min(1) }).parse(body)
      const allowed = await isClubManagerOrOwner(db, parsed.clubId, user.id)
      if (!allowed) throw new AppError('Unauthorized.', 403)

      const tbl = await one<{ booked_slots: number }>(
        db,
        'SELECT booked_slots FROM vip_tables WHERE id = $1 AND club_id = $2',
        parsed.id,
        parsed.clubId
      )
      if (!tbl) throw new AppError('VIP table not found.', 404)
      if (tbl.booked_slots > 0) {
        throw new AppError('Cannot delete a VIP table with active bookings.', 409)
      }
      const hasOrders = await one<{ id: string }>(
        db,
        'SELECT id FROM orders WHERE vip_table_id = $1 LIMIT 1',
        parsed.id
      )
      if (hasOrders) {
        throw new AppError('Cannot delete a VIP table with order history. Reduce slots instead.', 409)
      }
      await db.query('DELETE FROM vip_tables WHERE id = $1 AND club_id = $2', [
        parsed.id,
        parsed.clubId,
      ])
      await audit(db, user.id, 'vip_table.deleted', parsed.id, 'vip_table')
      return Response.json({ ok: true })
    }

    if (actionName === 'vip-request-action') {
      const parsed = z
        .object({
          orderId: z.string().min(1),
          decision: z.enum(['approve', 'confirm', 'decline']),
        })
        .parse(body)

      const order = await one<{
        id: string
        user_id: string
        club_id: string | null
        event_id: string | null
        vip_table_id: string | null
        status: string
        total_paise: number
      }>(db, `SELECT * FROM orders WHERE id = $1 AND order_type = 'vip_table'`, parsed.orderId)

      if (!order || !order.club_id) throw new AppError('VIP reservation not found.', 404)
      const allowed = await isClubManagerOrOwner(db, order.club_id, user.id)
      if (!allowed) throw new AppError('Unauthorized to manage this VIP reservation.', 403)

      if (parsed.decision === 'approve') {
        if (order.status === 'confirmed') return Response.json({ ok: true, status: 'confirmed' })
        const approved = await one(db, "UPDATE orders SET status='approved' WHERE id=$1 AND status='requested' AND total_paise=0 RETURNING id", order.id)
        if (!approved) throw new AppError('Only unpaid free requests can be approved here.', 409)
        await audit(db, user.id, 'vip_reservation.approved', order.id, 'order')
        return Response.json({ ok: true, status: 'approved' })
      }

      if (parsed.decision === 'confirm') {
        if (order.status === 'confirmed') return Response.json({ ok: true, status: 'confirmed' })
        if (order.total_paise || !order.event_id || !['requested','approved'].includes(order.status)) {
          throw new AppError('Paid reservations require verified checkout.', 409)
        }
        {
          await db.transaction(async (tx) => {
            await checkBuyerAge(tx, order.user_id, order.event_id!)
            const confirmed = await one(tx,
              "UPDATE orders SET status='confirmed', paid_at=now() WHERE id=$1 AND total_paise=0 AND status IN ('requested','approved') AND event_id IN (SELECT id FROM events WHERE status='published' AND starts_at>now()) RETURNING id", order.id)
            if (!confirmed) throw new AppError('Reservation unavailable.', 409)
            if (order.vip_table_id) {
              await tx.query(
                'UPDATE vip_tables SET booked_slots = booked_slots + 1 WHERE id = $1',
                [order.vip_table_id]
              )
            }
            if (order.event_id) {
              const guest = await one<{ display_name: string; phone: string | null }>(
                tx,
                'SELECT display_name, phone FROM profiles WHERE id = $1',
                order.user_id
              )
              const ticketId = `tkt-${randomUUID().slice(0, 12)}`
              const qrCode = signTicketPayload(ticketId, order.event_id)
              await tx.query(
                `INSERT INTO tickets (id, order_id, event_id, attendee_name, attendee_phone, qr_code, status)
                 VALUES ($1, $2, $3, $4, $5, $6, 'valid')`,
                [
                  ticketId,
                  order.id,
                  order.event_id,
                  `${guest?.display_name || 'Guest'} (VIP Table)`,
                  guest?.phone ?? null,
                  qrCode,
                ]
              )
            }
            await audit(tx, user.id, 'vip_reservation.confirmed', order.id, 'order')
          })
        }
        return Response.json({ ok: true, status: 'confirmed' })
      }

      // decline
      await db.transaction(async (tx) => {
        const declined = await one(tx, "UPDATE orders SET status='declined' WHERE id=$1 AND status IN ('requested','approved') RETURNING id", order.id)
        if (!declined) throw new AppError('Only open requests can be declined. Confirmed bookings require a refund.', 409)
        await tx.query(
          `INSERT INTO notifications (id, user_id, title, body, kind, link)
           VALUES ($1, $2, 'VIP table request update', 'Your VIP table request was declined by the club.', 'info', '/account/bookings')`,
          [`notif-${randomUUID().slice(0, 12)}`, order.user_id]
        )
        await audit(tx, user.id, 'vip_reservation.declined', order.id, 'order')
      })
      return Response.json({ ok: true, status: 'declined' })
    }

    if (actionName === 'invite-staff') {
      const parsed = z
        .object({
          clubId: z.string().min(1),
          inviteEmailOrUsername: z.string().trim().min(2).max(120),
          role: z.enum(['manager', 'scanner', 'promoter_manager']),
        })
        .parse(body)

      const allowed = await isClubManagerOrOwner(db, parsed.clubId, user.id)
      if (!allowed) throw new AppError('Unauthorized to invite club staff.', 403)

      const clean = parsed.inviteEmailOrUsername.replace(/^@/, '').trim()
      const matched = await one<{ id: string; display_name: string }>(
        db,
        `SELECT id, display_name FROM profiles WHERE LOWER(username) = $1 LIMIT 1`,
        clean.toLowerCase()
      )

      if (matched) {
        const existing = await one<{ id: string }>(
          db,
          'SELECT id FROM club_staff WHERE club_id = $1 AND user_id = $2',
          parsed.clubId,
          matched.id
        )
        if (existing) {
          await db.query(
            `UPDATE club_staff SET role = $1, status = 'active' WHERE id = $2`,
            [parsed.role, existing.id]
          )
        } else {
          await db.query(
            `INSERT INTO club_staff (id, club_id, user_id, role, invite_email, status)
             VALUES ($1, $2, $3, $4, $5, 'active')`,
            [`cs-${randomUUID().slice(0, 10)}`, parsed.clubId, matched.id, parsed.role, clean]
          )
        }
      } else {
        await db.query(
          `INSERT INTO club_staff (id, club_id, user_id, role, invite_email, status)
           VALUES ($1, $2, NULL, $3, $4, 'pending')`,
          [`cs-${randomUUID().slice(0, 10)}`, parsed.clubId, parsed.role, clean]
        )
      }

      await audit(db, user.id, 'club_staff.invited', parsed.clubId, 'club', {
        invite: clean,
        role: parsed.role,
      })
      return Response.json({ ok: true })
    }

    if (actionName === 'revoke-staff') {
      const parsed = z.object({ staffId: z.string().min(1), clubId: z.string().min(1) }).parse(body)
      const allowed = await isClubManagerOrOwner(db, parsed.clubId, user.id)
      if (!allowed) throw new AppError('Unauthorized.', 403)

      await db.query(
        `UPDATE club_staff SET status = 'revoked' WHERE id = $1 AND club_id = $2`,
        [parsed.staffId, parsed.clubId]
      )
      await audit(db, user.id, 'club_staff.revoked', parsed.staffId, 'club_staff')
      return Response.json({ ok: true })
    }

    if (actionName === 'update-promoter') {
      const parsed = z
        .object({
          clubId: z.string().min(1),
          promoterId: z.string().min(1),
          status: z.enum(['pending', 'active', 'suspended']),
          commission_bps: z.number().int().min(0).max(5000),
          tier: z.enum(['silver', 'gold', 'platinum']),
        })
        .parse(body)

      if (user.role !== 'admin') {
        throw new AppError('Only platform admins can update global promoter status or commission.', 403)
      }
      const allowed = await isClubManagerOrOwner(db, parsed.clubId, user.id)
      if (!allowed) throw new AppError('Unauthorized to update promoter.', 403)

      await db.query(
        `UPDATE promoters SET status = $1, commission_bps = $2, tier = $3 WHERE id = $4`,
        [parsed.status, parsed.commission_bps, parsed.tier, parsed.promoterId]
      )
      await audit(db, user.id, 'promoter.updated', parsed.promoterId, 'promoter', {
        status: parsed.status,
        commission_bps: parsed.commission_bps,
      })
      return Response.json({ ok: true })
    }

    if (actionName === 'save-discount-code') {
      const parsed = z
        .object({
          id: z.string().optional(),
          clubId: z.string().min(1),
          eventId: z.string().nullable().optional(),
          code: z
            .string()
            .trim()
            .min(3)
            .max(24)
            .regex(/^[A-Za-z0-9_-]+$/, 'Code must be alphanumeric'),
          discount_type: z.enum(['percent', 'flat']),
          discount_value: z.number().int().min(1).max(10_000_000),
          max_discount_paise: z.number().int().min(0).nullable().optional(),
          min_order_paise: z.number().int().min(0).optional(),
          max_uses: z.number().int().min(1).nullable().optional(),
          active: z.boolean().optional(),
        })
        .parse(body)

      const allowed = await isClubManagerOrOwner(db, parsed.clubId, user.id)
      if (!allowed) throw new AppError('Unauthorized to manage discount codes.', 403)

      if (parsed.discount_type === 'percent' && parsed.discount_value > 100) {
        throw new AppError('Percent discount cannot exceed 100%.', 400)
      }

      const codeUpper = parsed.code.toUpperCase()
      if (parsed.id) {
        await db.query(
          `UPDATE discount_codes SET
            code = $1, discount_type = $2, discount_value = $3,
            max_discount_paise = $4, min_order_paise = $5, max_uses = $6, active = $7
           WHERE id = $8 AND club_id = $9`,
          [
            codeUpper,
            parsed.discount_type,
            parsed.discount_value,
            parsed.max_discount_paise ?? null,
            parsed.min_order_paise ?? 0,
            parsed.max_uses ?? null,
            parsed.active ?? true,
            parsed.id,
            parsed.clubId,
          ]
        )
        await audit(db, user.id, 'discount_code.updated', parsed.id, 'discount_code')
        return Response.json({ ok: true })
      }

      const dup = await one<{ id: string }>(
        db,
        'SELECT id FROM discount_codes WHERE UPPER(code) = $1',
        codeUpper
      )
      if (dup) throw new AppError(`Discount code "${codeUpper}" already exists.`, 409)

      const id = `dc-${randomUUID().slice(0, 10)}`
      await db.query(
        `INSERT INTO discount_codes (
          id, code, event_id, club_id, discount_type, discount_value,
          max_discount_paise, min_order_paise, max_uses, active
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, true)`,
        [
          id,
          codeUpper,
          parsed.eventId ?? null,
          parsed.clubId,
          parsed.discount_type,
          parsed.discount_value,
          parsed.max_discount_paise ?? null,
          parsed.min_order_paise ?? 0,
          parsed.max_uses ?? null,
        ]
      )
      await audit(db, user.id, 'discount_code.created', id, 'discount_code', { code: codeUpper })
      return Response.json({ ok: true, id })
    }

    if (actionName === 'toggle-discount-code') {
      const parsed = z
        .object({ id: z.string().min(1), clubId: z.string().min(1), active: z.boolean() })
        .parse(body)
      const allowed = await isClubManagerOrOwner(db, parsed.clubId, user.id)
      if (!allowed) throw new AppError('Unauthorized.', 403)
      await db.query('UPDATE discount_codes SET active = $1 WHERE id = $2 AND club_id = $3', [
        parsed.active,
        parsed.id,
        parsed.clubId,
      ])
      await audit(db, user.id, 'discount_code.toggled', parsed.id, 'discount_code', {
        active: parsed.active,
      })
      return Response.json({ ok: true })
    }

    throw new AppError('Unsupported club action.', 400)
  } catch (err) {
    if (err instanceof z.ZodError) {
      return Response.json({ error: err.issues[0]?.message || 'Invalid input.' }, { status: 400 })
    }
    if (err instanceof AuthError || err instanceof AppError) {
      return Response.json({ error: err.message }, { status: err.status })
    }
    console.error('POST /api/club failed:', err)
    return Response.json({ error: 'Club operation failed.' }, { status: 500 })
  }
}
