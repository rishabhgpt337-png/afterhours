import { type DB, one } from './db'
import type { Order } from './types'

import { normalizeSource, type AttributionSource } from './checkout-source'
export { normalizeSource } from './checkout-source'

/** A coarse, explicitly tagged checkout link; not verified off-platform causation. */
export function checkoutSourceFromReferer(referer: string | null, requestUrl: string): AttributionSource {
  if (!referer) return 'unknown'
  try {
    const url = new URL(referer)
    if (url.origin !== new URL(requestUrl).origin) return 'unknown'
    if (!/^\/events\/[^/]+\/checkout\/?$/.test(url.pathname)) return 'unknown'
    return normalizeSource(url.searchParams.get('source'))
  } catch {
    return 'unknown'
  }
}

export async function recordCheckoutSource(db: DB, order: Order, userId: string, source: AttributionSource) {
  // The user/order are derived from the authenticated, server-created checkout.
  await db.query(
    `INSERT INTO checkout_attribution (order_id, source)
     SELECT id, $2 FROM orders WHERE id = $1 AND user_id = $3
     ON CONFLICT (order_id) DO NOTHING`,
    [order.id, source, userId]
  )
}

export interface HostEventOption { id: string; title: string; status: string }
export interface HostMetrics {
  orders: number; buyers: number; gross_paise: number; organizer_net_paise: number;
  ticket_quantity: number; checkins: number; pending_count: number; pending_paise: number;
  expired_count: number; expired_paise: number;
}
export interface SourceMetric { source: string; orders: number; gross_paise: number }
export interface PromoterMetric { referral_code: string; orders: number; gross_paise: number; commission_paise: number }
export interface EventMetric { id: string; title: string; orders: number; gross_paise: number; checkins: number }

const emptyMetrics: HostMetrics = {
  orders: 0, buyers: 0, gross_paise: 0, organizer_net_paise: 0, ticket_quantity: 0,
  checkins: 0, pending_count: 0, pending_paise: 0, expired_count: 0, expired_paise: 0,
}

/** Only the organizer or actual club owner can see the orders of their events. */
export async function getHostAnalytics(db: DB, ownerId: string, eventId: string | null = null) {
  const events = await db.query<HostEventOption>(
    `SELECT e.id, e.title, e.status FROM events e
      LEFT JOIN clubs c ON c.id=e.club_id
      JOIN profiles p ON p.id=$1 AND NOT p.suspended AND p.role IN ('host','club_owner','admin')
      WHERE e.organizer_id=$1 OR c.owner_id=$1
      ORDER BY e.starts_at DESC`, [ownerId]
  )
  // Explicit inaccessible event returns null rather than silently falling back to other events.
  if (eventId && !events.some((e) => e.id === eventId)) return null
  const owned = `WITH owned AS (
    SELECT e.id, e.title, e.starts_at, e.status FROM events e
    LEFT JOIN clubs c ON c.id=e.club_id
    JOIN profiles p ON p.id=$1 AND NOT p.suspended AND p.role IN ('host','club_owner','admin')
    WHERE (e.organizer_id=$1 OR c.owner_id=$1) AND ($2::text IS NULL OR e.id=$2)
  ), scoped AS (
    SELECT o.*, e.title AS event_title, e.starts_at AS starts_at, e.status AS event_status
    FROM orders o JOIN owned e ON e.id=o.event_id WHERE o.order_type IN ('ticket','vip_table') AND o.id NOT LIKE 'ord-trf-%'
  )`
  const params = [ownerId, eventId]
  const metrics = (await one<HostMetrics>(db, owned + `
    SELECT
      count(*) FILTER (WHERE status='confirmed')::int AS orders,
      count(DISTINCT user_id) FILTER (WHERE status='confirmed')::int AS buyers,
      COALESCE(sum(total_paise) FILTER (WHERE status='confirmed'), 0)::double precision AS gross_paise,
      COALESCE(sum(organizer_net_paise) FILTER (WHERE status='confirmed'), 0)::double precision AS organizer_net_paise,
      COALESCE(sum(quantity) FILTER (WHERE status='confirmed' AND order_type='ticket'), 0)::double precision AS ticket_quantity,
      (SELECT count(*)::int FROM tickets t JOIN orders so ON so.id=t.order_id JOIN owned oe ON oe.id=so.event_id
       WHERE t.event_id=so.event_id AND t.status='checked_in' AND so.status='confirmed') AS checkins,
      count(*) FILTER (WHERE status='pending' AND expires_at>now()
        AND starts_at>now() AND event_status='published')::int AS pending_count,
      COALESCE(sum(total_paise) FILTER (WHERE status='pending' AND expires_at>now()
        AND starts_at>now() AND event_status='published'),0)::double precision AS pending_paise,
      count(*) FILTER (WHERE status='expired' OR (status='pending' AND expires_at<=now()))::int AS expired_count,
      COALESCE(sum(total_paise) FILTER (WHERE status='expired' OR (status='pending' AND expires_at<=now())),0)::double precision AS expired_paise
    FROM scoped`, ...params)) ?? emptyMetrics
  const sources = await db.query<SourceMetric>(owned + `
    SELECT CASE WHEN r.id IS NOT NULL THEN 'promoter' ELSE COALESCE(a.source,'unknown') END AS source,
      count(*)::int AS orders, COALESCE(sum(o.total_paise),0)::double precision AS gross_paise
    FROM scoped o LEFT JOIN checkout_attribution a ON a.order_id=o.id
    LEFT JOIN referrals r ON r.order_id=o.id AND r.event_id=o.event_id AND r.status IN ('approved','paid')
    WHERE o.status='confirmed' GROUP BY 1 ORDER BY gross_paise DESC, orders DESC`, params)
  const promoters = await db.query<PromoterMetric>(owned + `
    SELECT pr.referral_code, count(*)::int AS orders,
      COALESCE(sum(o.total_paise),0)::double precision AS gross_paise,
      COALESCE(sum(r.commission_paise),0)::double precision AS commission_paise
    FROM scoped o JOIN referrals r ON r.order_id=o.id AND r.event_id=o.event_id
    JOIN promoters pr ON pr.id=r.promoter_id
    WHERE o.status='confirmed' AND r.status IN ('approved','paid')
    GROUP BY pr.id, pr.referral_code ORDER BY gross_paise DESC, orders DESC`, params)
  const byEvent = await db.query<EventMetric>(owned + `
    SELECT e.id, e.title, count(o.id) FILTER (WHERE o.status='confirmed')::int AS orders,
      COALESCE(sum(o.total_paise) FILTER (WHERE o.status='confirmed'),0)::double precision AS gross_paise,
      (SELECT count(*)::int FROM tickets t JOIN orders ot ON ot.id=t.order_id
        WHERE t.event_id=e.id AND ot.event_id=e.id AND ot.order_type IN ('ticket','vip_table') AND t.status='checked_in' AND ot.status='confirmed') AS checkins
    FROM owned e LEFT JOIN scoped o ON o.event_id=e.id GROUP BY e.id,e.title
    ORDER BY gross_paise DESC, orders DESC`, params)
  return { events, metrics, sources, promoters, byEvent }
}

export function isResumableOrder(order: Order, now = Date.now()): boolean {
  return Boolean(order.status === 'pending' && order.total_paise > 0 && order.expires_at &&
    new Date(order.expires_at).getTime() > now && order.event_id &&
    (order.order_type === 'ticket' || order.order_type === 'vip_table'))
}

/** No new order, no extension, no gateway side effect: resume only the buyer's original active hold. */
export async function getResumableOrder(db: DB, userId: string, orderId: string, eventId: string) {
  const order = await one<Order>(db,
    `SELECT o.* FROM orders o JOIN events e ON e.id=o.event_id
     WHERE o.id=$1 AND o.user_id=$2 AND o.event_id=$3
       AND o.expires_at>now() AND e.status='published' AND e.starts_at>now()`, orderId, userId, eventId)
  return order && isResumableOrder(order) ? order : undefined
}

