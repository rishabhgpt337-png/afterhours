import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getSessionUser } from '@/lib/auth'
import { database } from '@/lib/db'
import type { EventCardData } from '@/lib/types'
import { FavoritesClient } from '@/components/account/FavoritesClient'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Saved Events',
}

export default async function AccountFavoritesPage() {
  const user = await getSessionUser()
  if (!user) {
    redirect('/auth?next=/account/favorites')
  }

  const db = await database()
  const events = await db.query<EventCardData>(
    `SELECT
      e.id,
      e.organizer_id,
      e.club_id,
      c.name AS club_name,
      c.slug AS club_slug,
      e.title,
      e.slug,
      e.description,
      e.cover,
      e.starts_at,
      e.ends_at,
      e.venue_name,
      e.area,
      e.city,
      e.category,
      e.music_genres,
      e.tags,
      e.age_restriction,
      e.is_private,
      e.approval_required,
      e.max_capacity,
      e.status,
      e.refund_policy_bps,
      e.featured_until,
      p.display_name AS organizer_name,
      p.avatar AS organizer_avatar,
      p.is_verified AS organizer_verified,
      (
        SELECT ROUND(AVG(r.rating)::numeric, 1)::float
        FROM reviews r
        JOIN events re ON re.id = r.event_id
        WHERE re.organizer_id = e.organizer_id
      ) AS organizer_rating,
      COALESCE((SELECT MIN(tt.price_paise) FROM ticket_tiers tt WHERE tt.event_id = e.id), 0)::int AS min_price_paise,
      COALESCE((SELECT MIN(tt.price_paise) FROM ticket_tiers tt WHERE tt.event_id = e.id), 0)::int AS price_paise,
      GREATEST(
        0,
        e.max_capacity
        - COALESCE((SELECT SUM(tt.sold_count) FROM ticket_tiers tt WHERE tt.event_id = e.id), 0)
        - COALESCE((
            SELECT SUM(o.quantity) FROM orders o
            WHERE o.event_id = e.id AND o.order_type = 'ticket'
              AND o.status IN ('creating', 'pending')
              AND (o.expires_at IS NULL OR o.expires_at > now())
          ), 0)
      )::int AS remaining_spots,
      GREATEST(
        0,
        e.max_capacity
        - COALESCE((SELECT SUM(tt.sold_count) FROM ticket_tiers tt WHERE tt.event_id = e.id), 0)
        - COALESCE((
            SELECT SUM(o.quantity) FROM orders o
            WHERE o.event_id = e.id AND o.order_type = 'ticket'
              AND o.status IN ('creating', 'pending')
              AND (o.expires_at IS NULL OR o.expires_at > now())
          ), 0)
      )::int AS remaining,
      COALESCE((SELECT SUM(tt.sold_count) FROM ticket_tiers tt WHERE tt.event_id = e.id), 0)::int AS sold_count,
      (SELECT COUNT(*)::int FROM favorites f2 WHERE f2.event_id = e.id) AS interested_count
     FROM favorites f
     JOIN events e ON e.id = f.event_id
     JOIN profiles p ON p.id = e.organizer_id
     LEFT JOIN clubs c ON c.id = e.club_id
     WHERE f.user_id = $1 AND e.status IN ('published', 'completed')
     ORDER BY f.created_at DESC`,
    [user.id]
  )

  return <FavoritesClient initialEvents={events} />
}
