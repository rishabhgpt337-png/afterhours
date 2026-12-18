import { AuthError, isEventOrganizerOrStaff, requireUser } from '@/lib/auth'
import { database, one } from '@/lib/db'
import { getUnlockedPrivateAddress } from '@/lib/events'
import { generateEventIcs } from '@/lib/ics'
import { AppError } from '@/lib/payments'
import { requestOrigin, slugify } from '@/lib/utils'

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser()
    const { id } = await context.params
    const db = await database()

    const row = await one<{
      ticket_id: string
      ticket_status: string
      order_user_id: string
      event_id: string
      title: string
      slug: string
      description: string
      starts_at: string
      ends_at: string | null
      venue_name: string
      venue_address: string
      area: string
      city: string
      is_private: boolean
    }>(
      db,
      `SELECT
        t.id AS ticket_id,
        t.status AS ticket_status,
        o.user_id AS order_user_id,
        e.id AS event_id,
        e.title,
        e.slug,
        e.description,
        e.starts_at,
        e.ends_at,
        e.venue_name,
        e.venue_address,
        e.area,
        e.city,
        e.is_private
       FROM tickets t
       JOIN orders o ON o.id = t.order_id
       JOIN events e ON e.id = t.event_id
       WHERE t.id = $1`,
      id
    )

    if (!row) {
      throw new AppError('Ticket not found.', 404)
    }

    const isOwner = row.order_user_id === user.id
    const isStaff = isOwner ? false : await isEventOrganizerOrStaff(db, row.event_id, user.id)
    if (!isOwner && !isStaff) {
      throw new AppError('You do not have access to this ticket calendar.', 403)
    }
    if (row.ticket_status !== 'valid' && row.ticket_status !== 'checked_in') {
      throw new AppError('Calendar export is only available for active passes.', 409)
    }

    let unlockedAddress: string | null = row.is_private ? null : row.venue_address
    if (row.is_private) {
      const unlocked = await getUnlockedPrivateAddress(row.event_id, user.id)
      unlockedAddress = unlocked?.venue_address ?? null
    }

    const eventUrl = `${requestOrigin(req)}/events/${row.slug}`
    const ics = generateEventIcs({
      id: row.event_id,
      title: row.title,
      description: row.description,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      venueName: row.venue_name,
      area: row.area,
      city: row.city,
      unlockedAddress,
      url: eventUrl,
    })

    const filename = `${slugify(row.title) || 'dwn2night-event'}.ics`
    return new Response(ics, {
      status: 200,
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'private, no-store',
      },
    })
  } catch (error) {
    if (error instanceof AuthError || error instanceof AppError) {
      return Response.json({ error: error.message }, { status: error.status })
    }
    console.error(error)
    return Response.json({ error: 'Could not generate calendar file.' }, { status: 500 })
  }
}
