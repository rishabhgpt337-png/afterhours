import { database, one } from './db'
import type { EventCardData, Profile } from './types'

export interface ExtendedEventFilters {
  q?: string
  area?: string
  category?: string
  genre?: string
  date?: 'all' | 'today' | 'tonight' | 'tomorrow' | 'weekend' | 'week' | 'custom'
  from?: string
  to?: string
  price?: 'all' | 'free' | 'under_1000' | 'under1000' | '1000_2500' | '2500_plus' | 'paid'
  age?: 'all' | '18' | '21'
  sort?: 'soonest' | 'popular' | 'price_asc' | 'price_desc'
  includePast?: boolean
  includePrivate?: boolean
  clubId?: string
  organizerId?: string
  limit?: number
  page?: number
}

/**
 * Public event projection — STRICTLY NEVER selects venue_address or private_invite_code.
 */
const DISCOVERY_SELECT = `
  SELECT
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
    (SELECT COUNT(*)::int FROM favorites f WHERE f.event_id = e.id) AS interested_count
  FROM events e
  JOIN profiles p ON p.id = e.organizer_id
  LEFT JOIN clubs c ON c.id = e.club_id
`

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export async function queryDiscoveryEvents(
  filters: ExtendedEventFilters = {}
): Promise<{ events: EventCardData[]; total: number; page: number; pageSize: number }> {
  const db = await database()
  const conditions: string[] = []
  const params: unknown[] = []

  const addParam = (val: unknown) => {
    params.push(val)
    return `$${params.length}`
  }

  if (filters.includePast) {
    conditions.push(`e.status IN ('published', 'completed')`)
  } else {
    conditions.push(`e.status = 'published'`)
    conditions.push(`COALESCE(e.ends_at, e.starts_at + interval '4 hours') > now()`)
  }

  if (filters.includePrivate === false) {
    conditions.push(`e.is_private = false`)
  }

  if (filters.q?.trim()) {
    const p = addParam(`%${filters.q.trim()}%`)
    conditions.push(
      `(e.title ILIKE ${p} OR e.description ILIKE ${p} OR e.venue_name ILIKE ${p} OR e.area ILIKE ${p} OR COALESCE(c.name, '') ILIKE ${p})`
    )
  }

  if (filters.area && filters.area !== 'all' && filters.area !== 'All Mumbai') {
    const p = addParam(filters.area)
    conditions.push(`e.area = ${p}`)
  }

  if (filters.category && filters.category !== 'all') {
    const p = addParam(filters.category)
    conditions.push(`e.category = ${p}`)
  }

  if (filters.genre && filters.genre !== 'all') {
    const p = addParam(filters.genre)
    conditions.push(`${p} = ANY(e.music_genres)`)
  }

  if (filters.clubId) {
    const p = addParam(filters.clubId)
    conditions.push(`e.club_id = ${p}`)
  }

  if (filters.organizerId) {
    const p = addParam(filters.organizerId)
    conditions.push(`e.organizer_id = ${p}`)
  }

  if (filters.age === '18') {
    conditions.push(`e.age_restriction <= 18`)
  } else if (filters.age === '21') {
    conditions.push(`e.age_restriction = 21`)
  }

  if (filters.date === 'today' || filters.date === 'tonight') {
    conditions.push(
      `(e.starts_at AT TIME ZONE 'Asia/Kolkata')::date = (now() AT TIME ZONE 'Asia/Kolkata')::date`
    )
  } else if (filters.date === 'tomorrow') {
    conditions.push(
      `(e.starts_at AT TIME ZONE 'Asia/Kolkata')::date = ((now() AT TIME ZONE 'Asia/Kolkata')::date + 1)`
    )
  } else if (filters.date === 'weekend') {
    conditions.push(
      `EXTRACT(DOW FROM (e.starts_at AT TIME ZONE 'Asia/Kolkata')) IN (5, 6, 0) AND e.starts_at <= now() + interval '7 days'`
    )
  } else if (filters.date === 'week') {
    conditions.push(`e.starts_at <= now() + interval '7 days'`)
  } else if (filters.date === 'custom') {
    if (filters.from && ISO_DATE_RE.test(filters.from)) {
      const p = addParam(filters.from)
      conditions.push(`(e.starts_at AT TIME ZONE 'Asia/Kolkata')::date >= ${p}::date`)
    }
    if (filters.to && ISO_DATE_RE.test(filters.to)) {
      const p = addParam(filters.to)
      conditions.push(`(e.starts_at AT TIME ZONE 'Asia/Kolkata')::date <= ${p}::date`)
    }
  }

  const minPriceExpr = `COALESCE((SELECT MIN(tt.price_paise) FROM ticket_tiers tt WHERE tt.event_id = e.id), 0)`
  if (filters.price === 'free') {
    conditions.push(`${minPriceExpr} = 0`)
  } else if (filters.price === 'under_1000' || filters.price === 'under1000') {
    conditions.push(`${minPriceExpr} <= 100000`)
  } else if (filters.price === '1000_2500') {
    conditions.push(`${minPriceExpr} >= 100000 AND ${minPriceExpr} <= 250000`)
  } else if (filters.price === '2500_plus') {
    conditions.push(`${minPriceExpr} >= 250000`)
  } else if (filters.price === 'paid') {
    conditions.push(`${minPriceExpr} > 0`)
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''

  const orderBy =
    filters.sort === 'popular'
      ? `ORDER BY sold_count DESC, interested_count DESC, e.starts_at ASC`
      : filters.sort === 'price_asc'
        ? `ORDER BY min_price_paise ASC, e.starts_at ASC`
        : filters.sort === 'price_desc'
          ? `ORDER BY min_price_paise DESC, e.starts_at ASC`
          : `ORDER BY (e.featured_until IS NOT NULL AND e.featured_until > now()) DESC, e.starts_at ASC`

  const pageSize = Math.min(50, Math.max(1, filters.limit ?? 12))
  const page = Math.max(1, filters.page ?? 1)
  const offset = (page - 1) * pageSize

  const countRow = await one<{ total: number }>(
    db,
    `SELECT COUNT(*)::int AS total FROM events e LEFT JOIN clubs c ON c.id = e.club_id ${whereClause}`,
    ...params
  )

  const limitParam = addParam(pageSize)
  const offsetParam = addParam(offset)

  const events = await db.query<EventCardData>(
    `${DISCOVERY_SELECT} ${whereClause} ${orderBy} LIMIT ${limitParam} OFFSET ${offsetParam}`,
    params
  )

  return {
    events,
    total: countRow?.total ?? events.length,
    page,
    pageSize,
  }
}

export interface FeaturedHostCard {
  id: string
  display_name: string
  username: string | null
  avatar: string | null
  bio: string
  instagram: string
  is_verified: boolean
  events_count: number
  followers_count: number
  is_following: boolean
}

export async function getFeaturedHosts(
  viewerId?: string | null,
  limit = 6
): Promise<FeaturedHostCard[]> {
  const db = await database()
  return db.query<FeaturedHostCard>(
    `SELECT
      p.id,
      p.display_name,
      p.username,
      p.avatar,
      p.bio,
      p.instagram,
      p.is_verified,
      (
        SELECT COUNT(*)::int FROM events e
        WHERE e.organizer_id = p.id AND e.status IN ('published', 'completed')
      ) AS events_count,
      (
        SELECT COUNT(*)::int FROM follows f
        WHERE f.target_profile_id = p.id
      ) AS followers_count,
      CASE
        WHEN $1::text IS NULL THEN false
        ELSE EXISTS (
          SELECT 1 FROM follows f WHERE f.user_id = $1 AND f.target_profile_id = p.id
        )
      END AS is_following
    FROM profiles p
    WHERE p.role IN ('host', 'club_owner')
      AND NOT p.suspended
      AND p.is_verified = true
    ORDER BY events_count DESC, followers_count DESC, p.display_name ASC
    LIMIT $2`,
    [viewerId ?? null, limit]
  )
}

export async function getViewerFavoriteEventIds(userId?: string | null): Promise<string[]> {
  if (!userId) return []
  const db = await database()
  const rows = await db.query<{ event_id: string }>(
    'SELECT event_id FROM favorites WHERE user_id = $1',
    [userId]
  )
  return rows.map((r) => r.event_id)
}

export async function getGenreCounts(): Promise<Record<string, number>> {
  const db = await database()
  const rows = await db.query<{ genre: string; count: number }>(
    `SELECT g.genre, COUNT(*)::int AS count
     FROM events e, UNNEST(e.music_genres) AS g(genre)
     WHERE e.status = 'published'
       AND COALESCE(e.ends_at, e.starts_at + interval '4 hours') > now()
     GROUP BY g.genre`
  )
  const map: Record<string, number> = {}
  for (const row of rows) {
    map[row.genre] = row.count
  }
  return map
}

export async function getSafeProfileById(id: string): Promise<Pick<Profile, 'id' | 'display_name' | 'avatar' | 'bio' | 'instagram' | 'is_verified' | 'role'> | null> {
  const db = await database()
  return (
    (await one<Pick<Profile, 'id' | 'display_name' | 'avatar' | 'bio' | 'instagram' | 'is_verified' | 'role'>>(
      db,
      `SELECT id, display_name, avatar, bio, instagram, is_verified, role
       FROM profiles WHERE id = $1 AND NOT suspended`,
      id
    )) ?? null
  )
}
