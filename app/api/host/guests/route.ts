import { AuthError, isEventOrganizerOrStaff, requireUser } from '@/lib/auth'
import { database, one } from '@/lib/db'
import { formatISTDate } from '@/lib/types'

function csvEscape(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value)
  const neutralized = /^[=+\-@]/.test(raw) ? `'${raw}` : raw
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`
  }
  return neutralized
}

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
      return Response.json({ error: 'Unauthorized to export guests for this event.' }, { status: 403 })
    }

    const evt = await one<{ slug: string; title: string }>(
      db,
      'SELECT slug, title FROM events WHERE id = $1',
      eventId
    )
    if (!evt) {
      return Response.json({ error: 'Event not found.' }, { status: 404 })
    }

    const rows = await db.query<{
      order_id: string
      attendee_name: string
      username: string | null
      instagram: string
      phone: string | null
      tier_name: string | null
      vip_table_name: string | null
      order_type: string
      order_status: string
      quantity: number
      total_paise: number
      organizer_net_paise: number
      referral_code: string | null
      ticket_id: string | null
      ticket_status: string | null
      checked_in_at: string | null
    }>(
      `SELECT
        o.id AS order_id,
        COALESCE(t.attendee_name, p.display_name) AS attendee_name,
        p.username,
        p.instagram,
        COALESCE(t.attendee_phone, p.phone) AS phone,
        tt.name AS tier_name,
        vt.name AS vip_table_name,
        o.order_type,
        o.status AS order_status,
        o.quantity,
        o.total_paise,
        o.organizer_net_paise,
        o.referral_code,
        t.id AS ticket_id,
        t.status AS ticket_status,
        t.checked_in_at
       FROM orders o
       JOIN profiles p ON p.id = o.user_id
       LEFT JOIN ticket_tiers tt ON tt.id = o.tier_id
       LEFT JOIN vip_tables vt ON vt.id = o.vip_table_id
       LEFT JOIN tickets t ON t.order_id = o.id
       WHERE o.event_id = $1
       ORDER BY o.created_at DESC, t.id ASC`,
      [eventId]
    )

    const header = [
      'Order ID',
      'Ticket ID',
      'Guest Name',
      'Username',
      'Instagram',
      'Phone',
      'Tier / Table',
      'Type',
      'Order Status',
      'Quantity',
      'Total INR',
      'Organizer Net INR',
      'Referral Code',
      'Ticket Status',
      'Checked In At (IST)',
    ]

    const lines = [
      header.map(csvEscape).join(','),
      ...rows.map((r) =>
        [
          r.order_id,
          r.ticket_id ?? '-',
          r.attendee_name,
          r.username ? `@${r.username}` : '-',
          r.instagram || '-',
          r.phone || '-',
          r.vip_table_name || r.tier_name || '-',
          r.order_type,
          r.order_status,
          r.quantity,
          (r.total_paise / 100).toFixed(2),
          (r.organizer_net_paise / 100).toFixed(2),
          r.referral_code || '-',
          r.ticket_status || '-',
          r.checked_in_at ? formatISTDate(r.checked_in_at) : '-',
        ]
          .map(csvEscape)
          .join(',')
      ),
    ]

    const csv = lines.join('\r\n')
    const safeSlug = evt.slug.replace(/[^a-z0-9-_]/gi, '-')
    return new Response(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="afterhours-guests-${safeSlug}.csv"`,
        'Cache-Control': 'private, no-store',
      },
    })
  } catch (err) {
    if (err instanceof AuthError) {
      return Response.json({ error: err.message }, { status: err.status })
    }
    console.error('GET /api/host/guests failed:', err)
    return Response.json({ error: 'Failed to export guest list.' }, { status: 500 })
  }
}
