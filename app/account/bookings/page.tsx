import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getSessionUser } from '@/lib/auth'
import { database, demo } from '@/lib/db'
import type { NotificationItem } from '@/lib/types'
import {
  ProfileBookingsClient,
  type BookingLedgerItem,
} from '@/components/account/ProfileBookingsClient'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Account & Bookings',
}

export default async function AccountBookingsPage() {
  const user = await getSessionUser()
  if (!user) {
    redirect('/auth?next=/account/bookings')
  }

  const db = await database()
  const [bookings, notifications] = await Promise.all([
    db.query<BookingLedgerItem>(
      `SELECT
        o.id,
        o.order_type,
        o.status,
        (o.status = 'pending' AND o.order_type IN ('ticket','vip_table')
          AND o.total_paise > 0 AND o.expires_at > now() AND e.starts_at > now()
          AND e.status = 'published' AND $2::boolean) AS can_resume,
        o.quantity,
        o.total_paise,
        o.discount_paise,
        o.discount_code,
        o.referral_code,
        o.created_at,
        pr.payment_id,
        ac.order_id IS NOT NULL AS attendance_confirmed,
        sc.status AS case_status,
        rf.refund_id,
        rf.amount_paise AS refund_amount,
        (COALESCE(e.ends_at,e.starts_at+interval '4 hours')<=now() AND EXISTS(SELECT 1 FROM tickets t WHERE t.order_id=o.id AND t.status='checked_in')) AS can_confirm,
        o.paid_at,
        o.event_id,
        e.title AS event_title,
        e.slug AS event_slug,
        e.starts_at,
        o.club_id,
        c.name AS club_name,
        c.slug AS club_slug,
        o.tier_id,
        tt.name AS tier_name,
        o.vip_table_id,
        vt.name AS vip_table_name
       FROM orders o
       LEFT JOIN attendance_confirmations ac ON ac.order_id=o.id AND ac.user_id=o.user_id
       LEFT JOIN safety_cases sc ON sc.order_id=o.id
       LEFT JOIN payment_receipts pr ON pr.order_id=o.id
       LEFT JOIN payment_refunds rf ON rf.order_id=o.id
       LEFT JOIN events e ON e.id = o.event_id
       LEFT JOIN clubs c ON c.id = o.club_id
       LEFT JOIN ticket_tiers tt ON tt.id = o.tier_id
       LEFT JOIN vip_tables vt ON vt.id = o.vip_table_id
       WHERE o.user_id = $1
       ORDER BY o.created_at DESC`,
      [user.id, demo]
    ),
    db.query<NotificationItem>(
      `SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30`,
      [user.id]
    ),
  ])

  return (
    <ProfileBookingsClient
      initialProfile={user}
      bookings={bookings}
      initialNotifications={notifications}
      demoMode={demo}
    />
  )
}
