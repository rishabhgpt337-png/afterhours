import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getSessionUser } from '@/lib/auth'
import { database, demo } from '@/lib/db'
import { getUnlockedPrivateAddress } from '@/lib/events'
import { generateTicketQrDataUrl } from '@/lib/qr'
import {
  TicketsWalletClient,
  type WalletRequest,
  type WalletTicket,
} from '@/components/account/TicketsWalletClient'
import type { OrderStatus, OrderType, TicketStatus } from '@/lib/types'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Tickets Wallet',
}

interface RawTicketRow {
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
  transfer_token: string | null
  order_status: OrderStatus
  order_type: OrderType
  total_paise: number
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

export default async function AccountTicketsPage({
  searchParams,
}: {
  searchParams: Promise<{ claim?: string }>
}) {
  const user = await getSessionUser()
  if (!user) {
    redirect('/auth?next=/account/tickets')
  }

  const params = await searchParams
  const db = await database()

  const rows = await db.query<RawTicketRow>(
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
      t.transfer_token,
      o.status AS order_status,
      o.order_type,
      o.total_paise,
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

  const unlockedCache = new Map<string, string | null>()
  const tickets: WalletTicket[] = await Promise.all(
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

  const requests = await db.query<WalletRequest>(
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

  return (
    <TicketsWalletClient
      demoMode={demo}
      initialTickets={tickets}
      initialRequests={requests}
      initialClaimToken={params.claim ?? ''}
    />
  )
}
