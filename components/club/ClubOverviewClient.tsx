'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowUpRight,
  BarChart3,
  Building2,
  Check,
  CreditCard,
  Plus,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react'
import { triggerHaptic } from '@/lib/haptics'
import { DashboardShell, type DashboardNavItem } from '@/components/layout/DashboardShell'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { StatCard, StatStrip } from '@/components/ui/stat-card'
import { useToast } from '@/components/ui/toast'
import type { HostEventRow } from '@/lib/dashboard-data'
import { formatISTDate, moneyAlways, type Club, type OrderStatus, type Profile } from '@/lib/types'

export function getClubNavItems(vipPendingCount = 0): DashboardNavItem[] {
  return [
    {
      href: '/club',
      label: 'Overview',
      icon: <Building2 className="size-4" strokeWidth={1.75} />,
      badgeCount: vipPendingCount,
      badgeLabel: 'pending VIP requests',
    },
    {
      href: '/club/analytics',
      label: 'Analytics',
      icon: <BarChart3 className="size-4" strokeWidth={1.75} />,
    },
    {
      href: '/club/payouts',
      label: 'Payouts & Staff',
      icon: <CreditCard className="size-4" strokeWidth={1.75} />,
    },
    {
      href: '/club/onboarding',
      label: 'Venue & KYC',
      icon: <ShieldCheck className="size-4" strokeWidth={1.75} />,
    },
  ]
}

export interface ClubVipRequestRow {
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
}

export interface ClubOverviewClientProps {
  user: Profile | null
  demoMode: boolean
  clubs: Club[]
  events: HostEventRow[]
  vipRequests: ClubVipRequestRow[]
}

export function ClubOverviewClient({
  user,
  demoMode,
  clubs,
  events,
  vipRequests: initialVipRequests,
}: ClubOverviewClientProps) {
  const router = useRouter()
  const { toast } = useToast()
  const [vipRequests, setVipRequests] = useState(initialVipRequests)
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null)
  const [switchingDemo, setSwitchingDemo] = useState(false)

  const pendingVipCount = vipRequests.filter((r) =>
    ['requested', 'pending', 'approved'].includes(r.status)
  ).length
  const navItems = getClubNavItems(pendingVipCount)

  const totalGrossPaise = events.reduce((sum, e) => sum + e.gross_paise, 0)
  const totalSold = events.reduce((sum, e) => sum + e.sold_count, 0)
  const confirmedVipCount = vipRequests.filter((r) => r.status === 'confirmed').length

  const switchToClubDemo = async () => {
    setSwitchingDemo(true)
    try {
      document.cookie = 'ah_demo_user=demo-club-owner; path=/; max-age=604800; SameSite=Lax'
      await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'switch-demo-role', role: 'club_owner' }),
      }).catch(() => {})
      toast({ title: 'Switched to Vikramaditya Oberoi (Club Owner)', variant: 'success' })
      router.refresh()
    } finally {
      setSwitchingDemo(false)
    }
  }

  const handleVipDecision = async (
    orderId: string,
    decision: 'approve' | 'confirm' | 'decline'
  ) => {
    triggerHaptic('tap')
    setBusyOrderId(orderId)
    try {
      const res = await fetch('/api/club', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'vip-request-action', orderId, decision }),
      })
      const data = (await res.json()) as { status?: OrderStatus; error?: string }
      if (!res.ok) throw new Error(data.error || 'Failed to update VIP booking.')
      setVipRequests((prev) =>
        prev.map((r) =>
          r.order_id === orderId ? { ...r, status: data.status ?? r.status } : r
        )
      )
      triggerHaptic('success')
      toast({
        title: `VIP reservation ${data.status || decision}`,
        variant: decision === 'decline' ? 'default' : 'success',
      })
      router.refresh()
    } catch (err) {
      toast({ title: 'Update failed', description: (err as Error).message, variant: 'destructive' })
    } finally {
      setBusyOrderId(null)
    }
  }

  if (!user || clubs.length === 0) {
    return (
      <DashboardShell
        workspace="club"
        title="Club Portal"
        subtitle="Manage Mumbai clubs, VIP bottle tables, door staff, and payouts."
        navItems={navItems}
        user={user ? { name: user.display_name, avatar: user.avatar, role: user.role } : null}
        demoMode={demoMode}
        actions={
          demoMode ? (
            <Button variant="inverted" loading={switchingDemo} onClick={switchToClubDemo}>
              <Sparkles aria-hidden="true" className="size-4" />
              Switch to Club Owner Demo
            </Button>
          ) : null
        }
      >
        <EmptyState
          title={user ? "No club registered yet" : "Sign in to manage a club"}
          description="Submit your venue details for review. You can manage events and tables from the club portal."
          action={
            <div className="flex flex-wrap gap-2">
              <Link href={user ? "/club/onboarding" : "/auth?next=/club"}>
                <Button variant="primary">{user ? "Register your club" : "Sign in"}</Button>
              </Link>
              {demoMode ? (
                <Button variant="outline" loading={switchingDemo} onClick={switchToClubDemo}>
                  Preview Kitty Su &amp; Aer Demo
                </Button>
              ) : null}
            </div>
          }
        />
      </DashboardShell>
    )
  }

  return (
    <DashboardShell
      workspace="club"
      title="Club Portal"
      subtitle={clubs.map((c) => `${c.name} (${c.area})`).join(' · ')}
      navItems={navItems}
      user={{ name: user.display_name, avatar: user.avatar, role: user.role }}
      demoMode={demoMode}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/club/analytics">
            <Button size="sm" variant="outline">
              Analytics
            </Button>
          </Link>
          <Link href="/host/events/new">
            <Button size="sm" variant="primary">
              <Plus aria-hidden="true" className="size-4" />
              New Club Night
            </Button>
          </Link>
        </div>
      }
    >
      <div className="grid gap-6">
        <StatStrip columns={4}>
          <StatCard label="Gross club revenue" value={moneyAlways(totalGrossPaise)} lead />
          <StatCard label="Tickets issued" value={totalSold.toLocaleString('en-IN')} />
          <StatCard
            label="VIP bookings"
            value={confirmedVipCount}
            delta={pendingVipCount > 0 ? `${pendingVipCount} pending` : 'Clear'}
            deltaTone={pendingVipCount > 0 ? 'negative' : 'neutral'}
          />
          <StatCard label="Active rooms" value={clubs.length} />
        </StatStrip>

        {/* Venue Cards */}
        <div className="grid gap-3 md:grid-cols-2">
          {clubs.map((club) => (
            <div
              key={club.id}
              className="flex items-center justify-between gap-3 rounded-[var(--radius-card)] border-2 border-[var(--border-bright)] bg-[var(--bg-elevated)] p-4 shadow-[4px_4px_0_#000]"
            >
              <div className="flex min-w-0 items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={club.cover}
                  alt={club.name}
                  className="size-12 shrink-0 rounded-[4px] border border-[var(--border-bright)] object-cover"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="font-poster truncate text-xl text-[var(--fg)]">{club.name}</h2>
                    <Badge variant={club.verification_status === 'verified' ? 'success' : 'warning'}>
                      {club.verification_status}
                    </Badge>
                  </div>
                  <p className="truncate text-xs text-[var(--fg-muted)]">
                    {club.area} · {club.subscription_tier.toUpperCase()} ({(club.commission_bps / 100).toFixed(1)}%)
                  </p>
                </div>
              </div>
              <Link href="/club/onboarding">
                <Button size="sm" variant="outline">
                  Settings
                </Button>
              </Link>
            </div>
          ))}
        </div>

        {/* Card-ified Club Events */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-poster text-2xl text-[var(--fg)]">CLUB EVENTS ({events.length})</h2>
          </div>

          {events.length === 0 ? (
            <EmptyState title="No club events created yet" />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-col justify-between gap-3 rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] p-4"
                >
                  <div>
                    <Link
                      href={`/club/events/${ev.id}`}
                      className="font-poster text-xl text-[var(--fg)] hover:text-[var(--orange)]"
                    >
                      {ev.title}
                    </Link>
                    <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
                      {ev.club_name || ev.venue_name} · {formatISTDate(ev.starts_at, { short: true })}
                    </p>
                  </div>
                  <div className="flex items-center justify-between border-t border-[var(--line)] pt-3">
                    <div className="flex gap-4 text-xs">
                      <span className="num font-bold text-[var(--fg)]">
                        {ev.sold_count}/{ev.max_capacity} sold
                      </span>
                      <span className="num font-bold text-[var(--acid)]">
                        {moneyAlways(ev.gross_paise)}
                      </span>
                    </div>
                    <Link href={`/club/events/${ev.id}`}>
                      <Button size="sm" variant="inverted">
                        Manage
                        <ArrowUpRight aria-hidden="true" className="size-3.5" />
                      </Button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Card-ified VIP Table Rows */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-poster text-2xl text-[var(--fg)]">
              VIP TABLE REQUESTS ({vipRequests.length})
            </h2>
          </div>

          {vipRequests.length === 0 ? (
            <EmptyState title="No VIP table requests yet" />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {vipRequests.map((req) => (
                <div
                  key={req.order_id}
                  className="flex flex-col justify-between gap-3 rounded-[var(--radius-card)] border-2 border-[var(--border-bright)] bg-[var(--bg-elevated)] p-4 shadow-[4px_4px_0_#000]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[var(--fg)]">{req.guest_name}</span>
                        <Badge
                          variant={
                            req.status === 'confirmed'
                              ? 'success'
                              : req.status === 'declined'
                                ? 'destructive'
                                : 'warning'
                          }
                        >
                          {req.status}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
                        {req.table_name} · {req.club_name}
                        {req.event_title ? ` · ${req.event_title}` : ''}
                      </p>
                      <p className="num mt-1 text-xs text-[var(--fg-muted)]">
                        Min spend {moneyAlways(req.min_spend_paise)} · Deposit{' '}
                        <strong className="text-[var(--acid)]">{moneyAlways(req.total_paise)}</strong>
                      </p>
                    </div>
                  </div>

                  {req.status !== 'declined' ? (
                    <div className="flex gap-2">
                      {req.status !== 'confirmed' ? (
                        <Button
                          size="sm"
                          variant="primary"
                          className="flex-1"
                          loading={busyOrderId === req.order_id}
                          onClick={() => void handleVipDecision(req.order_id, 'confirm')}
                        >
                          <Check aria-hidden="true" className="size-4" />
                          Confirm
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1"
                        disabled={busyOrderId === req.order_id}
                        onClick={() => void handleVipDecision(req.order_id, 'decline')}
                      >
                        <X aria-hidden="true" className="size-4" />
                        Decline
                      </Button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </DashboardShell>
  )
}
