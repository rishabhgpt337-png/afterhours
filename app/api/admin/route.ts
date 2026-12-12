import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { AuthError, requireRole } from '@/lib/auth'
import { database, one } from '@/lib/db'
import { AppError, audit, getPlatformConfig, requestRefund } from '@/lib/payments'
import { USER_ROLES } from '@/lib/types'
import { originCheck } from '@/lib/utils'
import {
  getAdminAuditLogs,
  getAdminClubs,
  getAdminEvents,
  getAdminFinancePayload,
  getAdminHosts,
  getAdminOverviewPayload,
  getAdminReports,
  getAdminUsers,
} from './admin-queries'

const idSchema = z.string().trim().min(1).max(120)

const userActionSchema = z.object({
  action: z.literal('user-action'),
  userId: idSchema,
  operation: z.enum(['verify', 'unverify', 'suspend', 'unsuspend', 'change_role']),
  role: z.enum(USER_ROLES).optional(),
})

const clubActionSchema = z.object({
  action: z.literal('club-action'),
  clubId: idSchema,
  operation: z.enum(['approve', 'reject', 'suspend', 'reinstate', 'update_commission']),
  commissionBps: z.number().int().min(0).max(5000).optional(),
})

const hostActionSchema = z.object({
  action: z.literal('host-action'),
  userId: idSchema,
  operation: z.enum(['approve', 'reject', 'suspend', 'unsuspend']),
})

const eventActionSchema = z.object({
  action: z.literal('event-action'),
  eventId: idSchema,
  operation: z.enum(['publish', 'feature', 'unfeature', 'remove', 'cancel', 'update_commission']),
  commissionOverrideBps: z.number().int().min(0).max(5000).nullable().optional(),
})

const payoutActionSchema = z.object({
  action: z.literal('payout-action'),
  payoutId: idSchema,
  operation: z.enum(['approve', 'fail', 'hold']),
})

const reportActionSchema = z.object({
  action: z.literal('report-action'),
  reportId: idSchema,
  operation: z.enum(['investigate', 'resolve', 'dismiss', 'remove_target_event']),
})

const refundOrderSchema = z.object({
  action: z.literal('refund-order'),
  orderId: idSchema,
})

const updateConfigSchema = z.object({
  action: z.literal('update-config'),
  default_commission_bps: z.number().int().min(0).max(5000),
  club_commission_bps: z.number().int().min(0).max(5000).optional(),
  gateway_fee_bps: z.number().int().min(0).max(2000),
  promoter_default_bps: z.number().int().min(0).max(5000).optional(),
  club_basic_fee_paise: z.number().int().min(0).max(10_000_000).optional(),
  club_pro_fee_paise: z.number().int().min(0).max(20_000_000).optional(),
  club_enterprise_fee_paise: z.number().int().min(0).max(50_000_000).optional(),
  club_basic_monthly_paise: z.number().int().min(0).max(10_000_000).optional(),
  club_pro_monthly_paise: z.number().int().min(0).max(20_000_000).optional(),
  payout_hold_hours: z.number().int().min(0).max(720),
})

const postPayloadSchema = z.discriminatedUnion('action', [
  userActionSchema,
  clubActionSchema,
  hostActionSchema,
  eventActionSchema,
  payoutActionSchema,
  reportActionSchema,
  refundOrderSchema,
  updateConfigSchema,
])

function errorResponse(err: unknown): Response {
  if (err instanceof AuthError) {
    return Response.json({ error: err.message }, { status: err.status })
  }
  if (err instanceof z.ZodError) {
    return Response.json({ error: err.issues[0]?.message || 'Invalid request payload.' }, { status: 400 })
  }
  if (err instanceof AppError) {
    return Response.json({ error: err.message }, { status: err.status })
  }
  console.error('[api/admin]', err)
  return Response.json({ error: 'Admin operation failed.' }, { status: 500 })
}

export async function GET(req: Request) {
  try {
    await requireRole(['admin'])
    const db = await database()
    const { searchParams } = new URL(req.url)
    const section = searchParams.get('section') || 'overview'

    switch (section) {
      case 'overview':
        return Response.json(await getAdminOverviewPayload(db))
      case 'users': {
        const q = searchParams.get('q') || undefined
        const role = searchParams.get('role') || undefined
        const status = searchParams.get('status') || undefined
        const page = Number(searchParams.get('page') || '1')
        const limit = Number(searchParams.get('limit') || '20')
        return Response.json(await getAdminUsers(db, { q, role, status, page, limit }))
      }
      case 'clubs': {
        const [clubs, hosts] = await Promise.all([getAdminClubs(db), getAdminHosts(db)])
        return Response.json({ clubs, hosts })
      }
      case 'hosts':
        return Response.json({ hosts: await getAdminHosts(db) })
      case 'events':
        return Response.json({ events: await getAdminEvents(db) })
      case 'finance':
        return Response.json(await getAdminFinancePayload(db))
      case 'reports': {
        const [reports, auditLogs] = await Promise.all([
          getAdminReports(db),
          getAdminAuditLogs(db, 60),
        ])
        return Response.json({ reports, auditLogs })
      }
      case 'audit':
        return Response.json({
          auditLogs: await getAdminAuditLogs(db, Math.min(100, Number(searchParams.get('limit') || '50'))),
        })
      case 'config':
        return Response.json({ config: await getPlatformConfig(db) })
      default:
        return Response.json({ error: 'Unknown admin section.' }, { status: 400 })
    }
  } catch (err) {
    return errorResponse(err)
  }
}

export async function POST(req: Request) {
  try {
    if (!originCheck(req)) {
      throw new AppError('Invalid request origin.', 403)
    }
    const admin = await requireRole(['admin'])
    const body = await req.json()
    const payload = postPayloadSchema.parse(body)
    const db = await database()

    if (payload.action === 'refund-order') {
      const refunded = await requestRefund(db, payload.orderId, admin.id)
      return Response.json({ ok: true, refund: refunded })
    }

    const result = await db.transaction(async (tx) => {
      switch (payload.action) {
        case 'user-action': {
          const target = await one<{ id: string; role: string; display_name: string }>(
            tx,
            'SELECT id, role, display_name FROM profiles WHERE id = $1',
            payload.userId
          )
          if (!target) throw new AppError('User profile not found.', 404)

          if (target.id === admin.id && (payload.operation === 'suspend' || payload.operation === 'change_role')) {
            throw new AppError('You cannot suspend or demote your own admin account.', 409)
          }

          if (payload.operation === 'verify') {
            await tx.query(
              `UPDATE profiles SET is_verified = true, verification_status = 'verified' WHERE id = $1`,
              [target.id]
            )
          } else if (payload.operation === 'unverify') {
            await tx.query(
              `UPDATE profiles SET is_verified = false, verification_status = 'unverified' WHERE id = $1`,
              [target.id]
            )
          } else if (payload.operation === 'suspend') {
            await tx.query(`UPDATE profiles SET suspended = true WHERE id = $1`, [target.id])
          } else if (payload.operation === 'unsuspend') {
            await tx.query(`UPDATE profiles SET suspended = false WHERE id = $1`, [target.id])
          } else if (payload.operation === 'change_role') {
            if (!payload.role) throw new AppError('Select a target role.', 400)
            await tx.query(`UPDATE profiles SET role = $1 WHERE id = $2`, [payload.role, target.id])
          }

          await audit(tx, admin.id, `user.${payload.operation}`, target.id, 'profile', {
            previous_role: target.role,
            new_role: payload.role ?? target.role,
          })
          return { userId: target.id, operation: payload.operation }
        }

        case 'club-action': {
          const club = await one<{ id: string; owner_id: string; name: string }>(
            tx,
            'SELECT id, owner_id, name FROM clubs WHERE id = $1',
            payload.clubId
          )
          if (!club) throw new AppError('Club not found.', 404)

          if (payload.operation === 'update_commission') {
            if (payload.commissionBps === undefined) {
              throw new AppError('Commission bps is required.', 400)
            }
            await tx.query(`UPDATE clubs SET commission_bps = $1 WHERE id = $2`, [
              payload.commissionBps,
              club.id,
            ])
            await audit(tx, admin.id, 'club.commission_updated', club.id, 'club', {
              commission_bps: payload.commissionBps,
            })
            return { clubId: club.id, commissionBps: payload.commissionBps }
          }

          const nextStatus =
            payload.operation === 'approve' || payload.operation === 'reinstate'
              ? 'verified'
              : payload.operation === 'reject'
                ? 'rejected'
                : 'suspended'

          await tx.query(`UPDATE clubs SET verification_status = $1 WHERE id = $2`, [
            nextStatus,
            club.id,
          ])

          if (nextStatus === 'verified') {
            await tx.query(
              `UPDATE profiles SET is_verified = true, verification_status = 'verified' WHERE id = $1`,
              [club.owner_id]
            )
          }

          await tx.query(
            `INSERT INTO notifications (id, user_id, title, body, kind, link)
             VALUES ($1, $2, $3, $4, 'system', '/club')`,
            [
              `notif-${randomUUID().slice(0, 12)}`,
              club.owner_id,
              `Club ${nextStatus}: ${club.name}`,
              `Admin updated ${club.name} verification status to ${nextStatus}.`,
            ]
          )

          await audit(tx, admin.id, `club.${payload.operation}`, club.id, 'club', {
            verification_status: nextStatus,
          })
          return { clubId: club.id, verification_status: nextStatus }
        }

        case 'host-action': {
          const host = await one<{ id: string; display_name: string }>(
            tx,
            `SELECT id, display_name FROM profiles WHERE id = $1 AND role = 'host'`,
            payload.userId
          )
          if (!host) throw new AppError('Host profile not found.', 404)

          if (payload.operation === 'approve') {
            await tx.query(
              `UPDATE profiles SET is_verified = true, verification_status = 'verified', suspended = false WHERE id = $1`,
              [host.id]
            )
          } else if (payload.operation === 'reject') {
            await tx.query(
              `UPDATE profiles SET is_verified = false, verification_status = 'rejected' WHERE id = $1`,
              [host.id]
            )
          } else if (payload.operation === 'suspend') {
            await tx.query(`UPDATE profiles SET suspended = true WHERE id = $1`, [host.id])
          } else if (payload.operation === 'unsuspend') {
            await tx.query(`UPDATE profiles SET suspended = false WHERE id = $1`, [host.id])
          }

          await tx.query(
            `INSERT INTO notifications (id, user_id, title, body, kind, link)
             VALUES ($1, $2, $3, $4, 'system', '/host')`,
            [
              `notif-${randomUUID().slice(0, 12)}`,
              host.id,
              `Host account ${payload.operation}d`,
              `Your Afterhours host verification status was updated (${payload.operation}).`,
            ]
          )

          await audit(tx, admin.id, `host.${payload.operation}`, host.id, 'profile')
          return { userId: host.id, operation: payload.operation }
        }

        case 'event-action': {
          const evt = await one<{ id: string; title: string; organizer_id: string }>(
            tx,
            'SELECT id, title, organizer_id FROM events WHERE id = $1',
            payload.eventId
          )
          if (!evt) throw new AppError('Event not found.', 404)

          if (payload.operation === 'publish') {
            await tx.query(`UPDATE events SET status = 'published' WHERE id = $1`, [evt.id])
          } else if (payload.operation === 'feature') {
            await tx.query(
              `UPDATE events SET featured_until = now() + interval '7 days' WHERE id = $1`,
              [evt.id]
            )
          } else if (payload.operation === 'unfeature') {
            await tx.query(`UPDATE events SET featured_until = NULL WHERE id = $1`, [evt.id])
          } else if (payload.operation === 'remove') {
            await tx.query(`UPDATE events SET status = 'removed' WHERE id = $1`, [evt.id])
          } else if (payload.operation === 'cancel') {
            await tx.query(`UPDATE events SET status = 'cancelled' WHERE id = $1`, [evt.id])
          } else if (payload.operation === 'update_commission') {
            await tx.query(`UPDATE events SET commission_override_bps = $1 WHERE id = $2`, [
              payload.commissionOverrideBps ?? null,
              evt.id,
            ])
          }

          await audit(tx, admin.id, `event.${payload.operation}`, evt.id, 'event', {
            title: evt.title,
            commission_override_bps: payload.commissionOverrideBps,
          })
          return { eventId: evt.id, operation: payload.operation }
        }

        case 'payout-action': {
          const payout = await one<{
            id: string
            recipient_id: string
            amount_paise: number
            status: string
            transfer_id: string | null
          }>(tx, 'SELECT id, recipient_id, amount_paise, status, transfer_id FROM payouts WHERE id = $1', payload.payoutId)
          if (!payout) throw new AppError('Payout record not found.', 404)

          if (payload.operation === 'approve') {
            const transferId = payout.transfer_id || `trf_admin_${randomUUID().slice(0, 10)}`
            await tx.query(
              `UPDATE payouts SET status = 'processed', transfer_id = $1 WHERE id = $2`,
              [transferId, payout.id]
            )
            await tx.query(
              `INSERT INTO notifications (id, user_id, title, body, kind, link)
               VALUES ($1, $2, 'Payout released', $3, 'payout', '/club/payouts')`,
              [
                `notif-${randomUUID().slice(0, 12)}`,
                payout.recipient_id,
                `Transfer ${transferId} for ₹${(payout.amount_paise / 100).toFixed(0)} has been processed.`,
              ]
            )
          } else if (payload.operation === 'fail') {
            await tx.query(`UPDATE payouts SET status = 'failed' WHERE id = $1`, [payout.id])
          } else if (payload.operation === 'hold') {
            await tx.query(`UPDATE payouts SET status = 'on_hold' WHERE id = $1`, [payout.id])
          }

          await audit(tx, admin.id, `payout.${payload.operation}`, payout.id, 'payout', {
            amount_paise: payout.amount_paise,
          })
          return { payoutId: payout.id, operation: payload.operation }
        }

        case 'report-action': {
          const report = await one<{ id: string; event_id: string | null; status: string }>(
            tx,
            'SELECT id, event_id, status FROM reports WHERE id = $1',
            payload.reportId
          )
          if (!report) throw new AppError('Report not found.', 404)

          if (payload.operation === 'remove_target_event') {
            if (!report.event_id) {
              throw new AppError('This report is not linked to an event.', 400)
            }
            await tx.query(`UPDATE events SET status = 'removed' WHERE id = $1`, [report.event_id])
            await tx.query(
              `UPDATE reports SET status = 'resolved', resolved_by = $1 WHERE id = $2`,
              [admin.id, report.id]
            )
            await audit(tx, admin.id, 'report.remove_target_event', report.id, 'report', {
              event_id: report.event_id,
            })
            return { reportId: report.id, status: 'resolved', removedEventId: report.event_id }
          }

          const nextStatus =
            payload.operation === 'investigate'
              ? 'investigating'
              : payload.operation === 'resolve'
                ? 'resolved'
                : 'dismissed'

          await tx.query(
            `UPDATE reports SET status = $1, resolved_by = $2 WHERE id = $3`,
            [nextStatus, admin.id, report.id]
          )
          await audit(tx, admin.id, `report.${payload.operation}`, report.id, 'report', {
            status: nextStatus,
          })
          return { reportId: report.id, status: nextStatus }
        }

        case 'update-config': {
          const current = await getPlatformConfig(tx)
          const next = {
            default_commission_bps: payload.default_commission_bps,
            club_commission_bps: payload.club_commission_bps ?? current.club_commission_bps,
            gateway_fee_bps: payload.gateway_fee_bps,
            promoter_default_bps: payload.promoter_default_bps ?? current.promoter_default_bps,
            club_basic_fee_paise:
              payload.club_basic_fee_paise ??
              payload.club_basic_monthly_paise ??
              current.club_basic_fee_paise,
            club_pro_fee_paise:
              payload.club_pro_fee_paise ??
              payload.club_pro_monthly_paise ??
              current.club_pro_fee_paise,
            club_enterprise_fee_paise:
              payload.club_enterprise_fee_paise ?? current.club_enterprise_fee_paise,
            payout_hold_hours: payload.payout_hold_hours,
          }

          await tx.query(
            `UPDATE platform_config SET
              default_commission_bps = $1,
              club_commission_bps = $2,
              gateway_fee_bps = $3,
              promoter_default_bps = $4,
              club_basic_fee_paise = $5,
              club_pro_fee_paise = $6,
              club_enterprise_fee_paise = $7,
              payout_hold_hours = $8,
              updated_at = now()
             WHERE id = 1`,
            [
              next.default_commission_bps,
              next.club_commission_bps,
              next.gateway_fee_bps,
              next.promoter_default_bps,
              next.club_basic_fee_paise,
              next.club_pro_fee_paise,
              next.club_enterprise_fee_paise,
              next.payout_hold_hours,
            ]
          )

          await audit(tx, admin.id, 'platform_config.updated', '1', 'platform_config', next)
          return { config: await getPlatformConfig(tx) }
        }
      }
    })

    return Response.json({ ok: true, ...result })
  } catch (err) {
    return errorResponse(err)
  }
}
