import { database, one } from './db'
import type {
  Club,
  ClubStaff,
  DiscountCode,
  EventCategory,
  EventStatus,
  OrderStatus,
  Payout,
  Profile,
  Promoter,
  Referral,
  TicketStatus,
  TicketTier,
  VipTable,
} from './types'

export interface HostEventRow {
  id: string
  organizer_id: string
  club_id: string | null
  club_name: string | null
  title: string
  slug: string
  cover: string
  starts_at: string
  ends_at: string | null
  venue_name: string
  venue_address: string
  area: string
  city: string
  category: EventCategory
  music_genres: string[]
  tags: string[]
  age_restriction: 0 | 18 | 21
  is_private: boolean
  private_invite_code: string | null
  approval_required: boolean
  max_capacity: number
  status: EventStatus
  refund_policy_bps: number
  refund_deadline_hours: number
  commission_override_bps: number | null
  sold_count: number
  checked_in_count: number
  pending_approvals: number
  gross_paise: number
  platform_fee_paise: number
  gateway_fee_paise: number
  net_paise: number
}

export interface EventGuestOrderRow {
  order_id: string
  user_id: string
  attendee_name: string
  attendee_username: string | null
  attendee_instagram: string
  attendee_phone: string | null
  tier_id: string | null
  tier_name: string | null
  vip_table_id: string | null
  vip_table_name: string | null
  order_type: 'ticket' | 'vip_table' | 'subscription'
  status: OrderStatus
  quantity: number
  total_paise: number
  organizer_net_paise: number
  discount_code: string | null
  referral_code: string | null
  created_at: string
  paid_at: string | null
  ticket_count: number
  checked_in_count: number
}

export interface EventTicketRow {
  id: string
  order_id: string
  event_id: string
  tier_id: string | null
  tier_name: string | null
  attendee_name: string
  attendee_email: string | null
  attendee_phone: string | null
  qr_code: string
  status: TicketStatus
  checked_in_at: string | null
  checked_in_by: string | null
  created_at: string
}

export interface HostEventDetailData {
  event: HostEventRow & { description: string }
  tiers: TicketTier[]
  guests: EventGuestOrderRow[]
  tickets: EventTicketRow[]
  vipTables: VipTable[]
  promoters: Array<{
    id: string
    user_id: string
    display_name: string
    referral_code: string
    commission_bps: number
    tier: string
    status: string
    orders_count: number
    revenue_paise: number
    commission_paise: number
  }>
  staff: ClubStaff[]
  discountCodes: DiscountCode[]
}

export async function getHostOverviewData(userId: string) {
  const db = await database()

  const events = await db.query<HostEventRow>(
    `SELECT
      e.id, e.organizer_id, e.club_id, c.name AS club_name,
      e.title, e.slug, e.cover, e.starts_at, e.ends_at,
      e.venue_name, e.venue_address, e.area, e.city, e.category,
      e.music_genres, e.tags, e.age_restriction, e.is_private,
      e.private_invite_code, e.approval_required, e.max_capacity,
      e.status, e.refund_policy_bps, e.refund_deadline_hours,
      e.commission_override_bps,
      COALESCE((SELECT SUM(tt.sold_count) FROM ticket_tiers tt WHERE tt.event_id = e.id), 0)::int AS sold_count,
      (SELECT COUNT(*)::int FROM tickets t WHERE t.event_id = e.id AND t.status = 'checked_in') AS checked_in_count,
      (SELECT COUNT(*)::int FROM orders o WHERE o.event_id = e.id AND o.status = 'requested') AS pending_approvals,
      COALESCE((SELECT SUM(o.total_paise - o.gateway_fee_paise) FROM orders o WHERE o.event_id = e.id AND o.status = 'confirmed'), 0)::int AS gross_paise,
      COALESCE((SELECT SUM(o.platform_fee_paise) FROM orders o WHERE o.event_id = e.id AND o.status = 'confirmed'), 0)::int AS platform_fee_paise,
      COALESCE((SELECT SUM(o.gateway_fee_paise) FROM orders o WHERE o.event_id = e.id AND o.status = 'confirmed'), 0)::int AS gateway_fee_paise,
      COALESCE((SELECT SUM(o.organizer_net_paise) FROM orders o WHERE o.event_id = e.id AND o.status = 'confirmed'), 0)::int AS net_paise
    FROM events e
    LEFT JOIN clubs c ON c.id = e.club_id
    WHERE (e.organizer_id = $1 OR c.owner_id = $1)
      AND e.status <> 'removed'
    ORDER BY e.starts_at DESC`,
    [userId]
  )

  const pendingApprovalsList = await db.query<
    EventGuestOrderRow & { event_title: string; event_id: string }
  >(
    `SELECT
      o.id AS order_id, o.user_id, o.event_id, e.title AS event_title,
      p.display_name AS attendee_name, p.username AS attendee_username,
      p.instagram AS attendee_instagram, p.phone AS attendee_phone,
      o.tier_id, tt.name AS tier_name, o.vip_table_id, NULL::text AS vip_table_name,
      o.order_type, o.status, o.quantity, o.total_paise, o.organizer_net_paise,
      o.discount_code, o.referral_code, o.created_at, o.paid_at,
      0::int AS ticket_count, 0::int AS checked_in_count
    FROM orders o
    JOIN events e ON e.id = o.event_id
    LEFT JOIN clubs c ON c.id = e.club_id
    JOIN profiles p ON p.id = o.user_id
    LEFT JOIN ticket_tiers tt ON tt.id = o.tier_id
    WHERE (e.organizer_id = $1 OR c.owner_id = $1)
      AND o.status = 'requested'
    ORDER BY o.created_at ASC
    LIMIT 20`,
    [userId]
  )

  const subscription = await one<{
    id: string
    tier: string
    amount_paise: number
    status: string
    current_period_end: string
  }>(
    db,
    `SELECT id, entity_id AS tier, (metadata->>'amount_paise')::int AS amount_paise,
            'active' AS status, (created_at + interval '30 days')::text AS current_period_end
     FROM audit_logs
     WHERE actor_id = $1 AND action = 'host.subscribed'
     ORDER BY created_at DESC LIMIT 1`,
    userId
  ).catch(() => undefined)

  return {
    events,
    pendingApprovalsList,
    subscription: subscription ?? null,
  }
}

export async function getManagedEventDetail(
  eventId: string,
  userId: string,
  isAdmin = false
): Promise<HostEventDetailData | null> {
  const db = await database()
  const event = await one<HostEventRow & { description: string }>(
    db,
    `SELECT
      e.id, e.organizer_id, e.club_id, c.name AS club_name,
      e.title, e.slug, e.description, e.cover, e.starts_at, e.ends_at,
      e.venue_name, e.venue_address, e.area, e.city, e.category,
      e.music_genres, e.tags, e.age_restriction, e.is_private,
      e.private_invite_code, e.approval_required, e.max_capacity,
      e.status, e.refund_policy_bps, e.refund_deadline_hours,
      e.commission_override_bps,
      COALESCE((SELECT SUM(tt.sold_count) FROM ticket_tiers tt WHERE tt.event_id = e.id), 0)::int AS sold_count,
      (SELECT COUNT(*)::int FROM tickets t WHERE t.event_id = e.id AND t.status = 'checked_in') AS checked_in_count,
      (SELECT COUNT(*)::int FROM orders o WHERE o.event_id = e.id AND o.status = 'requested') AS pending_approvals,
      COALESCE((SELECT SUM(o.total_paise - o.gateway_fee_paise) FROM orders o WHERE o.event_id = e.id AND o.status = 'confirmed'), 0)::int AS gross_paise,
      COALESCE((SELECT SUM(o.platform_fee_paise) FROM orders o WHERE o.event_id = e.id AND o.status = 'confirmed'), 0)::int AS platform_fee_paise,
      COALESCE((SELECT SUM(o.gateway_fee_paise) FROM orders o WHERE o.event_id = e.id AND o.status = 'confirmed'), 0)::int AS gateway_fee_paise,
      COALESCE((SELECT SUM(o.organizer_net_paise) FROM orders o WHERE o.event_id = e.id AND o.status = 'confirmed'), 0)::int AS net_paise
    FROM events e
    LEFT JOIN clubs c ON c.id = e.club_id
    WHERE (e.id = $1 OR e.slug = $1) AND e.status <> 'removed'`,
    eventId
  )

  if (!event) return null

  if (!isAdmin && event.organizer_id !== userId) {
    const allowed = await one<{ ok: boolean }>(
      db,
      `SELECT EXISTS (
        SELECT 1 FROM clubs c
        LEFT JOIN club_staff cs ON cs.club_id = c.id AND cs.user_id = $2 AND cs.status = 'active'
        WHERE c.id = $1 AND (c.owner_id = $2 OR cs.id IS NOT NULL)
      ) AS ok`,
      event.club_id ?? '',
      userId
    )
    if (!allowed?.ok) return null
  }

  const [tiers, guests, tickets, vipTables, promoters, staff, discountCodes] = await Promise.all([
    db.query<TicketTier>(
      `SELECT
        tt.id, tt.event_id, tt.name, tt.price_paise, tt.quantity, tt.sold_count,
        GREATEST(0, tt.quantity - tt.sold_count)::int AS remaining,
        tt.max_per_order, tt.sales_starts_at, tt.sales_ends_at, tt.is_vip, tt.perks
       FROM ticket_tiers tt
       WHERE tt.event_id = $1
       ORDER BY tt.price_paise ASC`,
      [event.id]
    ),
    db.query<EventGuestOrderRow>(
      `SELECT
        o.id AS order_id, o.user_id,
        p.display_name AS attendee_name, p.username AS attendee_username,
        p.instagram AS attendee_instagram, p.phone AS attendee_phone,
        o.tier_id, tt.name AS tier_name,
        o.vip_table_id, vt.name AS vip_table_name,
        o.order_type, o.status, o.quantity, o.total_paise, o.organizer_net_paise,
        o.discount_code, o.referral_code, o.created_at, o.paid_at,
        (SELECT COUNT(*)::int FROM tickets t WHERE t.order_id = o.id) AS ticket_count,
        (SELECT COUNT(*)::int FROM tickets t WHERE t.order_id = o.id AND t.status = 'checked_in') AS checked_in_count
       FROM orders o
       JOIN profiles p ON p.id = o.user_id
       LEFT JOIN ticket_tiers tt ON tt.id = o.tier_id
       LEFT JOIN vip_tables vt ON vt.id = o.vip_table_id
       WHERE o.event_id = $1
       ORDER BY o.created_at DESC`,
      [event.id]
    ),
    db.query<EventTicketRow>(
      `SELECT
        t.id, t.order_id, t.event_id, t.tier_id, tt.name AS tier_name,
        t.attendee_name, t.attendee_email, t.attendee_phone,
        t.qr_code, t.status, t.checked_in_at, t.checked_in_by, t.created_at
       FROM tickets t
       LEFT JOIN ticket_tiers tt ON tt.id = t.tier_id
       WHERE t.event_id = $1
       ORDER BY t.checked_in_at DESC NULLS LAST, t.created_at DESC`,
      [event.id]
    ),
    db.query<VipTable>(
      `SELECT vt.*, GREATEST(0, vt.slots - vt.booked_slots)::int AS remaining_slots
       FROM vip_tables vt
       WHERE vt.event_id = $1 OR ($2::text IS NOT NULL AND vt.club_id = $2 AND vt.event_id IS NULL)
       ORDER BY vt.min_spend_paise ASC`,
      [event.id, event.club_id]
    ),
    db.query<{
      id: string
      user_id: string
      display_name: string
      referral_code: string
      commission_bps: number
      tier: string
      status: string
      orders_count: number
      revenue_paise: number
      commission_paise: number
    }>(
      `SELECT
        pr.id, pr.user_id, p.display_name, pr.referral_code, pr.commission_bps, pr.tier, pr.status,
        COUNT(DISTINCT r.order_id)::int AS orders_count,
        COALESCE(SUM(o.total_paise - o.gateway_fee_paise), 0)::int AS revenue_paise,
        COALESCE(SUM(r.commission_paise), 0)::int AS commission_paise
       FROM promoters pr
       JOIN profiles p ON p.id = pr.user_id
       LEFT JOIN referrals r ON r.promoter_id = pr.id AND r.event_id = $1
       LEFT JOIN orders o ON o.id = r.order_id AND o.status = 'confirmed'
       WHERE r.id IS NOT NULL OR pr.status = 'active'
       GROUP BY pr.id, p.display_name
       ORDER BY commission_paise DESC, pr.total_earned_paise DESC
       LIMIT 15`,
      [event.id]
    ),
    event.club_id
      ? db.query<ClubStaff>(
          `SELECT cs.*, p.display_name, p.username, p.avatar
           FROM club_staff cs
           LEFT JOIN profiles p ON p.id = cs.user_id
           WHERE cs.club_id = $1
           ORDER BY cs.created_at DESC`,
          [event.club_id]
        )
      : Promise.resolve([]),
    db.query<DiscountCode>(
      `SELECT * FROM discount_codes
       WHERE event_id = $1 OR ($2::text IS NOT NULL AND club_id = $2)
       ORDER BY created_at DESC`,
      [event.id, event.club_id]
    ),
  ])

  return {
    event,
    tiers,
    guests,
    tickets,
    vipTables,
    promoters,
    staff,
    discountCodes,
  }
}

export async function getClubWorkspaceData(userId: string, isAdmin = false) {
  const db = await database()

  const clubs = await db.query<Club>(
    isAdmin
      ? `SELECT * FROM clubs ORDER BY created_at ASC`
      : `SELECT DISTINCT c.*
         FROM clubs c
         LEFT JOIN club_staff cs ON cs.club_id = c.id AND cs.user_id = $1 AND cs.status = 'active'
         WHERE c.owner_id = $1 OR cs.id IS NOT NULL
         ORDER BY c.created_at ASC`,
    isAdmin ? [] : [userId]
  )

  const clubIds = clubs.map((c) => c.id)
  if (clubIds.length === 0) {
    return {
      clubs: [],
      events: [],
      vipRequests: [],
      staff: [],
      payouts: [],
      discountCodes: [],
      vipTables: [],
      analytics: {
        salesSeries: [] as Array<{ date: string; gross_inr: number; tickets: number }>,
        eventRevenue: [] as Array<{ name: string; revenue_inr: number; tickets: number }>,
        tierSplit: [] as Array<{ name: string; count: number; revenue_inr: number }>,
        funnel: { confirmed_tickets: 0, checked_in: 0 },
      },
    }
  }

  const [events, vipRequests, staff, payouts, discountCodes, vipTables, salesSeries, tierRows, funnelRow] =
    await Promise.all([
      db.query<HostEventRow>(
        `SELECT
          e.id, e.organizer_id, e.club_id, c.name AS club_name,
          e.title, e.slug, e.cover, e.starts_at, e.ends_at,
          e.venue_name, e.venue_address, e.area, e.city, e.category,
          e.music_genres, e.tags, e.age_restriction, e.is_private,
          e.private_invite_code, e.approval_required, e.max_capacity,
          e.status, e.refund_policy_bps, e.refund_deadline_hours,
          e.commission_override_bps,
          COALESCE((SELECT SUM(tt.sold_count) FROM ticket_tiers tt WHERE tt.event_id = e.id), 0)::int AS sold_count,
          (SELECT COUNT(*)::int FROM tickets t WHERE t.event_id = e.id AND t.status = 'checked_in') AS checked_in_count,
          (SELECT COUNT(*)::int FROM orders o WHERE o.event_id = e.id AND o.status = 'requested') AS pending_approvals,
          COALESCE((SELECT SUM(o.total_paise - o.gateway_fee_paise) FROM orders o WHERE o.event_id = e.id AND o.status = 'confirmed'), 0)::int AS gross_paise,
          COALESCE((SELECT SUM(o.platform_fee_paise) FROM orders o WHERE o.event_id = e.id AND o.status = 'confirmed'), 0)::int AS platform_fee_paise,
          COALESCE((SELECT SUM(o.gateway_fee_paise) FROM orders o WHERE o.event_id = e.id AND o.status = 'confirmed'), 0)::int AS gateway_fee_paise,
          COALESCE((SELECT SUM(o.organizer_net_paise) FROM orders o WHERE o.event_id = e.id AND o.status = 'confirmed'), 0)::int AS net_paise
        FROM events e
        JOIN clubs c ON c.id = e.club_id
        WHERE e.club_id = ANY($1) AND e.status <> 'removed'
        ORDER BY e.starts_at DESC`,
        [clubIds]
      ),
      db.query<{
        order_id: string
        event_id: string | null
        event_title: string | null
        club_id: string | null
        club_name: string | null
        vip_table_id: string | null
        table_name: string
        min_spend_paise: number
        deposit_paise: number
        max_guests: number
        guest_name: string
        guest_phone: string | null
        guest_instagram: string
        status: OrderStatus
        total_paise: number
        created_at: string
      }>(
        `SELECT
          o.id AS order_id, o.event_id, e.title AS event_title,
          o.club_id, c.name AS club_name, o.vip_table_id,
          COALESCE(vt.name, 'VIP Table') AS table_name,
          COALESCE(vt.min_spend_paise, o.unit_price_paise)::int AS min_spend_paise,
          COALESCE(vt.deposit_paise, o.unit_price_paise)::int AS deposit_paise,
          COALESCE(vt.max_guests, 6)::int AS max_guests,
          p.display_name AS guest_name, p.phone AS guest_phone, p.instagram AS guest_instagram,
          o.status, o.total_paise, o.created_at
         FROM orders o
         JOIN profiles p ON p.id = o.user_id
         LEFT JOIN vip_tables vt ON vt.id = o.vip_table_id
         LEFT JOIN events e ON e.id = o.event_id
         LEFT JOIN clubs c ON c.id = o.club_id
         WHERE o.order_type = 'vip_table' AND o.club_id = ANY($1)
         ORDER BY o.created_at DESC
         LIMIT 30`,
        [clubIds]
      ),
      db.query<ClubStaff & { club_name: string }>(
        `SELECT cs.*, c.name AS club_name, p.display_name, p.username, p.avatar
         FROM club_staff cs
         JOIN clubs c ON c.id = cs.club_id
         LEFT JOIN profiles p ON p.id = cs.user_id
         WHERE cs.club_id = ANY($1)
         ORDER BY cs.created_at DESC`,
        [clubIds]
      ),
      db.query<Payout & { club_name: string | null; event_title: string | null }>(
        `SELECT py.*, c.name AS club_name, e.title AS event_title
         FROM payouts py
         LEFT JOIN clubs c ON c.id = py.club_id
         LEFT JOIN orders o ON o.id = py.order_id
         LEFT JOIN events e ON e.id = o.event_id
         WHERE py.club_id = ANY($1) OR py.recipient_id = $2
         ORDER BY py.created_at DESC
         LIMIT 60`,
        [clubIds, userId]
      ),
      db.query<DiscountCode>(
        `SELECT * FROM discount_codes
         WHERE club_id = ANY($1)
            OR event_id IN (SELECT id FROM events WHERE club_id = ANY($1))
         ORDER BY created_at DESC`,
        [clubIds]
      ),
      db.query<VipTable & { club_name: string | null; event_title: string | null }>(
        `SELECT vt.*, c.name AS club_name, e.title AS event_title,
                GREATEST(0, vt.slots - vt.booked_slots)::int AS remaining_slots
         FROM vip_tables vt
         LEFT JOIN clubs c ON c.id = vt.club_id
         LEFT JOIN events e ON e.id = vt.event_id
         WHERE vt.club_id = ANY($1)
         ORDER BY vt.min_spend_paise ASC`,
        [clubIds]
      ),
      db.query<{ day: string; gross_inr: number; tickets: number }>(
        `SELECT
          to_char((o.created_at AT TIME ZONE 'Asia/Kolkata')::date, 'YYYY-MM-DD') AS day,
          ROUND(COALESCE(SUM(o.total_paise - o.gateway_fee_paise), 0) / 100.0)::int AS gross_inr,
          COALESCE(SUM(o.quantity), 0)::int AS tickets
         FROM orders o
         WHERE o.club_id = ANY($1) AND o.status = 'confirmed'
         GROUP BY (o.created_at AT TIME ZONE 'Asia/Kolkata')::date
         ORDER BY day ASC`,
        [clubIds]
      ),
      db.query<{ name: string; count: number; revenue_inr: number }>(
        `SELECT
          CASE
            WHEN o.order_type = 'vip_table' THEN 'VIP Table'
            WHEN tt.is_vip THEN 'VIP Pass'
            WHEN tt.name ILIKE '%early%' THEN 'Early Bird'
            ELSE 'Regular'
          END AS name,
          COALESCE(SUM(o.quantity), 0)::int AS count,
          ROUND(COALESCE(SUM(o.total_paise - o.gateway_fee_paise), 0) / 100.0)::int AS revenue_inr
         FROM orders o
         LEFT JOIN ticket_tiers tt ON tt.id = o.tier_id
         WHERE o.club_id = ANY($1) AND o.status = 'confirmed' AND o.order_type IN ('ticket', 'vip_table')
         GROUP BY 1
         ORDER BY revenue_inr DESC`,
        [clubIds]
      ),
      one<{ confirmed_tickets: number; checked_in: number }>(
        db,
        `SELECT
          COUNT(*) FILTER (WHERE t.status IN ('valid', 'checked_in'))::int AS confirmed_tickets,
          COUNT(*) FILTER (WHERE t.status = 'checked_in')::int AS checked_in
         FROM tickets t
         JOIN events e ON e.id = t.event_id
         WHERE e.club_id = ANY($1)`,
        clubIds
      ),
    ])

  const eventRevenue = events.slice(0, 8).map((ev) => ({
    name: ev.title.length > 20 ? `${ev.title.slice(0, 18)}…` : ev.title,
    revenue_inr: Math.round(ev.gross_paise / 100),
    tickets: ev.sold_count,
  }))

  return {
    clubs,
    events,
    vipRequests,
    staff,
    payouts,
    discountCodes,
    vipTables,
    analytics: {
      salesSeries: salesSeries.map((s) => ({
        date: s.day,
        gross_inr: s.gross_inr,
        tickets: s.tickets,
      })),
      eventRevenue,
      tierSplit: tierRows,
      funnel: funnelRow ?? { confirmed_tickets: 0, checked_in: 0 },
    },
  }
}

export async function getPromoterDashboardData(userId: string) {
  const db = await database()
  const promoter = await one<Promoter>(
    db,
    'SELECT * FROM promoters WHERE user_id = $1',
    userId
  )

  const activeClubs = await db.query<{ id: string; name: string; area: string }>(
    `SELECT id, name, area FROM clubs WHERE verification_status = 'verified' ORDER BY name ASC`
  )
  const upcomingEvents = await db.query<{
    id: string
    title: string
    slug: string
    area: string
    starts_at: string
    club_name: string | null
  }>(
    `SELECT e.id, e.title, e.slug, e.area, e.starts_at, c.name AS club_name
     FROM events e
     LEFT JOIN clubs c ON c.id = e.club_id
     WHERE e.status = 'published' AND e.is_private = false
       AND COALESCE(e.ends_at, e.starts_at + interval '4 hours') > now()
     ORDER BY e.starts_at ASC
     LIMIT 15`
  )

  if (!promoter) {
    return {
      promoter: null,
      referrals: [],
      eventBreakdown: [],
      payouts: [],
      activeClubs,
      upcomingEvents,
    }
  }

  const [referrals, eventBreakdown, payouts] = await Promise.all([
    db.query<
      Referral & {
        event_title: string
        event_slug: string
        buyer_name: string
        order_total_paise: number
        quantity: number
      }
    >(
      `SELECT
        r.*, e.title AS event_title, e.slug AS event_slug,
        p.display_name AS buyer_name, o.total_paise AS order_total_paise, o.quantity
       FROM referrals r
       JOIN events e ON e.id = r.event_id
       JOIN orders o ON o.id = r.order_id
       JOIN profiles p ON p.id = o.user_id
       WHERE r.promoter_id = $1
       ORDER BY r.created_at DESC`,
      [promoter.id]
    ),
    db.query<{
      event_id: string
      event_title: string
      starts_at: string
      orders_count: number
      tickets_sold: number
      gross_paise: number
      commission_paise: number
    }>(
      `SELECT
        e.id AS event_id, e.title AS event_title, e.starts_at,
        COUNT(r.id)::int AS orders_count,
        COALESCE(SUM(o.quantity), 0)::int AS tickets_sold,
        COALESCE(SUM(o.total_paise - o.gateway_fee_paise), 0)::int AS gross_paise,
        COALESCE(SUM(r.commission_paise), 0)::int AS commission_paise
       FROM referrals r
       JOIN events e ON e.id = r.event_id
       JOIN orders o ON o.id = r.order_id
       WHERE r.promoter_id = $1 AND r.status <> 'voided'
       GROUP BY e.id, e.title, e.starts_at
       ORDER BY commission_paise DESC`,
      [promoter.id]
    ),
    db.query<Payout>(
      `SELECT * FROM payouts
       WHERE recipient_id = $1 AND recipient_type = 'promoter'
       ORDER BY created_at DESC`,
      [userId]
    ),
  ])

  return {
    promoter,
    referrals,
    eventBreakdown,
    payouts,
    activeClubs,
    upcomingEvents,
  }
}

export async function getUserProfileSafe(userId: string): Promise<Profile | null> {
  const db = await database()
  return (await one<Profile>(db, 'SELECT * FROM profiles WHERE id = $1', userId)) ?? null
}
