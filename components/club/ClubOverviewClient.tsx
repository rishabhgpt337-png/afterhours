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
      icon: <Building2 className="size-4" strokeWidth={1.5} />,
      badgeCount: vipPendingCount,
      badgeLabel: 'pending VIP requests',
    },
    {
      href: '/club/analytics',
      label: 'Analytics',
      icon: <BarChart3 className="size-4" strokeWidth={1.5} />,
    },
    {
      href: '/club/payouts',
      label: 'Payouts & Staff',
      icon: <CreditCard className="size-4" strokeWidth={1.5} />,
    },
    {
      href: '/club/onboarding',
      label: 'Venue & KYC',
      icon: <ShieldCheck className="size-4" strokeWidth={1.5} />,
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
          title="No club registered yet"
          description="Complete venue verification & Razorpay Route onboarding to unlock VIP table management, staff scanners, and analytics."
          action={
            <div className="flex flex-wrap gap-2">
              <Link href="/club/onboarding">
                <Button variant="inverted">Start Club Onboarding</Button>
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
            <Button size="sm" variant="inverted">
              <Plus aria-hidden="true" className="size-4" />
              Create Club Event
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
            label="VIP table bookings"
            value={confirmedVipCount}
            delta={pendingVipCount > 0 ? `${pendingVipCount} pending action` : 'All confirmed'}
            deltaTone={pendingVipCount > 0 ? 'negative' : 'neutral'}
          />
          <StatCard label="Active venues" value={clubs.length} />
        </StatStrip>

        {/* Quick Venue Cards */}
        <div className="grid gap-4 md:grid-cols-2">
          {clubs.map((club) => (
            <div
              key={club.id}
              className="flex items-center justify-between gap-4 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)] p-4"
            >
              <div className="flex min-w-0 items-center gap-3">
                <img
                  src={club.cover}
                  alt={club.name}
                  className="size-12 shrink-0 rounded-[var(--radius-sm)] object-cover"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="truncate font-display text-base font-semibold text-[var(--fg)]">
                      {club.name}
                    </h2>
                    <Badge variant={club.verification_status === 'verified' ? 'success' : 'warning'}>
                      {club.verification_status}
                    </Badge>
                  </div>
                  <p className="truncate text-xs text-[var(--fg-muted)]">
                    {club.area} · {club.subscription_tier.toUpperCase()} ({(club.commission_bps / 100).toFixed(1)}% fee)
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

        {/* Upcoming & Past Club Events */}
        <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)]">
          <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--fg)]">
                Club Events
              </h2>
              <p className="text-xs text-[var(--fg-muted)]">
                Open an event to manage VIP tables, promoters, discount codes, and door check-in.
              </p>
            </div>
            <span className="num text-xs text-[var(--fg-muted)]">{events.length} events</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-xs font-normal text-[var(--fg-muted)]">
                  <th className="px-5 py-2.5 font-normal">Event</th>
                  <th className="px-4 py-2.5 font-normal">Venue</th>
                  <th className="px-4 py-2.5 font-normal">Starts (IST)</th>
                  <th className="num px-4 py-2.5 font-normal">Sold / Cap</th>
                  <th className="num px-4 py-2.5 font-normal">Gross</th>
                  <th className="px-5 py-2.5 text-right font-normal">Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {events.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-xs text-[var(--fg-muted)]">
                      No club events created yet.
                    </td>
                  </tr>
                ) : (
                  events.map((ev) => (
                    <tr key={ev.id} className="hover:bg-[var(--bg-raised)]/40">
                      <td className="px-5 py-3.5">
                        <Link
                          href={`/club/events/${ev.id}`}
                          className="font-medium text-[var(--fg)] hover:underline"
                        >
                          {ev.title}
                        </Link>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[var(--fg-muted)]">
                        {ev.club_name || ev.venue_name}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[var(--fg-muted)] whitespace-nowrap">
                        {formatISTDate(ev.starts_at)}
                      </td>
                      <td className="num px-4 py-3.5 text-[var(--fg)]">
                        {ev.sold_count} <span className="text-[var(--fg-muted)]">/ {ev.max_capacity}</span>
                      </td>
                      <td className="num px-4 py-3.5 text-[var(--fg)]">
                        {moneyAlways(ev.gross_paise)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Link href={`/club/events/${ev.id}`}>
                          <Button size="sm" variant="outline">
                            Manage
                            <ArrowUpRight aria-hidden="true" className="size-3.5" />
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* VIP Table Requests Inbox */}
        <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)]">
          <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--fg)]">
                VIP Table Reservations Inbox
              </h2>
              <p className="text-xs text-[var(--fg-muted)]">
                Approve, confirm bottle deposits, or decline incoming VIP requests.
              </p>
            </div>
            <span className="num text-xs text-[var(--fg-muted)]">{vipRequests.length} bookings</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-xs font-normal text-[var(--fg-muted)]">
                  <th className="px-5 py-2.5 font-normal">Guest</th>
                  <th className="px-4 py-2.5 font-normal">Table &amp; Venue</th>
                  <th className="px-4 py-2.5 font-normal">Status</th>
                  <th className="num px-4 py-2.5 font-normal">Min Spend</th>
                  <th className="num px-4 py-2.5 font-normal">Deposit</th>
                  <th className="px-5 py-2.5 text-right font-normal">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {vipRequests.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-xs text-[var(--fg-muted)]">
                      No VIP table requests yet.
                    </td>
                  </tr>
                ) : (
                  vipRequests.map((req) => (
                    <tr key={req.order_id} className="hover:bg-[var(--bg-raised)]/40">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-[var(--fg)]">{req.guest_name}</p>
                        <p className="text-xs text-[var(--fg-muted)]">
                          {req.guest_phone || req.guest_instagram || req.order_id}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="text-xs font-medium text-[var(--fg)]">{req.table_name}</p>
                        <p className="text-xs text-[var(--fg-muted)]">
                          {req.club_name}
                          {req.event_title ? ` · ${req.event_title}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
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
                      </td>
                      <td className="num px-4 py-3.5 text-[var(--fg-muted)]">
                        {moneyAlways(req.min_spend_paise)}
                      </td>
                      <td className="num px-4 py-3.5 text-[var(--fg)]">
                        {moneyAlways(req.total_paise)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {req.status !== 'confirmed' && req.status !== 'declined' ? (
                            <Button
                              size="sm"
                              variant="inverted"
                              loading={busyOrderId === req.order_id}
                              onClick={() => void handleVipDecision(req.order_id, 'confirm')}
                            >
                              <Check aria-hidden="true" className="size-3.5" />
                              Confirm
                            </Button>
                          ) : null}
                          {req.status !== 'declined' ? (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busyOrderId === req.order_id}
                              onClick={() => void handleVipDecision(req.order_id, 'decline')}
                            >
                              <X aria-hidden="true" className="size-3.5" />
                              Decline
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </DashboardShell>
  )
}
