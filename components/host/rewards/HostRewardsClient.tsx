'use client'
import { useState } from 'react'
import { Award, CalendarCheck, Gift, RefreshCw, ShieldCheck, Users } from 'lucide-react'
import type { HostRewardSummary, RewardProduct } from '@/lib/host-rewards'

const formatDate = (date: string) => new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(new Date(date))

export function HostRewardsClient({ initial, demoMode }: { initial: HostRewardSummary | null, demoMode: boolean }) {
  const [summary, setSummary] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState<{ reward: RewardProduct, requestKey: string } | null>(null)
  const [demo, setDemo] = useState(demoMode)

  async function post(body: Record<string, unknown>) {
    if (busy) return
    setBusy(true)
    setMessage('')
    try {
      const r = await fetch('/api/host/rewards', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await r.json()
      if (!r.ok) throw new Error(data.error || 'Unable to update.')
      setPending(null)
      setSummary(data)
      setDemo(data.demoMode)
      if (body.action === 'refresh') setMessage(data.awarded ? (data.awarded > 0 ? '+' : '') + data.awarded + ' points after eligibility checks.' : 'You are up to date. No new points yet.')
      else setMessage('Reward request saved. Awaiting fulfilment.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Something went wrong. Try again.')
    } finally { setBusy(false) }
  }

  const points = summary?.balance ?? 0
  const rank = !summary?.earned ? 'Starting out' : summary.earned >= 1000 ? 'Night maker' : summary.earned >= 300 ? 'Regular' : 'Rising host'
  return (
    <section className="mx-auto max-w-5xl space-y-6 font-sans pb-10">
      <div className="rounded-2xl border border-[#ff0088]/30 bg-gradient-to-br from-[#351326] via-[#161317] to-[#101013] p-5 sm:p-7">
        <div className="mb-4 flex items-center gap-2 text-xs font-semibold tracking-widest text-[#ff70b9] uppercase">
          <Award className="size-4"/> {rank} {demo && <span className="rounded border border-white/20 px-2 py-1 text-white/70">Demo</span>}
        </div>
        <p className="text-sm text-white/65">Available host points</p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-4">
          <div><p className="text-5xl font-semibold tabular-nums tracking-tight text-white sm:text-6xl">{summary ? points.toLocaleString('en-IN') : '—'}</p>
          <p className="mt-2 text-sm text-white/55">Points have no cash value.</p></div>
          <button type="button" onClick={() => post({ action: 'refresh' })} disabled={busy}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#ff0088] px-5 text-sm font-semibold text-black transition-opacity disabled:opacity-40">
            <RefreshCw className={'size-4 ' + (busy ? 'animate-spin' : '')}/> {busy ? 'Updating…' : 'Check earned points'}
          </button>
        </div>
        {demo && <p className="mt-4 text-sm text-white/70">Demo data only. Actual gifts or coupons cannot be redeemed here.</p>}
        {!summary && <p className="mt-4 text-sm text-white/70">Rewards data is unavailable. Try again when the service is ready.</p>}
        {message && <p role="status" className="mt-4 rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-sm text-white">{message}</p>}
      </div>
      {summary && <>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { title: 'Net points earned', value: summary.earned, Icon: Award },
            { title: 'Credited events', value: summary.completedEvents, Icon: Users },
            { title: 'Qualifying months', value: summary.activeMonths, Icon: CalendarCheck },
            { title: 'Consistency bonuses', value: summary.consistencyAwards, Icon: ShieldCheck },
          ].map(({ title, value, Icon }) => <div key={title} className="rounded-xl border border-white/10 bg-[#17171a] p-4">
            <Icon className="mb-3 size-5 text-[#ff70b9]"/><p className="text-xs text-white/60">{title}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
          </div>)}
        </div>
        <div className="rounded-xl border border-white/10 bg-[#131316] p-5">
          <h2 className="text-lg font-semibold text-white">How to earn</h2>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-white/70">
            <li>50 points per qualifying event, with at least three verified booking accounts checked in.</li>
            <li>2 points per distinct verified checked-in account, up to 100 points per event.</li>
            <li>5 points per verified 4–5 star review, up to 50 points per event.</li>
            <li>25 bonus points when hosting qualifying events in consecutive calendar months.</li>
          </ul>
          <p className="mt-3 text-xs text-white/50">Check points 24 hours after an event ends. It must be marked complete. Refunds, cancellations and changes to verified attendance or reviews can adjust your balance.</p>
        </div>
        <div>
          <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold"><Gift className="size-5 text-[#ff70b9]"/> Rewards shop</h2>
          {summary.catalogue.length ? <div className="grid gap-3 sm:grid-cols-2">
            {summary.catalogue.map(reward => <article key={reward.id} className="rounded-xl border border-white/10 bg-[#15151b] p-4">
              <h3 className="text-base font-semibold">{reward.title}</h3><p className="mt-2 text-sm text-white/65">{reward.description}</p>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <span className="font-semibold text-[#ff70b9]">{reward.cost_points.toLocaleString('en-IN')} pts</span>
                <button type="button" disabled={busy || demo || reward.stock_remaining < 1 || points < reward.cost_points} onClick={() => {
                  setPending({ reward, requestKey: crypto.randomUUID() }); setMessage('')
                }} className="min-h-10 rounded-full border border-[#ff0088]/70 px-4 text-sm font-semibold text-[#ff70b9] disabled:border-white/10 disabled:text-white/35">
                  {demo ? 'Demo only' : reward.stock_remaining < 1 ? 'Out of stock' : points < reward.cost_points ? 'Not enough points' : 'Request reward'}
                </button>
              </div>
            </article>)}
          </div> : <div className="rounded-xl border border-white/10 bg-[#15151b] p-6 text-sm text-white/65">No rewards available yet. Gifts and coupons will appear here only when they are confirmed and stocked.</div>}
        </div>
        {pending && <div role="dialog" aria-modal="false" aria-label="Confirm reward request" className="rounded-xl border border-[#ff0088]/50 bg-[#21121b] p-4">
          <p className="font-semibold">Spend {pending.reward.cost_points} points to reserve {pending.reward.title}?</p>
          <p className="mt-2 text-sm text-white/65">This creates a reward request, not an immediate gift or payment.</p>
          <div className="mt-4 flex gap-3">
            <button type="button" disabled={busy} onClick={() => post({ action: 'redeem', rewardId: pending.reward.id, requestKey: pending.requestKey, expectedCost: pending.reward.cost_points })} className="min-h-10 rounded-full bg-[#ff0088] px-4 font-semibold text-black disabled:opacity-40">{busy ? 'Saving…' : 'Confirm request'}</button>
            <button type="button" disabled={busy} onClick={() => setPending(null)} className="min-h-10 rounded-full border border-white/20 px-4 text-sm">Cancel</button>
          </div>
        </div>}
        {summary.redemptions.length > 0 && <div className="rounded-xl border border-white/10 bg-[#131316] p-5">
          <h2 className="text-lg font-semibold">Reward requests</h2>
          <ul className="mt-3 divide-y divide-white/10">{summary.redemptions.map(r => <li key={r.id} className="flex items-center justify-between gap-3 py-3 text-sm"><span>{r.title_snapshot}<small className="block text-white/50">{formatDate(r.created_at)} · {r.cost_points} pts</small></span><span className="capitalize text-white/75">{r.status}</span></li>)}</ul>
        </div>}
        <div className="rounded-xl border border-white/10 bg-[#131316] p-5">
          <h2 className="text-lg font-semibold">Points history</h2>
          {summary.ledger.length ? <ul className="mt-3 divide-y divide-white/10">{summary.ledger.map(item => <li key={item.id} className="flex items-center justify-between gap-4 py-3 text-sm">
            <div>{item.description}<p className="text-xs text-white/50">{formatDate(item.created_at)}</p></div>
            <span className={item.points > 0 ? 'font-semibold text-[#ff70b9]' : 'font-semibold text-white/70'}>{item.points > 0 ? '+' : ''}{item.points}</span>
          </li>)}</ul> : <p className="mt-3 text-sm text-white/60">Your first qualifying event starts your history.</p>}
        </div>
      </>}
    </section>
  )
}

