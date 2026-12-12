import { isEventOrganizerOrStaff } from './auth'
import { database, one } from './db'
import type {
  ClubCardData,
  EventCardData,
  EventDetail,
  Review,
  TicketTier,
  UnlockedAddress,
  VipTable,
} from './types'

export interface EventFilterParams {
  q?: string
  area?: string
  category?: string
  genre?: string
  date?: 'tonight' | 'weekend' | 'week' | 'all'
  price?: 'free' | 'under1000' | 'paid' | 'all'
  age?: 'all' | '18' | '21'
  sort?: 'soonest' | 'popular' | 'price_asc'
  includePast?: boolean
  includePrivate?: boolean
  clubId?: string
  organizerId?: string
  limit?: number
  page?: number
}

/** Public event projection — NEVER selects venue_address or private_invite_code. */
const PUBLIC_EVENT_SELECT = `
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

/** Query public events with search, area, genre, category, date, price, and age filters. */
export async function discoverEvents(
  filters: EventFilterParams = {}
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

  if (!filters.includePrivate) {
    conditions.push(`e.is_private = false`)
  }

  if (filters.q?.trim()) {
    const p = addParam(`%${filters.q.trim()}%`)
    conditions.push(
      `(e.title ILIKE ${p} OR e.description ILIKE ${p} OR e.venue_name ILIKE ${p} OR e.area ILIKE ${p} OR COALESCE(c.name, '') ILIKE ${p})`
    )
  }

  if (filters.area && filters.area !== 'all') {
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

  if (filters.date === 'tonight') {
    conditions.push(
      `(e.starts_at AT TIME ZONE 'Asia/Kolkata')::date = (now() AT TIME ZONE 'Asia/Kolkata')::date`
    )
  } else if (filters.date === 'weekend') {
    conditions.push(
      `EXTRACT(DOW FROM (e.starts_at AT TIME ZONE 'Asia/Kolkata')) IN (5, 6, 0) AND e.starts_at <= now() + interval '7 days'`
    )
  } else if (filters.date === 'week') {
    conditions.push(`e.starts_at <= now() + interval '7 days'`)
  }

  if (filters.price === 'free') {
    conditions.push(
      `COALESCE((SELECT MIN(tt.price_paise) FROM ticket_tiers tt WHERE tt.event_id = e.id), 0) = 0`
    )
  } else if (filters.price === 'under1000') {
    conditions.push(
      `COALESCE((SELECT MIN(tt.price_paise) FROM ticket_tiers tt WHERE tt.event_id = e.id), 0) <= 100000`
    )
  } else if (filters.price === 'paid') {
    conditions.push(
      `COALESCE((SELECT MIN(tt.price_paise) FROM ticket_tiers tt WHERE tt.event_id = e.id), 0) > 0`
    )
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''

  const orderBy =
    filters.sort === 'popular'
      ? `ORDER BY sold_count DESC, interested_count DESC, e.starts_at ASC`
      : filters.sort === 'price_asc'
        ? `ORDER BY min_price_paise ASC, e.starts_at ASC`
        : `ORDER BY (e.featured_until IS NOT NULL AND e.featured_until > now()) DESC, e.starts_at ASC`

  const pageSize = Math.min(50, Math.max(1, filters.limit ?? 24))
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
    `${PUBLIC_EVENT_SELECT} ${whereClause} ${orderBy} LIMIT ${limitParam} OFFSET ${offsetParam}`,
    params
  )

  return {
    events,
    total: countRow?.total ?? events.length,
    page,
    pageSize,
  }
}

/** Fetch featured upcoming non-private events for the homepage spotlight. */
export async function getFeaturedEvents(limit = 6): Promise<EventCardData[]> {
  const { events } = await discoverEvents({ limit, sort: 'soonest' })
  return events
}

/**
 * Fetch event detail by ID or slug.
 * STRICT PRIVACY: never returns venue_address when is_private = true.
 * Callers must use getUnlockedPrivateAddress(eventId, userId) to reveal private venue addresses.
 */
export async function getEventBySlugOrId(
  slugOrId: string,
  options: { includeUnpublishedForUserId?: string } = {}
): Promise<EventDetail | null> {
  const db = await database()
  const row = await one<
    EventCardData & {
      gallery: string[]
      lat: number | null
      lng: number | null
      refund_deadline_hours: number
      commission_override_bps: number | null
      public_venue_address: string | null
    }
  >(
    db,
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
      e.gallery,
      e.starts_at,
      e.ends_at,
      e.venue_name,
      CASE WHEN e.is_private THEN NULL ELSE e.venue_address END AS public_venue_address,
      e.area,
      e.city,
      CASE WHEN e.is_private THEN NULL ELSE e.lat END AS lat,
      CASE WHEN e.is_private THEN NULL ELSE e.lng END AS lng,
      e.category,
      e.music_genres,
      e.tags,
      e.age_restriction,
      e.is_private,
      e.approval_required,
      e.max_capacity,
      e.status,
      e.refund_policy_bps,
      e.refund_deadline_hours,
      e.commission_override_bps,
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
    WHERE (e.id = $1 OR e.slug = $1)
      AND e.status <> 'removed'`,
    slugOrId
  )

  if (!row) return null

  if (row.status !== 'published' && row.status !== 'completed') {
    if (!options.includeUnpublishedForUserId) return null
    const canView = await isEventOrganizerOrStaff(
      db,
      row.id,
      options.includeUnpublishedForUserId
    )
    if (!canView) return null
  }

  const [tiers, vipTables] = await Promise.all([
    db.query<TicketTier>(
      `SELECT
        tt.id,
        tt.event_id,
        tt.name,
        tt.price_paise,
        tt.quantity,
        tt.sold_count,
        GREATEST(
          0,
          tt.quantity - tt.sold_count - COALESCE((
            SELECT SUM(o.quantity) FROM orders o
            WHERE o.tier_id = tt.id AND o.status IN ('creating', 'pending')
              AND (o.expires_at IS NULL OR o.expires_at > now())
          ), 0)
        )::int AS remaining,
        tt.max_per_order,
        tt.sales_starts_at,
        tt.sales_ends_at,
        tt.is_vip,
        tt.perks
      FROM ticket_tiers tt
      WHERE tt.event_id = $1
      ORDER BY tt.price_paise ASC`,
      [row.id]
    ),
    db.query<VipTable>(
      `SELECT
        vt.*,
        GREATEST(
          0,
          vt.slots - vt.booked_slots - COALESCE((
            SELECT COUNT(*) FROM orders o
            WHERE o.vip_table_id = vt.id AND o.status IN ('creating', 'pending')
              AND (o.expires_at IS NULL OR o.expires_at > now())
          ), 0)
        )::int AS remaining_slots
      FROM vip_tables vt
      WHERE vt.event_id = $1
      ORDER BY vt.min_spend_paise ASC`,
      [row.id]
    ),
  ])

  const { public_venue_address, ...rest } = row
  return {
    ...rest,
    venue_address: row.is_private ? null : public_venue_address,
    has_locked_address: row.is_private,
    tiers,
    vip_tables: vipTables,
  }
}

/**
 * Server-only authenticated query to unlock the exact street address of a private event.
 * Returns null unless userId is organizer/staff/admin OR holds an approved/confirmed order or valid ticket.
 */
export async function getUnlockedPrivateAddress(
  eventId: string,
  userId: string
): Promise<UnlockedAddress | null> {
  if (!userId) return null
  const db = await database()

  const isStaff = await isEventOrganizerOrStaff(db, eventId, userId)
  if (isStaff) {
    return (
      (await one<UnlockedAddress>(
        db,
        `SELECT venue_name, venue_address, area, city, lat, lng
         FROM events WHERE id = $1`,
        eventId
      )) ?? null
    )
  }

  const unlocked = await one<UnlockedAddress>(
    db,
    `SELECT e.venue_name, e.venue_address, e.area, e.city, e.lat, e.lng
     FROM events e
     WHERE e.id = $1
       AND (
         e.is_private = false
         OR EXISTS (
           SELECT 1 FROM orders o
           WHERE o.event_id = e.id AND o.user_id = $2
             AND o.status IN ('approved', 'confirmed')
         )
         OR EXISTS (
           SELECT 1 FROM tickets t
           JOIN orders o ON o.id = t.order_id
           WHERE t.event_id = e.id AND o.user_id = $2
             AND t.status IN ('valid', 'checked_in')
         )
       )`,
    eventId,
    userId
  )

  return unlocked ?? null
}

/** List Mumbai clubs with upcoming event counts, VIP table counts, and review stats. */
export async function listClubs(filters: {
  area?: string
  q?: string
  verifiedOnly?: boolean
} = {}): Promise<ClubCardData[]> {
  const db = await database()
  const conditions: string[] = []
  const params: unknown[] = []

  const addParam = (val: unknown) => {
    params.push(val)
    return `$${params.length}`
  }

  if (filters.verifiedOnly !== false) {
    conditions.push(`c.verification_status = 'verified'`)
  }
  if (filters.area && filters.area !== 'all') {
    const p = addParam(filters.area)
    conditions.push(`c.area = ${p}`)
  }
  if (filters.q?.trim()) {
    const p = addParam(`%${filters.q.trim()}%`)
    conditions.push(`(c.name ILIKE ${p} OR c.area ILIKE ${p} OR c.description ILIKE ${p})`)
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
  return db.query<ClubCardData>(
    `SELECT
      c.*,
      p.display_name AS owner_name,
      (
        SELECT COUNT(*)::int FROM events e
        WHERE e.club_id = c.id AND e.status = 'published' AND e.is_private = false
          AND COALESCE(e.ends_at, e.starts_at + interval '4 hours') > now()
      ) AS upcoming_events_count,
      (SELECT COUNT(*)::int FROM vip_tables vt WHERE vt.club_id = c.id) AS vip_tables_count,
      (SELECT ROUND(AVG(r.rating)::numeric, 1)::float FROM reviews r WHERE r.club_id = c.id) AS avg_rating,
      (SELECT ROUND(AVG(r.rating)::numeric, 1)::float FROM reviews r WHERE r.club_id = c.id) AS rating,
      (SELECT COUNT(*)::int FROM reviews r WHERE r.club_id = c.id) AS review_count
    FROM clubs c
    JOIN profiles p ON p.id = c.owner_id
    ${where}
    ORDER BY upcoming_events_count DESC, c.name ASC`,
    params
  )
}

/** Fetch full club profile, upcoming & past events, VIP tables, and reviews. */
export async function getClubBySlugOrId(slugOrId: string): Promise<{
  club: ClubCardData
  upcomingEvents: EventCardData[]
  pastEvents: EventCardData[]
  vipTables: VipTable[]
  reviews: Review[]
} | null> {
  const db = await database()
  const club = await one<ClubCardData>(
    db,
    `SELECT
      c.*,
      p.display_name AS owner_name,
      (
        SELECT COUNT(*)::int FROM events e
        WHERE e.club_id = c.id AND e.status = 'published' AND e.is_private = false
          AND COALESCE(e.ends_at, e.starts_at + interval '4 hours') > now()
      ) AS upcoming_events_count,
      (SELECT COUNT(*)::int FROM vip_tables vt WHERE vt.club_id = c.id) AS vip_tables_count,
      (SELECT ROUND(AVG(r.rating)::numeric, 1)::float FROM reviews r WHERE r.club_id = c.id) AS avg_rating,
      (SELECT ROUND(AVG(r.rating)::numeric, 1)::float FROM reviews r WHERE r.club_id = c.id) AS rating,
      (SELECT COUNT(*)::int FROM reviews r WHERE r.club_id = c.id) AS review_count
    FROM clubs c
    JOIN profiles p ON p.id = c.owner_id
    WHERE c.id = $1 OR c.slug = $1`,
    slugOrId
  )
  if (!club) return null

  const [upcomingRes, pastEvents, vipTables, reviews] = await Promise.all([
    discoverEvents({ clubId: club.id, limit: 20 }),
    db.query<EventCardData>(
      `${PUBLIC_EVENT_SELECT}
       WHERE e.club_id = $1 AND e.status IN ('published', 'completed') AND e.is_private = false
         AND COALESCE(e.ends_at, e.starts_at + interval '4 hours') <= now()
       ORDER BY e.starts_at DESC LIMIT 10`,
      [club.id]
    ),
    db.query<VipTable>(
      `SELECT vt.*, GREATEST(0, vt.slots - vt.booked_slots)::int AS remaining_slots
       FROM vip_tables vt WHERE vt.club_id = $1 ORDER BY vt.min_spend_paise ASC`,
      [club.id]
    ),
    db.query<Review>(
      `SELECT r.*, p.display_name AS reviewer_name, p.avatar AS reviewer_avatar
       FROM reviews r
       JOIN profiles p ON p.id = r.user_id
       WHERE r.club_id = $1
       ORDER BY r.created_at DESC LIMIT 20`,
      [club.id]
    ),
  ])

  return {
    club,
    upcomingEvents: upcomingRes.events,
    pastEvents,
    vipTables,
    reviews,
  }
}

/** Legacy compatibility exports (if any old module still imports them during transition). */
export const discover = async () => (await discoverEvents()).events
export const detail = async (id: string) => getEventBySlugOrId(id)
