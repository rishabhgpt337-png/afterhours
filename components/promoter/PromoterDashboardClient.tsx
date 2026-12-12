'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ArrowUpRight, Copy, Megaphone, Sparkles, Wallet } from 'lucide-react'
import { DashboardShell, type DashboardNavItem } from '@/components/layout/DashboardShell'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { StatCard, StatStrip } from '@/components/ui/stat-card'
import { useToast } from '@/components/ui/toast'
import {
  formatISTDate,
  moneyAlways,
  type Payout,
  type Profile,
  type Promoter,
  type Referral,
} from '@/lib/types'

const PROMOTER_NAV: DashboardNavItem[] = [
  { href: '/promoter', label: 'Promoter Desk', icon: <Megaphone className="size-4" strokeWidth={1.5} /> },
]

export interface PromoterReferralRow extends Referral {
  event_title: string
  event_slug: string
  buyer_name: string
  order_total_paise: number
  quantity: number
}

export interface PromoterEventRow {
  event_id: string
  event_title: string
  starts_at: string
  orders_count: number
  tickets_sold: number
  gross_paise: number
  commission_paise: number
}

export interface PromoterDashboardClientProps {
  user: Profile | null
  demoMode: boolean
  promoter: Promoter | null
  referrals: PromoterReferralRow[]
  eventBreakdown: PromoterEventRow[]
  payouts: Payout[]
  activeClubs: Array<{ id: string; name: string; area: string }>
  upcomingEvents: Array<{
    id: string
    title: string
    slug: string
    area: string
    starts_at: string
    club_name: string | null
  }>
}

export function PromoterDashboardClient({
  user,
  demoMode,
  promoter: initialPromoter,
  referrals: initialReferrals,
  eventBreakdown,
  payouts: initialPayouts,
  activeClubs,
  upcomingEvents,
}: PromoterDashboardClientProps) {
  const router = useRouter()
  const { toast } = useToast()

  const [promoter] = useState(initialPromoter)
  const [referrals, setReferrals] = useState(initialReferrals)
  const [payouts, setPayouts] = useState(initialPayouts)
  const [selectedEventSlug, setSelectedEventSlug] = useState(upcomingEvents[0]?.slug || '')

  // Apply form
  const [applyCode, setApplyCode] = useState('')
  const [applyInstagram, setApplyInstagram] = useState(user?.instagram || '')
  const [applyClubId, setApplyClubId] = useState(activeClubs[0]?.id || '')
  const [applyEventId, setApplyEventId] = useState(upcomingEvents[0]?.id || '')
  const [submitting, setSubmitting] = useState(false)
  const [switchingDemo, setSwitchingDemo] = useState(false)
  const [requestingPayout, setRequestingPayout] = useState(false)

  const switchToPromoterDemo = async () => {
    setSwitchingDemo(true)
    try {
      const res = await fetch('/api/promoter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'switch-promoter-demo' }),
      })
      if (!res.ok) throw new Error('Could not switch demo persona.')
      toast({ title: 'Switched to Kabir Malhotra (Promoter)', variant: 'success' })
      router.refresh()
    } catch (err) {
      toast({ title: 'Switch failed', description: (err as Error).message, variant: 'destructive' })
    } finally {
      setSwitchingDemo(false)
    }
  }

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      const res = await fetch('/api/promoter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'apply-to-promote',
          referralCode: applyCode.toUpperCase(),
          instagram: applyInstagram,
          clubId: applyClubId || undefined,
          eventId: applyEventId || undefined,
        }),
      })
      const data = (await res.json()) as { error?: string; referralCode?: string }
      if (!res.ok) throw new Error(data.error || 'Application failed.')
      toast({
        title: `Promoter code ${data.referralCode} created`,
        variant: 'success',
      })
      router.refresh()
    } catch (err) {
      toast({ title: 'Application failed', description: (err as Error).message, variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  const handleRequestPayout = async () => {
    setRequestingPayout(true)
    try {
      const res = await fetch('/api/promoter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'request-payout' }),
      })
      const data = (await res.json()) as {
        error?: string
        payoutId?: string
        amountPaise?: number
      }
      if (!res.ok) throw new Error(data.error || 'Could not request payout.')
      toast({
        title: 'Payout requested',
        description: `${moneyAlways(data.amountPaise ?? 0)} queued for settlement.`,
        variant: 'success',
      })
      setReferrals((prev) =>
        prev.map((r) => (r.status === 'approved' ? { ...r, status: 'paid' } : r))
      )
      if (data.payoutId && data.amountPaise) {
        setPayouts((prev) => [
          {
            id: data.payoutId!,
            order_id: null,
            recipient_id: user?.id || '',
            club_id: null,
            recipient_type: 'promoter',
            amount_paise: data.amountPaise!,
            status: 'pending',
            hold_until: null,
            transfer_id: null,
            created_at: new Date().toISOString(),
          },
          ...prev,
        ])
      }
      router.refresh()
    } catch (err) {
      toast({ title: 'Payout error', description: (err as Error).message, variant: 'destructive' })
    } finally {
      setRequestingPayout(false)
    }
  }

  if (!user) {
    return (
      <DashboardShell
        workspace="promoter"
        title="Promoter Desk"
        subtitle="Track referral links, ticket conversions, and commission payouts across Mumbai."
        navItems={PROMOTER_NAV}
        demoMode={demoMode}
      >
        <EmptyState
          title="Sign in to open Promoter Desk"
          description="Apply to promote Mumbai clubs & events or switch into the Demo Promoter persona."
          action={
            <div className="flex flex-wrap gap-2">
              <Link href="/auth?next=/promoter">
                <Button variant="inverted">Sign in</Button>
              </Link>
              {demoMode ? (
                <Button variant="outline" loading={switchingDemo} onClick={switchToPromoterDemo}>
                  Switch to Promoter Demo (KABIR20)
                </Button>
              ) : null}
            </div>
          }
        />
      </DashboardShell>
    )
  }

  if (!promoter) {
    return (
      <DashboardShell
        workspace="promoter"
        title="Apply to Promote"
        subtitle="Create your referral code and earn commission on every ticket and VIP table sold."
        navItems={PROMOTER_NAV}
        user={{ name: user.display_name, avatar: user.avatar, role: user.role }}
        demoMode={demoMode}
        actions={
          demoMode ? (
            <Button variant="inverted" loading={switchingDemo} onClick={switchToPromoterDemo}>
              <Sparkles aria-hidden="true" className="size-4" />
              Switch to Kabir Malhotra (KABIR20)
            </Button>
          ) : null
        }
      >
        <form
          onSubmit={handleApply}
          className="grid max-w-2xl gap-4 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)] p-6"
        >
          <div className="border-b border-[var(--border)] pb-3">
            <h2 className="font-display text-base font-semibold text-[var(--fg)]">
              Promoter Application
            </h2>
            <p className="text-xs text-[var(--fg-muted)]">
              Choose your referral code and primary Mumbai venue.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Desired referral code"
              required
              placeholder="e.g. AARAV20"
              className="font-mono uppercase"
              value={applyCode}
              onChange={(e) => setApplyCode(e.target.value.toUpperCase())}
            />
            <Input
              label="Instagram handle"
              required
              placeholder="@aarav.mumbai"
              value={applyInstagram}
              onChange={(e) => setApplyInstagram(e.target.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Primary club"
              value={applyClubId}
              onChange={(e) => setApplyClubId(e.target.value)}
              options={[
                { value: '', label: 'All Mumbai venues' },
                ...activeClubs.map((c) => ({ value: c.id, label: `${c.name} (${c.area})` })),
              ]}
            />
            <Select
              label="Featured event to promote"
              value={applyEventId}
              onChange={(e) => setApplyEventId(e.target.value)}
              options={[
                { value: '', label: 'Any upcoming event' },
                ...upcomingEvents.map((ev) => ({ value: ev.id, label: ev.title })),
              ]}
            />
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" variant="inverted" loading={submitting}>
              Submit Promoter Application
            </Button>
          </div>
        </form>
      </DashboardShell>
    )
  }

  const linkUses = referrals.length
  const ticketsSold = referrals.reduce((s, r) => s + (r.status === 'voided' ? 0 : r.quantity), 0)
  const pendingCommissionPaise = referrals
    .filter((r) => r.status === 'approved' || r.status === 'pending')
    .reduce((s, r) => s + r.commission_paise, 0)
  const paidCommissionPaise = referrals
    .filter((r) => r.status === 'paid')
    .reduce((s, r) => s + r.commission_paise, 0)
  const totalCommissionPaise = pendingCommissionPaise + paidCommissionPaise

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://afterhours.in'
  const referralUrl = selectedEventSlug
    ? `${origin}/events/${selectedEventSlug}?ref=${promoter.referral_code}`
    : `${origin}/events?ref=${promoter.referral_code}`

  const chartData = eventBreakdown.map((e) => ({
    name: e.event_title.length > 18 ? `${e.event_title.slice(0, 16)}…` : e.event_title,
    commission_inr: Math.round(e.commission_paise / 100),
  }))

  const copyReferral = async (text: string, label: string) => {
    await navigator.clipboard.writeText(text)
    toast({ title: `${label} copied`, description: text, variant: 'success' })
  }

  return (
    <DashboardShell
      workspace="promoter"
      title="Promoter Desk"
      subtitle={`${user.display_name} · ${promoter.tier.toUpperCase()} tier (${(promoter.commission_bps / 100).toFixed(1)}% commission)`}
      navItems={PROMOTER_NAV}
      user={{ name: user.display_name, avatar: user.avatar, role: user.role }}
      demoMode={demoMode}
      actions={
        <Button
          variant="inverted"
          loading={requestingPayout}
          disabled={pendingCommissionPaise <= 0 || promoter.status !== 'active'}
          onClick={() => void handleRequestPayout()}
        >
          <Wallet aria-hidden="true" className="size-4" />
          Request Payout ({moneyAlways(pendingCommissionPaise)})
        </Button>
      }
    >
      <div className="grid gap-6">
        <StatStrip columns={4}>
          <StatCard label="Commission earned" value={moneyAlways(totalCommissionPaise)} lead />
          <StatCard
            label="Available to withdraw"
            value={moneyAlways(pendingCommissionPaise)}
            delta={`${moneyAlways(paidCommissionPaise)} already paid out`}
          />
          <StatCard label="Tickets sold" value={ticketsSold.toLocaleString('en-IN')} />
          <StatCard label="Referred orders" value={linkUses} />
        </StatStrip>

        {/* Referral Code & Link Builder */}
        <section className="grid gap-4 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)] p-5 lg:grid-cols-[auto_1fr]">
          <div className="grid gap-2">
            <span className="text-xs font-medium text-[var(--fg-muted)]">Your referral code</span>
            <div className="flex items-center gap-2">
              <span className="rounded-[var(--radius-sm)] border border-[var(--border-bright)] bg-[var(--bg)] px-4 py-2 font-mono text-base font-semibold tracking-wider text-[var(--fg)]">
                {promoter.referral_code}
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void copyReferral(promoter.referral_code, 'Referral code')}
              >
                <Copy aria-hidden="true" className="size-3.5" />
                Copy code
              </Button>
            </div>
          </div>

          <div className="grid gap-2">
            <span className="text-xs font-medium text-[var(--fg-muted)]">
              Shareable event tracking link
            </span>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Select
                value={selectedEventSlug}
                onChange={(e) => setSelectedEventSlug(e.target.value)}
                options={[
                  { value: '', label: 'All Mumbai Events' },
                  ...upcomingEvents.map((ev) => ({ value: ev.slug, label: ev.title })),
                ]}
                containerClassName="sm:w-64"
              />
              <div className="flex flex-1 items-center gap-2">
                <input
                  readOnly
                  value={referralUrl}
                  aria-label="Shareable referral link"
                  className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-xs text-[var(--fg-muted)]"
                />
                <Button
                  size="sm"
                  variant="inverted"
                  onClick={() => void copyReferral(referralUrl, 'Referral link')}
                >
                  <Copy aria-hidden="true" className="size-3.5" />
                  Copy
                </Button>
              </div>
            </div>
          </div>
        </section>

        {/* Earnings Chart + Per-Event Breakdown */}
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
            <div className="mb-4 flex items-baseline justify-between">
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--fg)]">
                  Earnings by Event
                </h2>
                <p className="text-xs text-[var(--fg-muted)]">Commission in INR</p>
              </div>
              <span className="num text-xs text-[var(--fg-muted)]">
                {chartData.length} events
              </span>
            </div>
            <div className="h-[210px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="#2b2b2b" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: '#888888', fontSize: 11 }}
                    axisLine={{ stroke: '#2b2b2b' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: '#888888', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={48}
                    tickFormatter={(v) => `₹${v}`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#111111',
                      border: '1px solid #2e2e2e',
                      borderRadius: '6px',
                      fontSize: '12px',
                      color: '#ffffff',
                    }}
                    formatter={(val) => [`₹${Number(val ?? 0).toLocaleString('en-IN')}`, 'Commission']}
                  />
                  <Bar dataKey="commission_inr" fill="#9d6bff" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)]">
            <div className="border-b border-[var(--border)] px-5 py-4">
              <h2 className="font-display text-base font-semibold text-[var(--fg)]">
                Per-Event Breakdown
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-left text-xs font-normal text-[var(--fg-muted)]">
                    <th className="px-5 py-2.5 font-normal">Event</th>
                    <th className="num px-4 py-2.5 font-normal">Orders</th>
                    <th className="num px-4 py-2.5 font-normal">Tickets</th>
                    <th className="num px-5 py-2.5 font-normal">Commission</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {eventBreakdown.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-5 py-8 text-center text-xs text-[var(--fg-muted)]">
                        Share your referral link to start tracking ticket conversions.
                      </td>
                    </tr>
                  ) : (
                    eventBreakdown.map((ev) => (
                      <tr key={ev.event_id} className="hover:bg-[var(--bg-raised)]/40">
                        <td className="px-5 py-3 font-medium text-[var(--fg)]">
                          {ev.event_title}
                        </td>
                        <td className="num px-4 py-3 text-[var(--fg-muted)]">{ev.orders_count}</td>
                        <td className="num px-4 py-3 text-[var(--fg)]">{ev.tickets_sold}</td>
                        <td className="num px-5 py-3 font-medium text-[var(--fg)]">
                          {moneyAlways(ev.commission_paise)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Referral Commission Ledger */}
        <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)]">
          <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--fg)]">
                Commission Ledger
              </h2>
              <p className="text-xs text-[var(--fg-muted)]">
                Every confirmed order attributed to {promoter.referral_code}
              </p>
            </div>
            <span className="num text-xs text-[var(--fg-muted)]">{referrals.length} entries</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-xs font-normal text-[var(--fg-muted)]">
                  <th className="px-5 py-2.5 font-normal">Guest &amp; Event</th>
                  <th className="px-4 py-2.5 font-normal">Status</th>
                  <th className="num px-4 py-2.5 font-normal">Qty</th>
                  <th className="num px-4 py-2.5 font-normal">Order Total</th>
                  <th className="num px-4 py-2.5 font-normal">Your Cut</th>
                  <th className="px-5 py-2.5 text-right font-normal">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {referrals.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-xs text-[var(--fg-muted)]">
                      No referred orders yet.
                    </td>
                  </tr>
                ) : (
                  referrals.map((r) => (
                    <tr key={r.id} className="hover:bg-[var(--bg-raised)]/40">
                      <td className="px-5 py-3">
                        <p className="font-medium text-[var(--fg)]">{r.buyer_name}</p>
                        <Link
                          href={`/events/${r.event_slug}`}
                          className="inline-flex items-center gap-1 text-xs text-[var(--fg-muted)] hover:text-[var(--fg)]"
                        >
                          <span>{r.event_title}</span>
                          <ArrowUpRight aria-hidden="true" className="size-3" />
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            r.status === 'paid'
                              ? 'success'
                              : r.status === 'approved'
                                ? 'accent'
                                : r.status === 'voided'
                                  ? 'destructive'
                                  : 'default'
                          }
                        >
                          {r.status}
                        </Badge>
                      </td>
                      <td className="num px-4 py-3 text-[var(--fg)]">{r.quantity}</td>
                      <td className="num px-4 py-3 text-[var(--fg-muted)]">
                        {moneyAlways(r.order_total_paise)}
                      </td>
                      <td className="num px-4 py-3 font-medium text-[var(--fg)]">
                        {moneyAlways(r.commission_paise)}
                      </td>
                      <td className="px-5 py-3 text-right text-xs text-[var(--fg-muted)] whitespace-nowrap">
                        {formatISTDate(r.created_at, { short: true })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {payouts.length > 0 ? (
          <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)]">
            <div className="border-b border-[var(--border)] px-5 py-4">
              <h2 className="font-display text-base font-semibold text-[var(--fg)]">
                Payout Requests ({payouts.length})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-left text-xs font-normal text-[var(--fg-muted)]">
                    <th className="px-5 py-2.5 font-normal">Payout ID</th>
                    <th className="px-4 py-2.5 font-normal">Status</th>
                    <th className="px-4 py-2.5 font-normal">Requested (IST)</th>
                    <th className="num px-5 py-2.5 font-normal">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {payouts.map((py) => (
                    <tr key={py.id}>
                      <td className="px-5 py-3 font-mono text-xs text-[var(--fg)]">{py.id}</td>
                      <td className="px-4 py-3">
                        <Badge variant={py.status === 'processed' ? 'success' : 'warning'}>
                          {py.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--fg-muted)]">
                        {formatISTDate(py.created_at)}
                      </td>
                      <td className="num px-5 py-3 font-medium text-[var(--fg)]">
                        {moneyAlways(py.amount_paise)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}
      </div>
    </DashboardShell>
  )
}
