import { getSessionUser } from '@/lib/auth'
import { getViewerFavoriteEventIds, queryDiscoveryEvents } from '@/lib/discovery'
import { EventsExplorer, type ExplorerFiltersState } from '@/components/discovery/EventsExplorer'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Mumbai Events Calendar',
  description:
    'Discover Mumbai club nights, house parties, rooftop sundowners, and festivals by area, genre, date, and entry price.',
}

type SearchParamsInput = Promise<Record<string, string | string[] | undefined>>

function pickOne(val: string | string[] | undefined): string {
  return Array.isArray(val) ? val[0] || '' : val || ''
}

export default async function EventsPage({ searchParams }: { searchParams: SearchParamsInput }) {
  const raw = await searchParams
  const viewer = await getSessionUser()

  const dateRaw = pickOne(raw.date) || 'all'
  const priceRaw = pickOne(raw.price) || 'all'
  const ageRaw = pickOne(raw.age) || 'all'
  const sortRaw = pickOne(raw.sort) || 'soonest'

  const initialFilters: ExplorerFiltersState = {
    q: pickOne(raw.q),
    area: pickOne(raw.area) || 'all',
    date: (
      ['all', 'today', 'tomorrow', 'weekend', 'week', 'custom'].includes(dateRaw)
        ? dateRaw === 'tonight'
          ? 'today'
          : dateRaw
        : 'all'
    ) as ExplorerFiltersState['date'],
    from: pickOne(raw.from),
    to: pickOne(raw.to),
    price: (
      ['all', 'free', 'under_1000', '1000_2500', '2500_plus'].includes(priceRaw)
        ? priceRaw
        : 'all'
    ) as ExplorerFiltersState['price'],
    genre: pickOne(raw.genre) || 'all',
    category: pickOne(raw.category) || 'all',
    age: (['all', '18', '21'].includes(ageRaw) ? ageRaw : 'all') as ExplorerFiltersState['age'],
    sort: (
      ['soonest', 'popular', 'price_asc', 'price_desc'].includes(sortRaw) ? sortRaw : 'soonest'
    ) as ExplorerFiltersState['sort'],
    page: Math.max(1, Number(pickOne(raw.page) || '1') || 1),
  }

  const [initialData, favoriteIds] = await Promise.all([
    queryDiscoveryEvents({
      ...initialFilters,
      includePrivate: true,
      limit: 12,
    }),
    getViewerFavoriteEventIds(viewer?.id ?? null),
  ])

  return (
    <EventsExplorer
      initialFilters={initialFilters}
      initialData={initialData}
      initialFavoriteIds={favoriteIds}
      isSignedIn={Boolean(viewer)}
    />
  )
}
