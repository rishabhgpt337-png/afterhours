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
import { ArrowUpRight, Copy, Megaphone, Share2, Sparkles, Wallet } from 'lucide-react'
import { triggerHaptic } from '@/lib/haptics'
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
import { StickerBadge, TapeStrip } from '@/components/shared/FlyerPrimitives'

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
      toast({ title: `Code ${data.referralCode} created`, variant: 'success' })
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
      triggerHaptic('success')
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
        subtitle="Referral codes, ticket conversions, and commission payouts."
        navItems={PROMOTER_NAV}
        demoMode={demoMode}
      >
        <EmptyState
          title="Sign in to open Promoter Desk"
          description="Sign in to apply for a referral code or view your bookings."
          action={
            <div className="flex flex-wrap gap-2">
              <Link href="/auth?next=/promoter">
                <Button variant="primary">Sign in</Button>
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
        subtitle="Request a referral code and track eligible ticket and VIP bookings."
        navItems={PROMOTER_NAV}
        user={{ name: user.display_name, avatar: user.avatar, role: user.role }}
        demoMode={demoMode}
        actions={
          demoMode ? (
            <Button variant="inverted" loading={switchingDemo} onClick={switchToPromoterDemo}>
              <Sparkles aria-hidden="true" className="size-4" />
              Switch to KABIR20
            </Button>
          ) : null
        }
      >
        <form
          onSubmit={handleApply}
          className="grid max-w-2xl gap-4 rounded-[var(--radius-card)] border-2 border-[var(--border-bright)] bg-[var(--bg-elevated)] p-5"
        >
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
              label="Featured event"
              value={applyEventId}
              onChange={(e) => setApplyEventId(e.target.value)}
              options={[
                { value: '', label: 'Any upcoming event' },
                ...upcomingEvents.map((ev) => ({ value: ev.id, label: ev.title })),
              ]}
            />
          </div>

          <Button type="submit" variant="primary" size="lg" loading={submitting}>
            Submit Promoter Application
          </Button>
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

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://dwn2night.in'
  const referralUrl = selectedEventSlug
    ? `${origin}/events/${selectedEventSlug}?ref=${promoter.referral_code}`
    : `${origin}/events?ref=${promoter.referral_code}`

  const chartData = eventBreakdown.map((e) => ({
    name: e.event_title.length > 14 ? `${e.event_title.slice(0, 12)}…` : e.event_title,
    commission_inr: Math.round(e.commission_paise / 100),
  }))

  const copyReferral = async (text: string, label: string) => {
    triggerHaptic('tap')
    await navigator.clipboard.writeText(text)
    toast({ title: `${label} copied`, description: text, variant: 'success' })
  }

  const nativeShareLink = async () => {
    triggerHaptic('tap')
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `Use code ${promoter.referral_code} on dwn2night`,
          text: `Book Mumbai tickets with my promoter code ${promoter.referral_code}`,
          url: referralUrl,
        })
        return
      } catch {
        // Fallback to copy
      }
    }
    await copyReferral(referralUrl, 'Referral link')
  }

  return (
    <DashboardShell
      workspace="promoter"
      title="Promoter Desk"
      subtitle={`${user.display_name} · ${promoter.tier.toUpperCase()} (${(promoter.commission_bps / 100).toFixed(1)}% cut)`}
      navItems={PROMOTER_NAV}
      user={{ name: user.display_name, avatar: user.avatar, role: user.role }}
      demoMode={demoMode}
      actions={
        <Button
          variant="primary"
          loading={requestingPayout}
          disabled={pendingCommissionPaise <= 0 || promoter.status !== 'active'}
          onClick={() => void handleRequestPayout()}
        >
          <Wallet aria-hidden="true" className="size-4" />
          Payout ({moneyAlways(pendingCommissionPaise)})
        </Button>
      }
    >
      <div className="grid gap-6">
        {/* Big Code + Oversized Mono Earnings Card */}
        <section className="flyer-card relative grid gap-5 p-5 lg:grid-cols-2">
          <TapeStrip className="absolute -top-2.5 left-1/2 -translate-x-1/2" />
          <div className="space-y-2">
            <StickerBadge tone="acid" tilt="-1deg">
              TOTAL EARNINGS
            </StickerBadge>
            <p className="num text-4xl font-extrabold tracking-tight text-[var(--ink)] sm:text-5xl">
              {moneyAlways(totalCommissionPaise)}
            </p>
            <p className="num text-xs font-bold text-[var(--ink)]/70 uppercase">
              {moneyAlways(pendingCommissionPaise)} available · {moneyAlways(paidCommissionPaise)} paid
            </p>
          </div>

          <div className="space-y-3 border-t-2 border-dashed border-[var(--paper-line)] pt-4 lg:border-t-0 lg:border-l-2 lg:pt-0 lg:pl-5">
            <span className="block font-mono text-xs font-bold text-[var(--ink)]/70 uppercase">
              Your Promoter Code
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <span className="num rounded-[4px] border-2 border-[var(--ink)] bg-[var(--acid)] px-4 py-2 text-2xl font-extrabold tracking-widest text-[var(--ink)] shadow-[3px_3px_0_#0A0A0B]">
                {promoter.referral_code}
              </span>
              <Button
                size="md"
                variant="inverted"
                onClick={() => void copyReferral(promoter.referral_code, 'Code')}
              >
                <Copy aria-hidden="true" className="size-4" />
                Copy
              </Button>
              <Button size="md" variant="primary" onClick={() => void nativeShareLink()}>
                <Share2 aria-hidden="true" className="size-4" />
                Share Link
              </Button>
            </div>

            <div className="flex flex-col gap-2 pt-1 sm:flex-row">
              <Select
                aria-label="Select event for referral link"
                value={selectedEventSlug}
                onChange={(e) => setSelectedEventSlug(e.target.value)}
                options={[
                  { value: '', label: 'All Mumbai Events' },
                  ...upcomingEvents.map((ev) => ({ value: ev.slug, label: ev.title })),
                ]}
                containerClassName="flex-1"
              />
            </div>
          </div>
        </section>

        <StatStrip columns={4}>
          <StatCard label="Total earned" value={moneyAlways(totalCommissionPaise)} lead />
          <StatCard label="Withdrawable" value={moneyAlways(pendingCommissionPaise)} />
          <StatCard label="Tickets sold" value={ticketsSold.toLocaleString('en-IN')} />
          <StatCard label="Orders" value={linkUses} />
        </StatStrip>

        {/* Chart + Breakdown */}
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] p-4 sm:p-5">
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="font-poster text-xl text-[var(--fg)]">EARNINGS BY EVENT</h2>
              <span className="num text-xs text-[var(--fg-muted)]">{chartData.length} events</span>
            </div>
            <div className="h-[200px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="rgba(255,255,255,0.1)" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: '#A9A39A', fontSize: 11 }}
                    axisLine={{ stroke: 'rgba(255,255,255,0.14)' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: '#A9A39A', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={46}
                    tickFormatter={(v) => `₹${v}`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#131316',
                      border: '1px solid rgba(255,255,255,0.24)',
                      borderRadius: '6px',
                      fontSize: '12px',
                      color: '#F7F5F0',
                    }}
                    formatter={(val) => [`₹${Number(val ?? 0).toLocaleString('en-IN')}`, 'Commission']}
                  />
                  <Bar dataKey="commission_inr" fill="#FF5B1F" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] p-4 sm:p-5">
            <h2 className="font-poster mb-3 text-xl text-[var(--fg)]">EVENT BREAKDOWN</h2>
            {eventBreakdown.length === 0 ? (
              <p className="py-8 text-center text-xs text-[var(--fg-muted)]">
                Share your referral link to track ticket conversions.
              </p>
            ) : (
              <div className="grid gap-2.5">
                {eventBreakdown.map((ev) => (
                  <div
                    key={ev.event_id}
                    className="flex items-center justify-between gap-3 rounded-[4px] border border-[var(--line)] bg-[var(--bg)] p-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[var(--fg)]">{ev.event_title}</p>
                      <p className="num text-xs text-[var(--fg-muted)]">
                        {ev.orders_count} orders · {ev.tickets_sold} passes
                      </p>
                    </div>
                    <span className="num shrink-0 text-base font-extrabold text-[var(--acid)]">
                      {moneyAlways(ev.commission_paise)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Referral Ledger (Card-ified for mobile!) */}
        <section className="rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-poster text-xl text-[var(--fg)]">COMMISSION LEDGER</h2>
            <span className="num text-xs text-[var(--fg-muted)]">{referrals.length} orders</span>
          </div>

          {referrals.length === 0 ? (
            <p className="py-8 text-center text-xs text-[var(--fg-muted)]">No referred orders yet.</p>
          ) : (
            <div className="grid gap-2.5">
              {referrals.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-col justify-between gap-2 rounded-[4px] border border-[var(--line)] bg-[var(--bg)] p-3.5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[var(--fg)]">{r.buyer_name}</span>
                      <Badge
                        variant={
                          r.status === 'paid'
                            ? 'success'
                            : r.status === 'approved'
                              ? 'acid'
                              : r.status === 'voided'
                                ? 'destructive'
                                : 'default'
                        }
                      >
                        {r.status}
                      </Badge>
                    </div>
                    <Link
                      href={`/events/${r.event_slug}`}
                      className="mt-0.5 inline-flex items-center gap-1 text-xs text-[var(--fg-muted)] hover:text-[var(--orange)]"
                    >
                      <span>{r.event_title}</span>
                      <ArrowUpRight aria-hidden="true" className="size-3" />
                    </Link>
                  </div>
                  <div className="flex items-center justify-between gap-4 sm:text-right">
                    <span className="num text-xs text-[var(--fg-muted)]">
                      {r.quantity}× · {formatISTDate(r.created_at, { short: true })}
                    </span>
                    <span className="num text-base font-extrabold text-[var(--acid)]">
                      {moneyAlways(r.commission_paise)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {payouts.length > 0 ? (
          <section className="rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] p-4 sm:p-5">
            <h2 className="font-poster mb-3 text-xl text-[var(--fg)]">
              PAYOUT REQUESTS ({payouts.length})
            </h2>
            <div className="grid gap-2">
              {payouts.map((py) => (
                <div
                  key={py.id}
                  className="flex items-center justify-between gap-3 rounded-[4px] border border-[var(--line)] bg-[var(--bg)] p-3"
                >
                  <div>
                    <p className="num text-xs font-bold text-[var(--fg)]">{py.id}</p>
                    <p className="num text-xs text-[var(--fg-muted)]">
                      {formatISTDate(py.created_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={py.status === 'processed' ? 'success' : 'warning'}>
                      {py.status}
                    </Badge>
                    <span className="num text-sm font-bold text-[var(--fg)]">
                      {moneyAlways(py.amount_paise)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </DashboardShell>
  )
}
