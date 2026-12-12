import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { AuthError, DEMO_COOKIE_NAME, requireUser } from '@/lib/auth'
import { getPromoterDashboardData } from '@/lib/dashboard-data'
import { database, demo, one } from '@/lib/db'
import { AppError, audit, getPlatformConfig } from '@/lib/payments'
import { originCheck } from '@/lib/utils'

export async function GET() {
  try {
    const user = await requireUser()
    const data = await getPromoterDashboardData(user.id)
    return Response.json(data)
  } catch (err) {
    if (err instanceof AuthError || err instanceof AppError) {
      return Response.json({ error: err.message }, { status: err.status })
    }
    console.error('GET /api/promoter failed:', err)
    return Response.json({ error: 'Failed to load promoter dashboard.' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    if (req.headers.get('origin') && !originCheck(req)) {
      throw new AppError('Invalid request origin.', 403)
    }

    const user = await requireUser()
    const db = await database()
    const body = (await req.json()) as Record<string, unknown>
    const actionName = String(body.action || '')

    if (actionName === 'switch-promoter-demo') {
      if (!demo) throw new AppError('Demo switching is disabled.', 403)
      const res = Response.json({ ok: true, personaId: 'demo-promoter' })
      res.headers.append(
        'Set-Cookie',
        `${DEMO_COOKIE_NAME}=demo-promoter; Path=/; Max-Age=604800; SameSite=Lax`
      )
      return res
    }

    if (actionName === 'apply-to-promote') {
      const parsed = z
        .object({
          referralCode: z
            .string()
            .trim()
            .min(4, 'Referral code must be 4-16 characters')
            .max(16)
            .regex(/^[A-Za-z0-9]+$/, 'Use letters and numbers only'),
          instagram: z.string().trim().min(2).max(60),
          clubId: z.string().optional(),
          eventId: z.string().optional(),
        })
        .parse(body)

      const existing = await one<{ id: string }>(
        db,
        'SELECT id FROM promoters WHERE user_id = $1',
        user.id
      )
      if (existing) throw new AppError('You already have a promoter profile.', 409)

      const codeUpper = parsed.referralCode.toUpperCase()
      const codeTaken = await one<{ id: string }>(
        db,
        'SELECT id FROM promoters WHERE UPPER(referral_code) = $1',
        codeUpper
      )
      if (codeTaken) throw new AppError(`Referral code ${codeUpper} is already taken.`, 409)

      const cfg = await getPlatformConfig(db)
      const promoterId = `prom-${randomUUID().slice(0, 10)}`
      const initialStatus = demo ? 'active' : 'pending'

      await db.transaction(async (tx) => {
        await tx.query(
          `INSERT INTO promoters (id, user_id, referral_code, commission_bps, tier, status, total_earned_paise)
           VALUES ($1, $2, $3, $4, 'silver', $5, 0)`,
          [promoterId, user.id, codeUpper, cfg.promoter_default_bps, initialStatus]
        )

        const igHandle = parsed.instagram.startsWith('@')
          ? parsed.instagram
          : `@${parsed.instagram}`
        await tx.query(
          `UPDATE profiles
           SET instagram = $1,
               role = CASE WHEN role = 'attendee' AND $2 THEN 'promoter' ELSE role END
           WHERE id = $3`,
          [igHandle, demo, user.id]
        )

        await audit(tx, user.id, 'promoter.applied', promoterId, 'promoter', {
          referral_code: codeUpper,
          club_id: parsed.clubId ?? null,
          event_id: parsed.eventId ?? null,
        })
      })

      return Response.json({
        ok: true,
        promoterId,
        referralCode: codeUpper,
        status: initialStatus,
      })
    }

    if (actionName === 'request-payout') {
      const promoter = await one<{ id: string; user_id: string; status: string }>(
        db,
        'SELECT id, user_id, status FROM promoters WHERE user_id = $1',
        user.id
      )
      if (!promoter) throw new AppError('Promoter account not found.', 404)
      if (promoter.status !== 'active') {
        throw new AppError('Only active promoters can request commission payouts.', 403)
      }

      const payout = await db.transaction(async (tx) => {
        const pendingRow = await one<{ total_paise: number; ref_count: number }>(
          tx,
          `SELECT COALESCE(SUM(commission_paise), 0)::int AS total_paise, COUNT(*)::int AS ref_count
           FROM referrals
           WHERE promoter_id = $1 AND status = 'approved'`,
          promoter.id
        )

        const amountPaise = pendingRow?.total_paise ?? 0
        if (amountPaise <= 0) {
          throw new AppError('No approved commission balance available to withdraw.', 409)
        }

        const payoutId = `pay-prom-${randomUUID().slice(0, 10)}`
        await tx.query(
          `INSERT INTO payouts (id, order_id, recipient_id, club_id, recipient_type, amount_paise, status, hold_until)
           VALUES ($1, NULL, $2, NULL, 'promoter', $3, 'pending', now())`,
          [payoutId, user.id, amountPaise]
        )
        await tx.query(
          `UPDATE referrals SET status = 'paid' WHERE promoter_id = $1 AND status = 'approved'`,
          [promoter.id]
        )
        await tx.query(
          `INSERT INTO notifications (id, user_id, title, body, kind, link)
           VALUES ($1, $2, 'Promoter payout requested', $3, 'payout', '/promoter')`,
          [
            `notif-${randomUUID().slice(0, 12)}`,
            user.id,
            `Payout request of ₹${(amountPaise / 100).toFixed(2)} submitted for ${pendingRow?.ref_count ?? 0} referrals.`,
          ]
        )
        await audit(tx, user.id, 'promoter.payout_requested', payoutId, 'payout', {
          amount_paise: amountPaise,
          referral_count: pendingRow?.ref_count ?? 0,
        })

        return { payoutId, amountPaise }
      })

      return Response.json({ ok: true, ...payout })
    }

    throw new AppError('Unsupported promoter action.', 400)
  } catch (err) {
    if (err instanceof z.ZodError) {
      return Response.json({ error: err.issues[0]?.message || 'Invalid input.' }, { status: 400 })
    }
    if (err instanceof AuthError || err instanceof AppError) {
      return Response.json({ error: err.message }, { status: err.status })
    }
    console.error('POST /api/promoter failed:', err)
    return Response.json({ error: 'Promoter request failed.' }, { status: 500 })
  }
}
