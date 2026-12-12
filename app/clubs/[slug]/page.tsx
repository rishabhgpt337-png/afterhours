import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { getSessionUser } from '@/lib/auth'
import { database, demo, one } from '@/lib/db'
import { getViewerFavoriteEventIds } from '@/lib/discovery'
import { getClubBySlugOrId } from '@/lib/events'
import { ClubProfileClient } from '@/components/clubs/ClubProfileClient'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const data = await getClubBySlugOrId(slug)
  if (!data) return {}
  return {
    title: `${data.club.name} (${data.club.area})`,
    description: data.club.description,
    openGraph: {
      title: data.club.name,
      description: data.club.description,
      images: [data.club.cover],
    },
  }
}

export default async function ClubProfilePage({ params }: Props) {
  const { slug } = await params
  const [data, viewer] = await Promise.all([getClubBySlugOrId(slug), getSessionUser()])
  if (!data) notFound()

  const db = await database()
  const [followRow, favoriteIds, eventSlugRows] = await Promise.all([
    viewer
      ? one<{ exists: boolean }>(
          db,
          `SELECT EXISTS (SELECT 1 FROM follows WHERE user_id = $1 AND club_id = $2) AS exists`,
          viewer.id,
          data.club.id
        )
      : null,
    getViewerFavoriteEventIds(viewer?.id ?? null),
    db.query<{ id: string; slug: string }>(
      'SELECT id, slug FROM events WHERE club_id = $1',
      [data.club.id]
    ),
  ])

  const slugByEventId = new Map(eventSlugRows.map((e) => [e.id, e.slug]))
  const vipTablesWithSlugs = data.vipTables.map((vt) => ({
    ...vt,
    event_slug: vt.event_id ? slugByEventId.get(vt.event_id) ?? null : null,
  }))

  return (
    <ClubProfileClient
      club={data.club}
      upcomingEvents={data.upcomingEvents}
      pastEvents={data.pastEvents}
      vipTables={vipTablesWithSlugs}
      reviews={data.reviews}
      initialFollowing={Boolean(followRow?.exists)}
      initialFavoriteIds={favoriteIds}
      isSignedIn={Boolean(viewer)}
      demoMode={demo}
      viewerName={viewer?.display_name || ''}
      viewerPhone={viewer?.phone || ''}
    />
  )
}
