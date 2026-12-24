import { getSessionUser } from '@/lib/auth'
import {
  getFeaturedHosts,
  getGenreCounts,
  getViewerFavoriteEventIds,
  queryDiscoveryEvents,
} from '@/lib/discovery'
import { listClubs } from '@/lib/events'
import { HomeClient } from '@/components/home/HomeClient'

export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const viewer = await getSessionUser()

  const [featuredRes, housePartiesRes, weekendRes, clubs, hosts, genreCounts, favoriteIds] =
    await Promise.all([
      queryDiscoveryEvents({ includePrivate: false, limit: 8, sort: 'soonest' }),
      queryDiscoveryEvents({
        category: 'house_party',
        includePrivate: true,
        limit: 6,
        sort: 'soonest',
      }),
      queryDiscoveryEvents({
        date: 'weekend',
        includePrivate: false,
        limit: 6,
        sort: 'popular',
      }),
      listClubs({ verifiedOnly: true }),
      getFeaturedHosts(viewer?.id ?? null, 6),
      getGenreCounts(),
      getViewerFavoriteEventIds(viewer?.id ?? null),
    ])

  return (
    <HomeClient
      initialFeatured={featuredRes.events}
      houseParties={housePartiesRes.events}
      weekendPicks={weekendRes.events.length ? weekendRes.events : featuredRes.events}
      clubs={clubs}
      hosts={hosts}
      genreCounts={genreCounts}
      initialFavoriteIds={favoriteIds}
      isSignedIn={Boolean(viewer)}
    />
  )
}
