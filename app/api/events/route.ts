import { NextResponse } from 'next/server'
import { queryDiscoveryEvents, type ExtendedEventFilters } from '@/lib/discovery'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)

    const dateParam = searchParams.get('date') || 'all'
    const priceParam = searchParams.get('price') || 'all'
    const sortParam = searchParams.get('sort') || 'soonest'
    const ageParam = searchParams.get('age') || 'all'

    const filters: ExtendedEventFilters = {
      q: searchParams.get('q') || undefined,
      area: searchParams.get('area') || undefined,
      category: searchParams.get('category') || undefined,
      genre: searchParams.get('genre') || undefined,
      date: (
        ['all', 'today', 'tonight', 'tomorrow', 'weekend', 'week', 'custom'].includes(dateParam)
          ? dateParam
          : 'all'
      ) as ExtendedEventFilters['date'],
      from: searchParams.get('from') || undefined,
      to: searchParams.get('to') || undefined,
      price: (
        ['all', 'free', 'under_1000', 'under1000', '1000_2500', '2500_plus', 'paid'].includes(priceParam)
          ? priceParam
          : 'all'
      ) as ExtendedEventFilters['price'],
      age: (['all', '18', '21'].includes(ageParam) ? ageParam : 'all') as ExtendedEventFilters['age'],
      sort: (
        ['soonest', 'popular', 'price_asc', 'price_desc'].includes(sortParam)
          ? sortParam
          : 'soonest'
      ) as ExtendedEventFilters['sort'],
      includePast: searchParams.get('includePast') === 'true',
      includePrivate: searchParams.get('includePrivate') !== 'false',
      clubId: searchParams.get('clubId') || undefined,
      organizerId: searchParams.get('organizerId') || undefined,
      page: Number(searchParams.get('page') || '1') || 1,
      limit: Number(searchParams.get('limit') || '12') || 12,
    }

    const result = await queryDiscoveryEvents(filters)
    return NextResponse.json(result, {
      headers: { 'Cache-Control': 'no-store' },
    })
  } catch (error) {
    console.error('GET /api/events error:', error)
    return NextResponse.json({ error: 'Unable to load Mumbai events.' }, { status: 500 })
  }
}
