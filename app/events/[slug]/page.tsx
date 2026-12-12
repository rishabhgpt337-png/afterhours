import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { getSessionUser } from '@/lib/auth'
import { database, one } from '@/lib/db'
import {
  getSafeProfileById,
  getViewerFavoriteEventIds,
  queryDiscoveryEvents,
} from '@/lib/discovery'
import { getEventBySlugOrId, getUnlockedPrivateAddress } from '@/lib/events'
import type { Order, Review } from '@/lib/types'
import { EventDetailClient } from '@/components/events/EventDetailClient'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const event = await getEventBySlugOrId(slug)
  if (!event) return {}
  return {
    title: event.title,
    description: event.is_private
      ? `${event.area}, Mumbai — Invite-only gathering on Afterhours.`
      : event.description.slice(0, 155),
    openGraph: {
      title: event.title,
      description: event.description.slice(0, 155),
      images: [event.cover],
    },
  }
}

export default async function EventDetailPage({ params }: Props) {
  const { slug } = await params
  const viewer = await getSessionUser()
  const event = await getEventBySlugOrId(slug, {
    includeUnpublishedForUserId: viewer?.id,
  })
  if (!event) notFound()

  const db = await database()

  const [
    unlockedAddress,
    organizer,
    reviews,
    relatedRes,
    favoriteIds,
    followRow,
    viewerOrder,
    checkedInRow,
  ] = await Promise.all([
    event.is_private && viewer ? getUnlockedPrivateAddress(event.id, viewer.id) : null,
    getSafeProfileById(event.organizer_id),
    db.query<Review>(
      `SELECT r.*, p.display_name AS reviewer_name, p.avatar AS reviewer_avatar
       FROM reviews r
       JOIN profiles p ON p.id = r.user_id
       WHERE r.event_id = $1
       ORDER BY r.created_at DESC
       LIMIT 20`,
      [event.id]
    ),
    queryDiscoveryEvents({
      area: event.area,
      includePrivate: false,
      limit: 6,
    }),
    getViewerFavoriteEventIds(viewer?.id ?? null),
    viewer
      ? one<{ exists: boolean }>(
          db,
          event.club_id
            ? `SELECT EXISTS (SELECT 1 FROM follows WHERE user_id = $1 AND club_id = $2) AS exists`
            : `SELECT EXISTS (SELECT 1 FROM follows WHERE user_id = $1 AND target_profile_id = $2) AS exists`,
          viewer.id,
          event.club_id || event.organizer_id
        )
      : null,
    viewer
      ? one<Order>(
          db,
          `SELECT * FROM orders
           WHERE user_id = $1 AND event_id = $2 AND status IN ('requested', 'approved', 'confirmed')
           ORDER BY created_at DESC LIMIT 1`,
          viewer.id,
          event.id
        )
      : null,
    viewer
      ? one<{ allowed: boolean }>(
          db,
          `SELECT EXISTS (
            SELECT 1 FROM tickets t
            JOIN orders o ON o.id = t.order_id
            WHERE t.event_id = $1 AND o.user_id = $2 AND t.status = 'checked_in'
          ) AS allowed`,
          event.id,
          viewer.id
        )
      : null,
  ])

  const relatedEvents = relatedRes.events.filter((e) => e.id !== event.id).slice(0, 3)

  const canReview =
    Boolean(viewer) &&
    Boolean(checkedInRow?.allowed) &&
    new Date(event.starts_at) <= new Date()

  return (
    <EventDetailClient
      event={event}
      unlockedAddress={unlockedAddress}
      organizer={organizer}
      reviews={reviews}
      relatedEvents={relatedEvents}
      initialFavorited={favoriteIds.includes(event.id)}
      initialFollowingHost={Boolean(followRow?.exists)}
      initialFavoriteIds={favoriteIds}
      viewerOrder={viewerOrder ?? null}
      canReview={canReview}
      isSignedIn={Boolean(viewer)}
    />
  )
}
