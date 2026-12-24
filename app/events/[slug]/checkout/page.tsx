import { notFound, redirect } from 'next/navigation'
import { getSessionUser } from '@/lib/auth'
import { database, demo, one } from '@/lib/db'
import { getEventBySlugOrId } from '@/lib/events'
import { getPlatformConfig } from '@/lib/payments'
import { normalizeSource, getResumableOrder } from '@/lib/host-analytics'
import type { Order } from '@/lib/types'
import { CheckoutClient } from '@/components/events/CheckoutClient'

export const dynamic = 'force-dynamic'

type Props = {
  params: Promise<{ slug: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

function pickOne(val: string | string[] | undefined): string {
  return Array.isArray(val) ? val[0] || '' : val || ''
}

export default async function EventCheckoutPage({ params, searchParams }: Props) {
  const [{ slug }, rawSearch, viewer] = await Promise.all([
    params,
    searchParams,
    getSessionUser(),
  ])

  const event = await getEventBySlugOrId(slug, {
    includeUnpublishedForUserId: viewer?.id,
  })
  if (!event) notFound()

  const tierId = pickOne(rawSearch.tier)
  const qty = Math.max(1, Math.min(10, Number(pickOne(rawSearch.qty) || '1') || 1))
  const inviteCode = pickOne(rawSearch.invite)
  const vipTableId = pickOne(rawSearch.vipTable)
  const orderId = pickOne(rawSearch.orderId)
  const source = normalizeSource(pickOne(rawSearch.source))

  const db = await database()
  const cfg = await getPlatformConfig(db)

  let clubCommissionBps: number | null = null
  if (event.club_id) {
    const clubRow = await one<{ commission_bps: number }>(
      db,
      'SELECT commission_bps FROM clubs WHERE id = $1',
      event.club_id
    )
    clubCommissionBps = clubRow?.commission_bps ?? null
  }
  const commissionBps =
    event.commission_override_bps ??
    (event.club_id ? clubCommissionBps ?? cfg.club_commission_bps : cfg.default_commission_bps)

  let existingOrder: Order | null = null
  if (viewer) {
    if (orderId) {
      existingOrder =
        (await one<Order>(
          db,
          'SELECT * FROM orders WHERE id = $1 AND user_id = $2 AND event_id = $3',
          orderId,
          viewer.id,
          event.id
        )) ?? null
      if (existingOrder?.status === 'confirmed') redirect('/account/tickets')
      if (!existingOrder || !['requested', 'approved', 'pending'].includes(existingOrder.status)) {
        redirect('/account/bookings')
      }
      if (existingOrder.status === 'pending' &&
          (!demo || !(await getResumableOrder(db, viewer.id, orderId, event.id)))) {
        redirect('/account/bookings')
      }
    } else {
      existingOrder =
        (await one<Order>(
          db,
          `SELECT * FROM orders
           WHERE user_id = $1 AND event_id = $2 AND status IN ('requested', 'approved')
           ORDER BY created_at DESC LIMIT 1`,
          viewer.id,
          event.id
        )) ?? null
    }
  }

  const initialVipTable =
    (vipTableId ? event.vip_tables.find((vt) => vt.id === vipTableId) : null) ??
    (existingOrder?.vip_table_id
      ? event.vip_tables.find((vt) => vt.id === existingOrder.vip_table_id)
      : null) ??
    null

  const qs = new URLSearchParams()
  if (tierId) qs.set('tier', tierId)
  if (qty > 1) qs.set('qty', String(qty))
  if (inviteCode) qs.set('invite', inviteCode)
  if (vipTableId) qs.set('vipTable', vipTableId)
  if (orderId) qs.set('orderId', orderId)
  if (source !== 'unknown') qs.set('source', source)
  const checkoutPath = `/events/${event.slug}/checkout${qs.toString() ? `?${qs.toString()}` : ''}`

  return (
    <CheckoutClient
      event={event}
      viewer={viewer}
      demoMode={demo}
      initialTierId={tierId || event.tiers[0]?.id || ''}
      initialQty={qty}
      initialInviteCode={inviteCode}
      initialVipTable={initialVipTable}
      existingOrder={existingOrder}
      commissionBps={commissionBps}
      gatewayFeeBps={cfg.gateway_fee_bps}
      checkoutPath={checkoutPath}
    />
  )
}
