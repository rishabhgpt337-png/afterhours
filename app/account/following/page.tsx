import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getSessionUser } from '@/lib/auth'
import { database } from '@/lib/db'
import {
  FollowingClient,
  type FollowedClub,
  type FollowedHost,
} from '@/components/account/FollowingClient'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Following',
}

export default async function AccountFollowingPage() {
  const user = await getSessionUser()
  if (!user) {
    redirect('/auth?next=/account/following')
  }

  const db = await database()
  const [hosts, clubs] = await Promise.all([
    db.query<FollowedHost>(
      `SELECT
        f.id AS follow_id,
        f.target_profile_id,
        p.display_name,
        p.username,
        p.avatar,
        p.bio,
        p.instagram,
        p.is_verified,
        (
          SELECT COUNT(*)::int FROM events e
          WHERE e.organizer_id = p.id AND e.status = 'published'
            AND COALESCE(e.ends_at, e.starts_at + interval '4 hours') > now()
        ) AS upcoming_events_count,
        (
          SELECT e.slug FROM events e
          WHERE e.organizer_id = p.id AND e.status = 'published'
            AND COALESCE(e.ends_at, e.starts_at + interval '4 hours') > now()
          ORDER BY e.starts_at ASC LIMIT 1
        ) AS next_event_slug,
        (
          SELECT e.title FROM events e
          WHERE e.organizer_id = p.id AND e.status = 'published'
            AND COALESCE(e.ends_at, e.starts_at + interval '4 hours') > now()
          ORDER BY e.starts_at ASC LIMIT 1
        ) AS next_event_title
       FROM follows f
       JOIN profiles p ON p.id = f.target_profile_id
       WHERE f.user_id = $1 AND f.target_profile_id IS NOT NULL
       ORDER BY f.created_at DESC`,
      [user.id]
    ),
    db.query<FollowedClub>(
      `SELECT
        f.id AS follow_id,
        f.club_id,
        c.name,
        c.slug,
        c.area,
        c.city,
        c.cover,
        c.verification_status,
        (
          SELECT COUNT(*)::int FROM events e
          WHERE e.club_id = c.id AND e.status = 'published' AND e.is_private = false
            AND COALESCE(e.ends_at, e.starts_at + interval '4 hours') > now()
        ) AS upcoming_events_count,
        (SELECT COUNT(*)::int FROM vip_tables vt WHERE vt.club_id = c.id) AS vip_tables_count
       FROM follows f
       JOIN clubs c ON c.id = f.club_id
       WHERE f.user_id = $1 AND f.club_id IS NOT NULL
       ORDER BY f.created_at DESC`,
      [user.id]
    ),
  ])

  return <FollowingClient initialHosts={hosts} initialClubs={clubs} />
}
