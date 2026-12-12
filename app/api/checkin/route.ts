import { z } from 'zod'
import { AuthError, isEventOrganizerOrStaff, requireUser } from '@/lib/auth'
import { database, one } from '@/lib/db'
import { AppError } from '@/lib/payments'
import { checkInTicket, type CheckInResult } from '@/lib/qr'
import { originCheck } from '@/lib/utils'

export async function GET(req: Request) {
  try {
    const user = await requireUser()
    const url = new URL(req.url)
    const eventId = url.searchParams.get('eventId')?.trim()
    if (!eventId) {
      return Response.json({ error: 'eventId query parameter is required.' }, { status: 400 })
    }

    const db = await database()
    const allowed = await isEventOrganizerOrStaff(db, eventId, user.id)
    if (!allowed) {
      return Response.json({ error: 'Not authorized to access door scanner for this event.' }, { status: 403 })
    }

    const [tickets, stats] = await Promise.all([
      db.query<{
        id: string
        qr_code: string
        attendee_name: string
        tier_name: string | null
        status: string
        checked_in_at: string | null
      }>(
        `SELECT t.id, t.qr_code, t.attendee_name, tt.name AS tier_name, t.status, t.checked_in_at
         FROM tickets t
         LEFT JOIN ticket_tiers tt ON tt.id = t.tier_id
         WHERE t.event_id = $1 AND t.status IN ('valid', 'checked_in')
         ORDER BY t.attendee_name ASC`,
        [eventId]
      ),
      one<{ total: number; checked_in: number }>(
        db,
        `SELECT
          COUNT(*) FILTER (WHERE status IN ('valid', 'checked_in'))::int AS total,
          COUNT(*) FILTER (WHERE status = 'checked_in')::int AS checked_in
         FROM tickets WHERE event_id = $1`,
        [eventId]
      ),
    ])

    return Response.json(
      {
        eventId,
        tickets,
        stats: stats ?? { total: 0, checked_in: 0 },
        cachedAt: new Date().toISOString(),
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    )
  } catch (err) {
    if (err instanceof AuthError) {
      return Response.json({ error: err.message }, { status: err.status })
    }
    console.error('GET /api/checkin failed:', err)
    return Response.json({ error: 'Could not load door ticket cache.' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    if (req.headers.get('origin') && !originCheck(req)) {
      throw new AppError('Invalid request origin.', 403)
    }

    const user = await requireUser()
    const db = await database()
    const body = await req.json()

    const batchParsed = z
      .object({
        eventId: z.string().optional(),
        scans: z
          .array(
            z.object({
              qrToken: z.string().min(1).max(300),
              eventId: z.string().optional(),
              scannedAt: z.string().optional(),
            })
          )
          .min(1)
          .max(200),
      })
      .safeParse(body)

    if (batchParsed.success) {
      const results: Array<{ qrToken: string; scannedAt?: string; result: CheckInResult }> = []
      for (const scan of batchParsed.data.scans) {
        const result = await checkInTicket(db, {
          qrToken: scan.qrToken,
          staffUserId: user.id,
          eventId: scan.eventId || batchParsed.data.eventId,
        })
        results.push({ qrToken: scan.qrToken, scannedAt: scan.scannedAt, result })
      }
      const eventId = batchParsed.data.eventId || batchParsed.data.scans[0]?.eventId
      const stats = eventId
        ? await one<{ total: number; checked_in: number }>(
            db,
            `SELECT
              COUNT(*) FILTER (WHERE status IN ('valid', 'checked_in'))::int AS total,
              COUNT(*) FILTER (WHERE status = 'checked_in')::int AS checked_in
             FROM tickets WHERE event_id = $1`,
            eventId
          )
        : null

      return Response.json({
        results,
        stats,
        summary: {
          synced: results.filter((r) => r.result.valid).length,
          duplicates: results.filter((r) => r.result.code === 'already_checked_in').length,
          invalid: results.filter((r) => !r.result.valid && r.result.code !== 'already_checked_in').length,
        },
      })
    }

    const single = z
      .object({
        qrToken: z.string().min(1, 'Enter or scan a QR token').max(300),
        eventId: z.string().optional(),
      })
      .parse(body)

    const result = await checkInTicket(db, {
      qrToken: single.qrToken,
      staffUserId: user.id,
      eventId: single.eventId,
    })

    const stats = single.eventId
      ? await one<{ total: number; checked_in: number }>(
          db,
          `SELECT
            COUNT(*) FILTER (WHERE status IN ('valid', 'checked_in'))::int AS total,
            COUNT(*) FILTER (WHERE status = 'checked_in')::int AS checked_in
           FROM tickets WHERE event_id = $1`,
          single.eventId
        )
      : null

    return Response.json({ result, stats })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return Response.json({ error: err.issues[0]?.message || 'Invalid scan request.' }, { status: 400 })
    }
    if (err instanceof AuthError || err instanceof AppError) {
      return Response.json({ error: err.message }, { status: err.status })
    }
    console.error('POST /api/checkin failed:', err)
    return Response.json({ error: 'Check-in failed.' }, { status: 500 })
  }
}
