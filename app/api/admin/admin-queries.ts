import { one, type DB } from '@/lib/db'
import { getPlatformConfig } from '@/lib/payments'
import type {
  AdminAuditRow,
  AdminClubRow,
  AdminDailySeriesPoint,
  AdminEventRow,
  AdminFinancePayload,
  AdminHostRow,
  AdminOrderRow,
  AdminOverviewPayload,
  AdminOverviewStats,
  AdminPayoutRow,
  AdminQueueCounts,
  AdminReportRow,
  AdminRevenueMixPoint,
  AdminUserRow,
} from '@/components/admin/admin-types'
import type { PlatformConfig } from '@/lib/types'

export async function getAdminQueueCounts(db: DB): Promise<AdminQueueCounts> {
  const row = await one<{
    pending_clubs: number
    pending_hosts: number
    open_reports: number
    pending_payouts: number
  }>(
    db,
    `SELECT
      (SELECT COUNT(*)::int FROM clubs WHERE verification_status = 'pending') AS pending_clubs,
      (SELECT COUNT(*)::int FROM profiles WHERE role = 'host' AND verification_status = 'pending') AS pending_hosts,
      (SELECT COUNT(*)::int FROM reports WHERE status IN ('open', 'investigating')) AS open_reports,
      (SELECT COUNT(*)::int FROM payouts WHERE status IN ('on_hold', 'pending')) AS pending_payouts`
  )
  return {
    pendingClubs: row?.pending_clubs ?? 0,
    pendingHosts: row?.pending_hosts ?? 0,
    openReports: row?.open_reports ?? 0,
    pendingPayouts: row?.pending_payouts ?? 0,
  }
}

export async function getAdminOverviewStats(db: DB): Promise<AdminOverviewStats> {
  const row = await one<{
    total_gmv_paise: number
    platform_revenue_paise: number
    gateway_passthrough_paise: number
    subscription_mrr_paise: number
    total_tickets_sold: number
    total_users: number
    total_clubs: number
    published_events: number
    pending_verifications: number
    open_reports: number
    pending_payouts_count: number
    pending_payouts_paise: number
  }>(
    db,
    `SELECT
      COALESCE((
        SELECT SUM(total_paise - gateway_fee_paise)
        FROM orders
        WHERE status = 'confirmed' AND order_type IN ('ticket', 'vip_table')
      ), 0)::int AS total_gmv_paise,
      COALESCE((
        SELECT SUM(platform_fee_paise)
        FROM orders
        WHERE status = 'confirmed'
      ), 0)::int AS platform_revenue_paise,
      COALESCE((
        SELECT SUM(gateway_fee_paise)
        FROM orders
        WHERE status = 'confirmed'
      ), 0)::int AS gateway_passthrough_paise,
      COALESCE((
        SELECT SUM(monthly_fee_paise)
        FROM clubs
        WHERE subscription_status = 'active'
      ), 0)::int AS subscription_mrr_paise,
      COALESCE((
        SELECT SUM(quantity)
        FROM orders
        WHERE status = 'confirmed' AND order_type = 'ticket'
      ), 0)::int AS total_tickets_sold,
      (SELECT COUNT(*)::int FROM profiles) AS total_users,
      (SELECT COUNT(*)::int FROM clubs) AS total_clubs,
      (SELECT COUNT(*)::int FROM events WHERE status = 'published') AS published_events,
      (
        (SELECT COUNT(*)::int FROM clubs WHERE verification_status = 'pending')
        + (SELECT COUNT(*)::int FROM profiles WHERE role = 'host' AND verification_status = 'pending')
      )::int AS pending_verifications,
      (SELECT COUNT(*)::int FROM reports WHERE status IN ('open', 'investigating')) AS open_reports,
      (SELECT COUNT(*)::int FROM payouts WHERE status IN ('on_hold', 'pending')) AS pending_payouts_count,
      COALESCE((SELECT SUM(amount_paise) FROM payouts WHERE status IN ('on_hold', 'pending')), 0)::int AS pending_payouts_paise`
  )

  return {
    totalGmvPaise: row?.total_gmv_paise ?? 0,
    platformRevenuePaise: row?.platform_revenue_paise ?? 0,
    subscriptionMrrPaise: row?.subscription_mrr_paise ?? 0,
    gatewayPassThroughPaise: row?.gateway_passthrough_paise ?? 0,
    totalTicketsSold: row?.total_tickets_sold ?? 0,
    totalUsers: row?.total_users ?? 0,
    totalClubs: row?.total_clubs ?? 0,
    publishedEvents: row?.published_events ?? 0,
    pendingVerifications: row?.pending_verifications ?? 0,
    openReports: row?.open_reports ?? 0,
    pendingPayoutsCount: row?.pending_payouts_count ?? 0,
    pendingPayoutsPaise: row?.pending_payouts_paise ?? 0,
  }
}

export async function getAdminDailySeries(db: DB, days = 14): Promise<AdminDailySeriesPoint[]> {
  const rows = await db.query<{
    day: string
    label: string
    gmv_paise: number
    tickets: number
    revenue_paise: number
  }>(
    `WITH calendar AS (
      SELECT generate_series(
        (CURRENT_DATE - ($1::int - 1) * interval '1 day')::date,
        CURRENT_DATE,
        interval '1 day'
      )::date AS d
    )
    SELECT
      to_char(c.d, 'YYYY-MM-DD') AS day,
      to_char(c.d, 'Mon DD') AS label,
      COALESCE(SUM(o.total_paise - o.gateway_fee_paise) FILTER (WHERE o.status = 'confirmed'), 0)::int AS gmv_paise,
      COALESCE(SUM(o.quantity) FILTER (WHERE o.status = 'confirmed' AND o.order_type = 'ticket'), 0)::int AS tickets,
      COALESCE(SUM(o.platform_fee_paise) FILTER (WHERE o.status = 'confirmed'), 0)::int AS revenue_paise
    FROM calendar c
    LEFT JOIN orders o
      ON (COALESCE(o.paid_at, o.created_at) AT TIME ZONE 'Asia/Kolkata')::date = c.d
    GROUP BY c.d
    ORDER BY c.d ASC`,
    [days]
  )

  return rows.map((r) => ({
    date: r.day,
    label: r.label,
    gmvInr: Math.round(r.gmv_paise / 100),
    tickets: r.tickets,
    revenueInr: Math.round(r.revenue_paise / 100),
  }))
}

export async function getAdminRevenueMix(db: DB): Promise<AdminRevenueMixPoint[]> {
  const rows = await db.query<{
    order_type: string
    amount_paise: number
    orders_count: number
  }>(
    `SELECT
      order_type,
      COALESCE(SUM(platform_fee_paise), 0)::int AS amount_paise,
      COUNT(*)::int AS orders_count
     FROM orders
     WHERE status = 'confirmed'
     GROUP BY order_type`
  )

  const mrrRow = await one<{ mrr_paise: number; clubs_count: number }>(
    db,
    `SELECT
      COALESCE(SUM(monthly_fee_paise), 0)::int AS mrr_paise,
      COUNT(*)::int AS clubs_count
     FROM clubs
     WHERE subscription_status = 'active'`
  )

  const map = new Map(rows.map((r) => [r.order_type, r]))
  const ticketRow = map.get('ticket')
  const vipRow = map.get('vip_table')

  return [
    {
      source: 'Ticket Commissions',
      amountPaise: ticketRow?.amount_paise ?? 0,
      amountInr: Math.round((ticketRow?.amount_paise ?? 0) / 100),
      ordersCount: ticketRow?.orders_count ?? 0,
    },
    {
      source: 'VIP Table Commissions',
      amountPaise: vipRow?.amount_paise ?? 0,
      amountInr: Math.round((vipRow?.amount_paise ?? 0) / 100),
      ordersCount: vipRow?.orders_count ?? 0,
    },
    {
      source: 'Club SaaS MRR',
      amountPaise: mrrRow?.mrr_paise ?? 0,
      amountInr: Math.round((mrrRow?.mrr_paise ?? 0) / 100),
      ordersCount: mrrRow?.clubs_count ?? 0,
    },
  ]
}

export async function getAdminAuditLogs(db: DB, limit = 50): Promise<AdminAuditRow[]> {
  const rows = await db.query<AdminAuditRow>(
    `SELECT
      a.id,
      a.actor_id,
      a.action,
      a.entity_type,
      a.entity_id,
      a.metadata,
      a.created_at,
      p.display_name AS actor_name,
      p.role AS actor_role
     FROM audit_logs a
     LEFT JOIN profiles p ON p.id = a.actor_id
     ORDER BY a.created_at DESC, a.id DESC
     LIMIT $1`,
    [limit]
  )
  return rows.map((r) => ({ ...r, source: 'audit' as const }))
}

export async function getAdminOverviewActivity(db: DB): Promise<AdminAuditRow[]> {
  const audits = await getAdminAuditLogs(db, 20)
  if (audits.length >= 15) return audits

  // Supplement with authentic platform ledger events from seeded orders/check-ins so Overview shows 15+ real rows
  const ledgerRows = await db.query<{
    synthetic_id: number
    actor_id: string | null
    actor_name: string | null
    actor_role: string | null
    action: string
    entity_type: string
    entity_id: string
    metadata: Record<string, unknown>
    created_at: string
  }>(
    `(
      SELECT
        (10000 + ROW_NUMBER() OVER (ORDER BY o.created_at DESC))::int AS synthetic_id,
        o.user_id AS actor_id,
        p.display_name AS actor_name,
        p.role AS actor_role,
        CASE WHEN o.order_type = 'vip_table' THEN 'vip_table.confirmed' ELSE 'order.confirmed' END AS action,
        'order' AS entity_type,
        o.id AS entity_id,
        jsonb_build_object('total_paise', o.total_paise, 'event_id', o.event_id) AS metadata,
        COALESCE(o.paid_at, o.created_at) AS created_at
      FROM orders o
      JOIN profiles p ON p.id = o.user_id
      WHERE o.status = 'confirmed'
      ORDER BY COALESCE(o.paid_at, o.created_at) DESC
      LIMIT 12
    )
    UNION ALL
    (
      SELECT
        (20000 + ROW_NUMBER() OVER (ORDER BY t.checked_in_at DESC))::int AS synthetic_id,
        t.checked_in_by AS actor_id,
        p.display_name AS actor_name,
        p.role AS actor_role,
        'ticket.checked_in' AS action,
        'ticket' AS entity_type,
        t.id AS entity_id,
        jsonb_build_object('event_id', t.event_id, 'attendee', t.attendee_name) AS metadata,
        t.checked_in_at AS created_at
      FROM tickets t
      LEFT JOIN profiles p ON p.id = t.checked_in_by
      WHERE t.status = 'checked_in' AND t.checked_in_at IS NOT NULL
      ORDER BY t.checked_in_at DESC
      LIMIT 6
    )`
  )

  const combined: AdminAuditRow[] = [
    ...audits,
    ...ledgerRows.map((r) => ({
      id: r.synthetic_id,
      actor_id: r.actor_id,
      actor_name: r.actor_name,
      actor_role: r.actor_role,
      action: r.action,
      entity_type: r.entity_type,
      entity_id: r.entity_id,
      metadata: r.metadata,
      created_at: r.created_at,
      source: 'ledger' as const,
    })),
  ]

  combined.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
  return combined.slice(0, 20)
}

export async function getAdminUsers(
  db: DB,
  filters: { q?: string; role?: string; status?: string; page?: number; limit?: number } = {}
): Promise<{ users: AdminUserRow[]; total: number; page: number; pageSize: number }> {
  const conditions: string[] = []
  const params: unknown[] = []
  const addParam = (val: unknown) => {
    params.push(val)
    return `$${params.length}`
  }

  if (filters.q?.trim()) {
    const p = addParam(`%${filters.q.trim()}%`)
    conditions.push(
      `(p.display_name ILIKE ${p} OR COALESCE(p.username, '') ILIKE ${p} OR COALESCE(p.phone, '') ILIKE ${p} OR p.id ILIKE ${p})`
    )
  }
  if (filters.role && filters.role !== 'all') {
    const p = addParam(filters.role)
    conditions.push(`p.role = ${p}`)
  }
  if (filters.status === 'suspended') {
    conditions.push(`p.suspended = true`)
  } else if (filters.status === 'verified') {
    conditions.push(`p.is_verified = true AND p.suspended = false`)
  } else if (filters.status === 'pending') {
    conditions.push(`p.verification_status = 'pending'`)
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
  const pageSize = Math.min(100, Math.max(10, filters.limit ?? 20))
  const page = Math.max(1, filters.page ?? 1)
  const offset = (page - 1) * pageSize

  const countRow = await one<{ total: number }>(
    db,
    `SELECT COUNT(*)::int AS total FROM profiles p ${whereClause}`,
    ...params
  )

  const limitParam = addParam(pageSize)
  const offsetParam = addParam(offset)

  const users = await db.query<AdminUserRow>(
    `SELECT
      p.id,
      p.role,
      p.username,
      p.display_name,
      p.avatar,
      p.phone,
      p.city,
      p.instagram,
      p.is_verified,
      p.verification_status,
      p.suspended,
      p.razorpay_account_id,
      p.created_at,
      (SELECT COUNT(*)::int FROM events e WHERE e.organizer_id = p.id) AS events_count,
      (SELECT COUNT(*)::int FROM orders o WHERE o.user_id = p.id AND o.status = 'confirmed') AS orders_count
     FROM profiles p
     ${whereClause}
     ORDER BY
       CASE WHEN p.verification_status = 'pending' THEN 0 ELSE 1 END,
       p.created_at DESC,
       p.display_name ASC
     LIMIT ${limitParam} OFFSET ${offsetParam}`,
    params
  )

  return {
    users,
    total: countRow?.total ?? users.length,
    page,
    pageSize,
  }
}

export async function getAdminClubs(db: DB): Promise<AdminClubRow[]> {
  return db.query<AdminClubRow>(
    `SELECT
      c.id,
      c.owner_id,
      p.display_name AS owner_name,
      p.is_verified AS owner_verified,
      c.name,
      c.slug,
      c.area,
      c.city,
      c.address,
      c.verification_status,
      c.subscription_tier,
      c.subscription_status,
      c.commission_bps,
      c.monthly_fee_paise,
      (SELECT COUNT(*)::int FROM events e WHERE e.club_id = c.id) AS events_count,
      COALESCE((
        SELECT SUM(o.total_paise - o.gateway_fee_paise)
        FROM orders o
        WHERE o.club_id = c.id AND o.status = 'confirmed' AND o.order_type IN ('ticket', 'vip_table')
      ), 0)::int AS gmv_paise,
      c.created_at
     FROM clubs c
     JOIN profiles p ON p.id = c.owner_id
     ORDER BY
       CASE WHEN c.verification_status = 'pending' THEN 0 ELSE 1 END,
       c.name ASC`
  )
}

export async function getAdminHosts(db: DB): Promise<AdminHostRow[]> {
  return db.query<AdminHostRow>(
    `SELECT
      p.id,
      p.display_name,
      p.username,
      COALESCE((SELECT e.area FROM events e WHERE e.organizer_id = p.id ORDER BY e.created_at DESC LIMIT 1), p.city) AS area,
      p.city,
      p.instagram,
      p.phone,
      p.is_verified,
      p.verification_status,
      p.suspended,
      p.razorpay_account_id,
      (SELECT COUNT(*)::int FROM events e WHERE e.organizer_id = p.id) AS events_count,
      COALESCE((
        SELECT SUM(tt.sold_count)
        FROM ticket_tiers tt
        JOIN events e ON e.id = tt.event_id
        WHERE e.organizer_id = p.id
      ), 0)::int AS tickets_sold,
      p.created_at
     FROM profiles p
     WHERE p.role = 'host'
     ORDER BY
       CASE WHEN p.verification_status = 'pending' THEN 0 ELSE 1 END,
       p.display_name ASC`
  )
}

export async function getAdminEvents(db: DB): Promise<AdminEventRow[]> {
  return db.query<AdminEventRow>(
    `SELECT
      e.id,
      e.title,
      e.slug,
      e.organizer_id,
      p.display_name AS organizer_name,
      e.club_id,
      c.name AS club_name,
      e.category,
      e.area,
      e.city,
      e.starts_at,
      e.max_capacity,
      COALESCE((SELECT SUM(tt.sold_count) FROM ticket_tiers tt WHERE tt.event_id = e.id), 0)::int AS sold_count,
      e.is_private,
      e.approval_required,
      e.status,
      e.commission_override_bps,
      e.featured_until,
      COALESCE((
        SELECT SUM(o.total_paise - o.gateway_fee_paise)
        FROM orders o
        WHERE o.event_id = e.id AND o.status = 'confirmed'
      ), 0)::int AS gmv_paise,
      e.created_at
     FROM events e
     JOIN profiles p ON p.id = e.organizer_id
     LEFT JOIN clubs c ON c.id = e.club_id
     ORDER BY e.starts_at DESC`
  )
}

export async function getAdminPayouts(db: DB): Promise<AdminPayoutRow[]> {
  return db.query<AdminPayoutRow>(
    `SELECT
      py.id,
      py.order_id,
      py.recipient_id,
      p.display_name AS recipient_name,
      py.club_id,
      c.name AS club_name,
      py.recipient_type,
      py.amount_paise,
      py.status,
      py.hold_until,
      py.transfer_id,
      py.created_at
     FROM payouts py
     JOIN profiles p ON p.id = py.recipient_id
     LEFT JOIN clubs c ON c.id = py.club_id
     ORDER BY
       CASE py.status WHEN 'on_hold' THEN 0 WHEN 'pending' THEN 1 WHEN 'failed' THEN 2 ELSE 3 END,
       py.created_at DESC`
  )
}

export async function getAdminOrders(db: DB, limit = 50): Promise<AdminOrderRow[]> {
  return db.query<AdminOrderRow>(
    `SELECT
      o.id,
      o.user_id,
      p.display_name AS buyer_name,
      o.event_id,
      e.title AS event_title,
      o.club_id,
      c.name AS club_name,
      o.order_type,
      o.status,
      o.quantity,
      o.total_paise,
      o.platform_fee_paise,
      o.gateway_fee_paise,
      o.organizer_net_paise,
      o.gateway_payment_id,
      o.paid_at,
      o.created_at
     FROM orders o
     JOIN profiles p ON p.id = o.user_id
     LEFT JOIN events e ON e.id = o.event_id
     LEFT JOIN clubs c ON c.id = o.club_id
     ORDER BY o.created_at DESC
     LIMIT $1`,
    [limit]
  )
}

export async function getAdminReports(db: DB): Promise<AdminReportRow[]> {
  return db.query<AdminReportRow>(
    `SELECT
      r.id,
      r.reporter_id,
      rp.display_name AS reporter_name,
      r.event_id,
      e.title AS event_title,
      e.slug AS event_slug,
      e.status AS event_status,
      r.club_id,
      c.name AS club_name,
      r.target_user_id,
      tu.display_name AS target_user_name,
      r.resolved_by,
      res.display_name AS resolver_name,
      r.reason,
      r.details,
      r.status,
      r.created_at
     FROM reports r
     JOIN profiles rp ON rp.id = r.reporter_id
     LEFT JOIN events e ON e.id = r.event_id
     LEFT JOIN clubs c ON c.id = r.club_id
     LEFT JOIN profiles tu ON tu.id = r.target_user_id
     LEFT JOIN profiles res ON res.id = r.resolved_by
     ORDER BY
       CASE r.status WHEN 'open' THEN 0 WHEN 'investigating' THEN 1 ELSE 2 END,
       r.created_at DESC`
  )
}

export async function getAdminOverviewPayload(db: DB): Promise<AdminOverviewPayload> {
  const [
    stats,
    queues,
    dailySeries,
    revenueMix,
    clubs,
    hosts,
    reports,
    payouts,
    recentActivity,
  ] = await Promise.all([
    getAdminOverviewStats(db),
    getAdminQueueCounts(db),
    getAdminDailySeries(db, 14),
    getAdminRevenueMix(db),
    getAdminClubs(db),
    getAdminHosts(db),
    getAdminReports(db),
    getAdminPayouts(db),
    getAdminOverviewActivity(db),
  ])

  return {
    stats,
    queues,
    dailySeries,
    revenueMix,
    pendingClubs: clubs.filter((c) => c.verification_status === 'pending').slice(0, 5),
    pendingHosts: hosts.filter((h) => h.verification_status === 'pending').slice(0, 5),
    openReports: reports.filter((r) => r.status === 'open' || r.status === 'investigating').slice(0, 5),
    pendingPayouts: payouts.filter((p) => p.status === 'on_hold' || p.status === 'pending').slice(0, 5),
    recentActivity,
  }
}

export async function getAdminFinancePayload(db: DB): Promise<AdminFinancePayload> {
  const [stats, queues, revenueMix, payouts, orders, config] = await Promise.all([
    getAdminOverviewStats(db),
    getAdminQueueCounts(db),
    getAdminRevenueMix(db),
    getAdminPayouts(db),
    getAdminOrders(db, 60),
    getPlatformConfig(db),
  ])

  return {
    stats,
    queues,
    revenueMix,
    payouts,
    orders,
    config,
  }
}

export async function getAdminSettingsConfig(db: DB): Promise<PlatformConfig> {
  return getPlatformConfig(db)
}
