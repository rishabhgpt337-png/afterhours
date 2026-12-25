'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { getHostNavItems } from '@/lib/dashboard-nav'
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  Plus,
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
import type { EventGuestOrderRow, HostEventRow } from '@/lib/dashboard-data'
import { EVENT_CATEGORY_LABELS, formatISTDate, moneyAlways, type Profile } from '@/lib/types'
import { cn } from '@/lib/utils'

const HOST_TIERS = [
  {
    id: 'starter',
    name: 'Starter',
    price: '₹100',
    period: '/month',
    capacity: 'Up to 60 guests per event',
    features: ['Private invite codes & locked addresses', 'Guestlist approval queue', 'QR door scanner'],
  },
  {
    id: 'pro',
    name: 'Pro',
    price: '₹300',
    period: '/month',
    capacity: 'Up to 250 guests per event',
    features: ['Everything in Starter', 'Multiple ticket tiers & perks', 'CSV guest export & co-hosts'],
    recommended: true,
  },
  {
    id: 'collective',
    name: 'Collective',
    price: '₹500',
    period: '/month',
    capacity: 'Unlimited capacity & festivals',
    features: ['Everything in Pro', 'Priority listing placement', 'Dedicated settlement support'],
  },
] as const

export interface HostOverviewClientProps {
  user: Profile | null
  demoMode: boolean
  events: HostEventRow[]
  pendingApprovals: Array<EventGuestOrderRow & { event_title: string; event_id: string }>
}

export { getHostNavItems } from '@/lib/dashboard-nav'

export function HostOverviewClient({
  user,
  demoMode,
  events,
  pendingApprovals,
}: HostOverviewClientProps) {
  const router = useRouter()
  const { toast } = useToast()
  const [busyId, setBusyId] = useState<string | null>(null)
  const [switchingDemo, setSwitchingDemo] = useState(false)
  const [subscribingTier, setSubscribingTier] = useState<string | null>(null)
  const [approvals, setApprovals] = useState(pendingApprovals)

  const canHost = user ? ['host', 'club_owner', 'admin'].includes(user.role) : false
  const navItems = getHostNavItems(approvals.length)

  const totalGrossPaise = events.reduce((sum, e) => sum + e.gross_paise, 0)
  const totalSold = events.reduce((sum, e) => sum + e.sold_count, 0)
  const upcomingCount = events.filter(
    (e) => e.status === 'published' && new Date(e.starts_at).getTime() > Date.now()
  ).length

  const handleDemoHostSwitch = async () => {
    setSwitchingDemo(true)
    try {
      const res = await fetch('/api/host', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'switch-host-demo' }),
      })
      if (!res.ok) throw new Error('Could not switch demo persona.')
      toast({ title: 'Switched to Ananya Verma (House Host)', variant: 'success' })
      router.refresh()
    } catch (err) {
      toast({ title: 'Switch failed', description: (err as Error).message, variant: 'destructive' })
    } finally {
      setSwitchingDemo(false)
    }
  }

  const handleSubscribe = async (tier: 'starter' | 'pro' | 'collective') => {
    setSubscribingTier(tier)
    try {
      const res = await fetch('/api/host', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'subscribe-host', tier }),
      })
      const data = (await res.json()) as { error?: string; message?: string }
      if (!res.ok) throw new Error(data.error || 'Could not activate host plan.')
      toast({ title: data.message || 'Host studio activated', variant: 'success' })
      router.refresh()
    } catch (err) {
      toast({ title: 'Activation failed', description: (err as Error).message, variant: 'destructive' })
    } finally {
      setSubscribingTier(null)
    }
  }

  const handleDecision = async (orderId: string, approve: boolean) => {
    triggerHaptic('tap')
    setBusyId(orderId)
    try {
      const res = await fetch('/api/host', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: approve ? 'approve-guest' : 'decline-guest',
          orderId,
        }),
      })
      const data = (await res.json()) as { error?: string }
      if (!res.ok) throw new Error(data.error || 'Action failed.')
      setApprovals((prev) => prev.filter((item) => item.order_id !== orderId))
      triggerHaptic('success')
      toast({
        title: approve ? 'Guest approved' : 'Request declined',
        variant: approve ? 'success' : 'default',
      })
      router.refresh()
    } catch (err) {
      toast({ title: 'Update failed', description: (err as Error).message, variant: 'destructive' })
    } finally {
      setBusyId(null)
    }
  }

  if (!user) {
    return (
      <DashboardShell
        workspace="host"
        title="Host Studio"
        subtitle="Create Mumbai house parties, private rooms, and door check-ins."
        navItems={navItems}
        demoMode={demoMode}
      >
        <EmptyState
          title="Sign in to open Host Studio"
          description="Manage your events, guest lists and door check-ins from your host account."
          action={
            <div className="flex flex-wrap gap-2">
              <Link href="/auth?next=/host">
                <Button variant="primary">Sign in</Button>
              </Link>
              {demoMode ? (
                <Button variant="outline" loading={switchingDemo} onClick={handleDemoHostSwitch}>
                  Switch to Host Demo Persona
                </Button>
              ) : null}
            </div>
          }
        />
      </DashboardShell>
    )
  }

  if (!canHost) {
    return (
      <DashboardShell
        workspace="host"
        title="Host Studio"
        subtitle="Publish events and manage guest lists with a host account."
        navItems={navItems}
        user={{ name: user.display_name, avatar: user.avatar, role: user.role }}
        demoMode={demoMode}
        actions={
          demoMode ? (
            <Button variant="inverted" loading={switchingDemo} onClick={handleDemoHostSwitch}>
              <Sparkles aria-hidden="true" className="size-4" />
              Switch to Host Demo
            </Button>
          ) : null
        }
      >
        {!demoMode ? (
          <EmptyState title="Host access required"
            description="Your account doesn’t have host access yet. Contact support to ask about becoming a host."
            action={<Link href="/support#contact" className="inline-flex min-h-11 items-center rounded-full bg-[var(--accent)] px-5 text-sm font-semibold text-black">Contact support</Link>} />
        ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {HOST_TIERS.map((tier) => (
            <div
              key={tier.id}
              className={cn(
                'flex flex-col justify-between gap-5 rounded-[var(--radius-card)] border-2 p-5 shadow-[4px_4px_0_#000]',
                'recommended' in tier && tier.recommended
                  ? 'border-[var(--orange)] bg-[var(--bg-elevated)]'
                  : 'border-[var(--border-bright)] bg-[var(--bg-elevated)]'
              )}
            >
              <div className="grid gap-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-poster text-2xl text-[var(--fg)]">{tier.name}</h2>
                  {'recommended' in tier && tier.recommended ? (
                    <Badge variant="acid">Recommended</Badge>
                  ) : null}
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="num text-3xl font-extrabold text-[var(--fg)]">{tier.price}</span>
                  <span className="text-xs text-[var(--fg-muted)]">{tier.period}</span>
                </div>
                <p className="text-xs text-[var(--fg-muted)]">{tier.capacity}</p>
                <ul className="grid gap-2 border-t border-[var(--line)] pt-3">
                  {tier.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2 text-xs text-[var(--fg-muted)]">
                      <CheckCircle2 aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-[var(--acid)]" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Button
                variant={'recommended' in tier && tier.recommended ? 'primary' : 'outline'}
                fullWidth
                disabled={!demoMode}
                  loading={subscribingTier === tier.id}
                onClick={() => void handleSubscribe(tier.id)}
              >
                {demoMode ? `Activate ${tier.name} (Demo)` : 'Subscriptions unavailable'}
              </Button>
            </div>
          ))}
        </div>
        )}
      </DashboardShell>
    )
  }

  return (
    <DashboardShell
      workspace="host"
      title="Host Studio"
      subtitle={`${user.display_name} · ${events.length} event listings in Mumbai`}
      navItems={navItems}
      user={{ name: user.display_name, avatar: user.avatar, role: user.role }}
      demoMode={demoMode}
      actions={
        <Link href="/host/events/new">
          <Button variant="primary">
            <Plus aria-hidden="true" className="size-4" />
            Create event
          </Button>
        </Link>
      }
    >
      <div className="grid gap-6">
        <StatStrip columns={4}>
          <StatCard label="Gross sales" value={moneyAlways(totalGrossPaise)} lead />
          <StatCard label="Tickets sold" value={totalSold.toLocaleString('en-IN')} />
          <StatCard
            label="Pending approvals"
            value={approvals.length}
            delta={approvals.length > 0 ? `${approvals.length} awaiting` : 'Clear'}
            deltaTone={approvals.length > 0 ? 'negative' : 'neutral'}
          />
          <StatCard label="Upcoming" value={upcomingCount} />
        </StatStrip>

        {/* Card-based Pending Guestlist Requests */}
        {approvals.length > 0 ? (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-poster text-2xl text-[var(--fg)]">PENDING REQUESTS</h2>
              <Link
                href="/host/approvals"
                className="font-mono text-xs font-bold text-[var(--acid)] uppercase hover:underline"
              >
                View all →
              </Link>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {approvals.slice(0, 6).map((req) => (
                <div
                  key={req.order_id}
                  className="flex min-w-0 flex-col justify-between gap-3 rounded-[var(--radius-card)] border-2 border-[var(--border-bright)] bg-[var(--bg-elevated)] p-4 shadow-[4px_4px_0_#000]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-base font-bold text-[var(--fg)]">
                        {req.attendee_name}
                      </p>
                      <p className="truncate font-mono text-xs text-[var(--fg-muted)]">
                        {req.attendee_instagram ||
                          (req.attendee_username ? `@${req.attendee_username}` : 'Verified guest')}
                      </p>
                      <Link
                        href={`/host/events/${req.event_id}`}
                        className="mt-1 block truncate text-xs font-semibold text-[var(--orange)] hover:underline"
                      >
                        {req.event_title} · {req.tier_name || 'Standard'} × {req.quantity}
                      </Link>
                    </div>
                    <span className="num shrink-0 text-sm font-extrabold text-[var(--acid)]">
                      {moneyAlways(req.total_paise)}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="primary"
                      loading={busyId === req.order_id}
                      onClick={() => void handleDecision(req.order_id, true)}
                    >
                      <Check aria-hidden="true" className="size-4" />
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === req.order_id}
                      onClick={() => void handleDecision(req.order_id, false)}
                    >
                      <X aria-hidden="true" className="size-4" />
                      Decline
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {/* Card-based Hosted Events */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-poster text-2xl text-[var(--fg)]">Your events ({events.length})</h2>
          </div>

          {events.length === 0 ? (
            <EmptyState
              title="No events published yet"
              description="Launch your first Mumbai house party or showcase with custom ticket tiers and QR entry."
              action={
                <Link href="/host/events/new">
                  <Button variant="primary">Create event</Button>
                </Link>
              }
            />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="flex min-w-0 flex-col justify-between gap-3 rounded-[var(--radius-card)] border-2 border-[var(--border-bright)] bg-[var(--bg-elevated)] p-4 shadow-[4px_4px_0_#000]"
                >
                  <div className="flex items-start gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={ev.cover}
                      alt={ev.title}
                      className="size-14 shrink-0 rounded-[4px] border border-[var(--border-bright)] object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant={
                            ev.status === 'published'
                              ? 'success'
                              : ev.status === 'cancelled'
                                ? 'destructive'
                                : 'default'
                          }
                        >
                          {ev.status}
                        </Badge>
                        {ev.is_private ? (
                          <Badge variant="outline">
                            <Lock aria-hidden="true" className="size-3" />
                            Private
                          </Badge>
                        ) : null}
                      </div>
                      <Link
                        href={`/host/events/${ev.id}`}
                        className="mt-1 block truncate font-poster text-xl text-[var(--fg)] hover:text-[var(--orange)]"
                      >
                        {ev.title}
                      </Link>
                      <p className="truncate text-xs text-[var(--fg-muted)]">
                        {EVENT_CATEGORY_LABELS[ev.category]} · {ev.area} · {formatISTDate(ev.starts_at, { short: true })}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-[var(--line)] pt-3">
                    <div className="flex gap-4 text-xs">
                      <div>
                        <span className="block text-[var(--fg-muted)]">Sold</span>
                        <span className="num font-bold text-[var(--fg)]">
                          {ev.sold_count}/{ev.max_capacity}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[var(--fg-muted)]">Gross</span>
                        <span className="num font-bold text-[var(--acid)]">
                          {moneyAlways(ev.gross_paise)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[var(--fg-muted)]">Net</span>
                        <span className="num font-bold text-[var(--fg)]">
                          {moneyAlways(ev.net_paise)}
                        </span>
                      </div>
                    </div>

                    <Link href={`/host/events/${ev.id}`}>
                      <Button size="sm" variant="inverted">
                        <span>Manage</span>
                        <ArrowUpRight aria-hidden="true" className="size-4" />
                      </Button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </DashboardShell>
  )
}
