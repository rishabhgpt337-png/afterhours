import Link from 'next/link'
import type { getHostAnalytics } from '@/lib/host-analytics'
import { moneyAlways } from '@/lib/types'

type Analytics = NonNullable<Awaited<ReturnType<typeof getHostAnalytics>>>
const labels: Record<string,string> = {
  promoter: 'Verified promoter referral', reels: 'Reels link', discovery: 'Discovery link',
  instagram: 'Instagram campaign link', external: 'External campaign link', unknown: 'Unattributed'
}
export function HostAnalyticsView({ data, selectedEvent, demoMode }: { data: Analytics; selectedEvent: string | null; demoMode: boolean }) {
  const { metrics: m, sources, promoters, byEvent } = data
  const stat = (label: string, value: string, detail: string) => (
    <section key={label} className="rounded-2xl border border-white/10 bg-[var(--bg-elevated)] p-4">
      <h3 className="text-xs font-semibold uppercase tracking-[.1em] text-[var(--fg-muted)]">{label}</h3>
      <p className="mt-3 break-words text-lg sm:text-2xl font-semibold tabular-nums tracking-tight">{value}</p>
      <p className="mt-1 text-xs text-[var(--fg-muted)]">{detail}</p>
    </section>
  )
  return <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="max-w-xl text-sm text-[var(--fg-muted)]">{demoMode ? 'Demo database — sample event records only. ' : ''}Event sales, source tags and check-ins, limited to your own events.</p>
      <form method="get" action="/host/analytics" className="flex max-w-full gap-2">
        <select name="event" aria-label="Choose event" defaultValue={selectedEvent ?? ''} className="min-h-11 min-w-0 max-w-[220px] rounded-xl border border-white/10 bg-[var(--bg-elevated)] px-3">
          <option value="">All events</option>{data.events.map(e => <option key={e.id} value={e.id}>{e.title}</option>)}
        </select><button className="min-h-11 rounded-xl bg-[var(--accent)] px-4 font-semibold text-black">Apply</button>
      </form>
    </div>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {stat('Confirmed checkout',moneyAlways(m.gross_paise), 'Gross buyer payments')}
      {stat('Organizer amount',moneyAlways(m.organizer_net_paise), 'Order snapshot, before separate adjustments')}
      {stat('Unique buyers',String(m.buyers), m.orders + (m.orders === 1 ? ' confirmed order' : ' confirmed orders'))}
      {stat('Check-ins',String(m.checkins), m.ticket_quantity + (m.ticket_quantity === 1 ? ' confirmed ticket' : ' confirmed tickets'))}
    </div>
    <section className="rounded-2xl border border-white/10 bg-[var(--bg-elevated)] p-5">
      <h2 className="text-lg font-semibold">Buyer sources</h2>
      <p className="mt-1 text-xs text-[var(--fg-muted)]">Confirmed orders only. Link tags estimate traffic sources. Verified promoter referrals take priority. Historical orders may be unattributed.</p>
      <div className="mt-5 space-y-4">{sources.length ? sources.map(s => <div key={s.source}>
        <div className="flex justify-between text-sm"><span>{labels[s.source] ?? 'Unattributed'}</span><span>{s.orders} order{s.orders === 1 ? '' : 's'} · {moneyAlways(s.gross_paise)}</span></div>
        <div className="mt-2 h-2 rounded-full bg-white/10" aria-hidden="true"><div className="h-2 rounded-full bg-[var(--accent)]" style={{width: (m.orders ? Math.max(0, Math.min(100,s.orders/m.orders*100)) : 0)+'%'}}/></div>
      </div>) : <p className="text-sm text-[var(--fg-muted)]">No confirmed orders yet. Share an event and check back after sales.</p>}</div>
    </section>
    <section className="rounded-2xl border border-white/10 bg-[var(--bg-elevated)] p-5">
      <h2 className="text-lg font-semibold">Promoter performance</h2>
      <p className="mt-1 text-xs text-[var(--fg-muted)]">Confirmed orders with approved or paid referrals. Commission includes amounts awaiting payout.</p>
      <div className="mt-4 divide-y divide-white/10">{promoters.length ? promoters.map(p => <div key={p.referral_code} className="grid grid-cols-[1fr_auto] gap-3 py-3">
        <div><p className="font-medium">{p.referral_code}</p><p className="text-xs text-[var(--fg-muted)]">{p.orders} order{p.orders === 1 ? '' : 's'}</p></div>
        <div className="text-right"><p className="font-semibold">{moneyAlways(p.gross_paise)}</p><p className="text-xs text-[var(--fg-muted)]">{moneyAlways(p.commission_paise)} commission</p></div>
      </div>) : <p className="py-2 text-sm text-[var(--fg-muted)]">No verified referrals recorded yet.</p>}</div>
    </section>
    <section className="rounded-2xl border border-white/10 bg-[var(--bg-elevated)] p-5">
      <h2 className="text-lg font-semibold">Checkout recovery</h2>
      <div className="mt-4 grid grid-cols-2 gap-3">
        {stat('Active holds',String(m.pending_count), moneyAlways(m.pending_paise)+' potential value')}
        {stat('Expired holds',String(m.expired_count), moneyAlways(m.expired_paise)+' historical value')}
      </div>
      <p className="mt-4 text-sm text-[var(--fg-muted)]">Buyers can resume an active payment from their bookings until the hold expires. No reminders are sent. Buyer contact details stay private.</p>
    </section>
    <section className="rounded-2xl border border-white/10 bg-[var(--bg-elevated)] p-5">
      <h2 className="text-lg font-semibold">Event breakdown</h2>
      <div className="mt-4 divide-y divide-white/10">{byEvent.length ? byEvent.map(e => <Link href={'/host/analytics?event='+encodeURIComponent(e.id)} key={e.id} className="grid grid-cols-[1fr_auto] gap-3 py-3 hover:text-[var(--accent)]">
        <div><p className="font-medium">{e.title}</p><p className="text-xs text-[var(--fg-muted)]">{e.orders} order{e.orders === 1 ? '' : 's'} · {e.checkins} check-in{e.checkins === 1 ? '' : 's'}</p></div>
        <p className="font-semibold">{moneyAlways(e.gross_paise)}</p></Link>) : <p className="text-sm text-[var(--fg-muted)]">Create your first event to see its results here.</p>}</div>
      <p className="mt-4 text-xs text-[var(--fg-muted)]">These totals reflect confirmed orders. Final settlements may differ.</p>
    </section>
  </div>
}

