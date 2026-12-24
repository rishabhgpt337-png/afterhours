import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { AuthError, requireUser } from '@/lib/auth'
import { database, demo, one } from '@/lib/db'
import { getUnlockedPrivateAddress } from '@/lib/events'
import { AppError, audit, requestRefund, checkBuyerAge } from '@/lib/payments'
import { generateTicketQrDataUrl, signTicketPayload } from '@/lib/qr'
import { originCheck } from '@/lib/utils'
import type { OrderStatus, OrderType, TicketStatus } from '@/lib/types'

interface TicketRow {
  id: string
  order_id: string
  event_id: string
  tier_id: string | null
  attendee_name: string
  attendee_email: string | null
  attendee_phone: string | null
  qr_code: string
  status: TicketStatus
  checked_in_at: string | null
  checked_in_by: string | null
  transfer_token: string | null
  created_at: string
  order_status: OrderStatus
  order_type: OrderType
  total_paise: number
  paid_at: string | null
  event_title: string
  event_slug: string
  starts_at: string
  ends_at: string | null
  venue_name: string
  public_venue_address: string | null
  area: string
  city: string
  cover: string
  is_private: boolean
  event_status: string
  refund_policy_bps: number
  refund_deadline_hours: number
  tier_name: string
  is_vip: boolean
}

export async function GET() {
  try {
    const user = await requireUser()
    const db = await database()

    const rows = await db.query<TicketRow>(
      `SELECT
        t.id,
        t.order_id,
        t.event_id,
        t.tier_id,
        t.attendee_name,
        t.attendee_email,
        t.attendee_phone,
        t.qr_code,
        t.status,
        t.checked_in_at,
        t.checked_in_by,
        t.transfer_token,
        t.created_at,
        o.status AS order_status,
        o.order_type,
        o.total_paise,
        o.paid_at,
        e.title AS event_title,
        e.slug AS event_slug,
        e.starts_at,
        e.ends_at,
        e.venue_name,
        CASE WHEN e.is_private THEN NULL ELSE e.venue_address END AS public_venue_address,
        e.area,
        e.city,
        e.cover,
        e.is_private,
        e.status AS event_status,
        e.refund_policy_bps,
        e.refund_deadline_hours,
        COALESCE(
          tt.name,
          CASE WHEN o.order_type = 'vip_table' THEN 'VIP Table Pass' ELSE 'General Pass' END
        ) AS tier_name,
        COALESCE(tt.is_vip, o.order_type = 'vip_table') AS is_vip
       FROM tickets t
       JOIN orders o ON o.id = t.order_id
       JOIN events e ON e.id = t.event_id
       LEFT JOIN ticket_tiers tt ON tt.id = t.tier_id
       WHERE o.user_id = $1
       ORDER BY e.starts_at ASC, t.created_at DESC`,
      [user.id]
    )

    // Unlock private venue addresses only for active valid/checked_in ticket holders
    const unlockedCache = new Map<string, string | null>()
    const tickets = await Promise.all(
      rows.map(async (row) => {
        let venueAddress = row.public_venue_address || ''
        if (
          row.is_private &&
          (row.status === 'valid' || row.status === 'checked_in') &&
          row.order_status === 'confirmed'
        ) {
          if (!unlockedCache.has(row.event_id)) {
            const unlocked = await getUnlockedPrivateAddress(row.event_id, user.id)
            unlockedCache.set(row.event_id, unlocked?.venue_address ?? null)
          }
          venueAddress = unlockedCache.get(row.event_id) || ''
        }

        const isActivePass = row.status === 'valid' || row.status === 'checked_in'
        const qrDataUrl = isActivePass ? await generateTicketQrDataUrl(row.qr_code) : ''

        return {
          ...row,
          venue_address: venueAddress,
          qr_data_url: qrDataUrl,
        }
      })
    )

    const requests = await db.query(
      `SELECT
        o.id,
        o.event_id,
        o.club_id,
        o.tier_id,
        o.vip_table_id,
        o.order_type,
        o.status,
        o.quantity,
        o.total_paise,
        o.expires_at,
        o.created_at,
        e.title AS event_title,
        e.slug AS event_slug,
        e.starts_at,
        e.ends_at,
        e.venue_name,
        e.area,
        e.city,
        e.cover,
        e.is_private,
        tt.name AS tier_name,
        vt.name AS vip_table_name
       FROM orders o
       JOIN events e ON e.id = o.event_id
       LEFT JOIN ticket_tiers tt ON tt.id = o.tier_id
       LEFT JOIN vip_tables vt ON vt.id = o.vip_table_id
       WHERE o.user_id = $1
         AND o.status IN ('requested', 'approved', 'declined', 'pending', 'creating')
       ORDER BY o.created_at DESC`,
      [user.id]
    )

    return Response.json(
      { tickets, requests },
      { headers: { 'Cache-Control': 'private, no-store' } }
    )
  } catch (error) {
    if (error instanceof AuthError || error instanceof AppError) {
      return Response.json({ error: error.message }, { status: error.status })
    }
    console.error(error)
    return Response.json({ error: 'Could not load tickets.' }, { status: 500 })
  }
}

const transferSchema = z.object({
  action: z.literal('transfer'),
  ticketId: z.string().trim().min(1),
  recipientUsername: z.string().trim().max(40).optional().or(z.literal('')),
  recipientEmail: z.union([z.literal(''), z.email('Enter a valid recipient email.')]).optional(),
  recipientName: z.string().trim().max(80).optional().or(z.literal('')),
})

const claimTransferSchema = z.object({
  action: z.literal('claim-transfer'),
  transferToken: z.string().trim().min(6, 'Enter a valid transfer token.').max(80),
})

const cancelTransferSchema = z.object({
  action: z.literal('cancel-transfer'),
  ticketId: z.string().trim().min(1),
})

const refundSchema = z.object({
  action: z.literal('request-refund'),
  orderId: z.string().trim().min(1),
})

export async function POST(req: Request) {
  try {
    if (!originCheck(req)) {
      throw new AppError('Invalid origin.', 403)
    }

    const user = await requireUser()
    const db = await database()
    const rawBody = (await req.json().catch(() => ({}))) as Record<string, unknown>
    const action = String(rawBody.action || '').trim()

    if (action === 'transfer') {
      const data = transferSchema.parse(rawBody)
      const cleanedUsername = data.recipientUsername?.replace(/^@/, '').trim() || ''

      const result = await db.transaction(async (tx) => {
        const ticket = await one<{
          id: string
          order_id: string
          event_id: string
          tier_id: string | null
          status: TicketStatus
          user_id: string
          club_id: string | null
          order_type: OrderType
          event_title: string
          starts_at: string
          ends_at: string | null
          event_status: string
        }>(
          tx,
          `SELECT t.id, t.order_id, t.event_id, t.tier_id, t.status,
                  o.user_id, o.club_id, o.order_type,
                  e.title AS event_title, e.starts_at, e.ends_at, e.status AS event_status
           FROM tickets t
           JOIN orders o ON o.id = t.order_id
           JOIN events e ON e.id = t.event_id
           WHERE t.id = $1 AND o.status='confirmed' AND e.status='published'
           FOR UPDATE OF t,o`,
          data.ticketId
        )

        if (!ticket || ticket.user_id !== user.id) {
          throw new AppError('Ticket not found in your wallet.', 404)
        }
        if (ticket.status !== 'valid') {
          throw new AppError(`Only valid tickets can be transferred (current: ${ticket.status}).`, 409)
        }
        if (ticket.event_status === 'cancelled' || ticket.event_status === 'removed') {
          throw new AppError('Tickets for a cancelled event cannot be transferred.', 409)
        }
        const cutoff = ticket.ends_at
          ? new Date(ticket.ends_at)
          : new Date(new Date(ticket.starts_at).getTime() + 4 * 3600 * 1000)
        if (cutoff <= new Date()) {
          throw new AppError('Cannot transfer a ticket after the event has ended.', 409)
        }

        const transferToken = `TRF-${randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase()}`

        if (cleanedUsername) {
          const recipient = await one<{
            id: string
            display_name: string
            phone: string | null
            suspended: boolean
          }>(
            tx,
            'SELECT id, display_name, phone, suspended FROM profiles WHERE LOWER(username) = LOWER($1)',
            cleanedUsername
          )
          if (!recipient || recipient.suspended) {
            throw new AppError(`No active user found with username @${cleanedUsername}.`, 404)
          }
          if (recipient.id === user.id) {
            throw new AppError('You cannot transfer a ticket to yourself.', 400)
          }

          if (demo) throw new AppError('Use a transfer code in demo mode so the recipient can verify their age.', 409)
          await checkBuyerAge(tx, recipient.id, ticket.event_id)
          await tx.query(
            `UPDATE tickets SET status = 'transferred', transfer_token = NULL WHERE id = $1`,
            [ticket.id]
          )

          const newOrderId = `ord-trf-${randomUUID().slice(0, 10)}`
          await tx.query(
            `INSERT INTO orders (
              id, user_id, event_id, club_id, tier_id, order_type, status,
              quantity, unit_price_paise, total_paise, platform_fee_paise, gateway_fee_paise, organizer_net_paise, paid_at
            ) VALUES ($1, $2, $3, $4, $5, $6, 'confirmed', 1, 0, 0, 0, 0, 0, now())`,
            [
              newOrderId,
              recipient.id,
              ticket.event_id,
              ticket.club_id,
              ticket.tier_id,
              ticket.order_type === 'vip_table' ? 'vip_table' : 'ticket',
            ]
          )

          const newTicketId = `tkt-${randomUUID().slice(0, 12)}`
          const newQr = signTicketPayload(newTicketId, ticket.event_id)
          await tx.query(
            `INSERT INTO tickets (id, order_id, event_id, tier_id, attendee_name, attendee_email, attendee_phone, qr_code, status)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'valid')`,
            [
              newTicketId,
              newOrderId,
              ticket.event_id,
              ticket.tier_id,
              data.recipientName || recipient.display_name,
              data.recipientEmail || null,
              recipient.phone,
              newQr,
            ]
          )

          await tx.query(
            `INSERT INTO notifications (id, user_id, title, body, kind, link)
             VALUES ($1, $2, 'Ticket transferred to you', $3, 'ticket', '/account/tickets')`,
            [
              `notif-${randomUUID().slice(0, 12)}`,
              recipient.id,
              `${user.display_name} transferred a pass for ${ticket.event_title} to your wallet.`,
            ]
          )

          await tx.query('INSERT INTO ticket_transfer_links(previous_ticket_id,next_ticket_id) VALUES ($1,$2)', [ticket.id, newTicketId])
          await audit(tx, user.id, 'ticket.transferred_direct', ticket.id, 'ticket', {
            recipient_id: recipient.id,
            new_ticket_id: newTicketId,
          })

          return {
            ok: true,
            mode: 'direct' as const,
            transferToken,
            recipientName: recipient.display_name,
            newTicketId,
          }
        }

        // Token-based transfer: keep ticket valid until claimed, attach token & optional recipient info
        await tx.query(
          `UPDATE tickets
           SET transfer_token = $1,
               attendee_name = COALESCE(NULLIF($2, ''), attendee_name),
               attendee_email = COALESCE(NULLIF($3, ''), attendee_email)
           WHERE id = $4`,
          [transferToken, data.recipientName || '', data.recipientEmail || '', ticket.id]
        )

        await audit(tx, user.id, 'ticket.transfer_token_created', ticket.id, 'ticket')
        return {
          ok: true,
          mode: 'token' as const,
          transferToken,
        }
      })

      return Response.json(result)
    }

    if (action === 'claim-transfer') {
      const data = claimTransferSchema.parse(rawBody)
      const result = await db.transaction(async (tx) => {
        const ticket = await one<{
          id: string
          order_id: string
          event_id: string
          tier_id: string | null
          status: TicketStatus
          user_id: string
          club_id: string | null
          order_type: OrderType
          event_title: string
        }>(
          tx,
          `SELECT t.id, t.order_id, t.event_id, t.tier_id, t.status,
                  o.user_id, o.club_id, o.order_type, e.title AS event_title
           FROM tickets t
           JOIN orders o ON o.id = t.order_id
           JOIN events e ON e.id = t.event_id
           WHERE t.transfer_token = $1 AND t.status = 'valid' AND o.status='confirmed' AND e.status='published'
             AND COALESCE(e.ends_at, e.starts_at+interval '4 hours')>now()
           FOR UPDATE OF t,o`,
          data.transferToken
        )

        if (!ticket) {
          throw new AppError('Transfer token is invalid or has already been claimed.', 404)
        }
        if (ticket.user_id === user.id) {
          throw new AppError('You already hold this ticket in your wallet.', 400)
        }

        await checkBuyerAge(tx, user.id, ticket.event_id)
        await tx.query(
          `UPDATE tickets SET status = 'transferred', transfer_token = NULL WHERE id = $1`,
          [ticket.id]
        )

        const newOrderId = `ord-trf-${randomUUID().slice(0, 10)}`
        await tx.query(
          `INSERT INTO orders (
            id, user_id, event_id, club_id, tier_id, order_type, status,
            quantity, unit_price_paise, total_paise, platform_fee_paise, gateway_fee_paise, organizer_net_paise, paid_at
          ) VALUES ($1, $2, $3, $4, $5, $6, 'confirmed', 1, 0, 0, 0, 0, 0, now())`,
          [
            newOrderId,
            user.id,
            ticket.event_id,
            ticket.club_id,
            ticket.tier_id,
            ticket.order_type === 'vip_table' ? 'vip_table' : 'ticket',
          ]
        )

        const newTicketId = `tkt-${randomUUID().slice(0, 12)}`
        const newQr = signTicketPayload(newTicketId, ticket.event_id)
        await tx.query(
          `INSERT INTO tickets (id, order_id, event_id, tier_id, attendee_name, attendee_phone, qr_code, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'valid')`,
          [
            newTicketId,
            newOrderId,
            ticket.event_id,
            ticket.tier_id,
            user.display_name,
            user.phone,
            newQr,
          ]
        )

        await tx.query(
          `INSERT INTO notifications (id, user_id, title, body, kind, link)
           VALUES ($1, $2, 'Ticket transfer claimed', $3, 'ticket', '/account/tickets')`,
          [
            `notif-${randomUUID().slice(0, 12)}`,
            ticket.user_id,
            `${user.display_name} claimed your transferred pass for ${ticket.event_title}.`,
          ]
        )

        await tx.query('INSERT INTO ticket_transfer_links(previous_ticket_id,next_ticket_id) VALUES ($1,$2)', [ticket.id, newTicketId])
        await audit(tx, user.id, 'ticket.transfer_claimed', newTicketId, 'ticket', {
          previous_ticket_id: ticket.id,
        })

        return { ok: true, ticketId: newTicketId, eventTitle: ticket.event_title }
      })

      return Response.json(result)
    }

    if (action === 'cancel-transfer') {
      const data = cancelTransferSchema.parse(rawBody)
      const updated = await one<{ id: string }>(
        db,
        `UPDATE tickets t
         SET transfer_token = NULL
         FROM orders o
         WHERE t.id = $1 AND t.order_id = o.id AND o.user_id = $2 AND t.status = 'valid'
         RETURNING t.id`,
        data.ticketId,
        user.id
      )
      if (!updated) throw new AppError('Ticket not found or transfer cannot be cancelled.', 404)
      return Response.json({ ok: true })
    }

    if (action === 'request-refund') {
      const data = refundSchema.parse(rawBody)
      const refund = await requestRefund(db, data.orderId, user.id)
      return Response.json({ ok: true, ...refund })
    }

    throw new AppError(`Unknown ticket action "${action}".`, 404)
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.issues[0]?.message || 'Invalid input.' }, { status: 400 })
    }
    if (error instanceof AuthError || error instanceof AppError) {
      return Response.json({ error: error.message }, { status: error.status })
    }
    console.error(error)
    return Response.json({ error: 'Ticket action failed. Please try again.' }, { status: 500 })
  }
}
