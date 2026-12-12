'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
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

export function getHostNavItems(pendingCount = 0): DashboardNavItem[] {
  return [
    { href: '/host', label: 'Overview', icon: <CalendarDays className="size-4" strokeWidth={1.5} /> },
    { href: '/host/events/new', label: 'Create Event', icon: <Plus className="size-4" strokeWidth={1.5} /> },
    {
      href: '/host/approvals',
      label: 'Requests',
      icon: <ClipboardCheck className="size-4" strokeWidth={1.5} />,
      badgeCount: pendingCount,
      badgeLabel: 'pending requests',
    },
  ]
}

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
        subtitle="Sign in to create Mumbai house parties, private gatherings, and manage door check-ins."
        navItems={navItems}
        demoMode={demoMode}
      >
        <EmptyState
          title="Sign in to open Host Studio"
          description="Use an Afterhours account or switch into the Demo House Host persona."
          action={
            <div className="flex flex-wrap gap-2">
              <Link href="/auth?next=/host">
                <Button variant="inverted">Sign in</Button>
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
        subtitle="Activate a Host Studio subscription to publish ticketed Mumbai house parties and manage guestlists."
        navItems={navItems}
        user={{ name: user.display_name, avatar: user.avatar, role: user.role }}
        demoMode={demoMode}
        actions={
          demoMode ? (
            <Button variant="inverted" loading={switchingDemo} onClick={handleDemoHostSwitch}>
              <Sparkles aria-hidden="true" className="size-4" />
              Switch to Host Demo Persona
            </Button>
          ) : null
        }
      >
        <div className="grid gap-6">
          <div className="grid gap-4 lg:grid-cols-3">
            {HOST_TIERS.map((tier) => (
              <div
                key={tier.id}
                className={cn(
                  'flex flex-col justify-between gap-5 rounded-[var(--radius-md)] border p-5',
                  'recommended' in tier && tier.recommended
                    ? 'border-[var(--accent)] bg-[var(--bg-elevated)]'
                    : 'border-[var(--border)] bg-[var(--bg-elevated)]'
                )}
              >
                <div className="grid gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-base font-semibold text-[var(--fg)]">
                      {tier.name}
                    </h2>
                    {'recommended' in tier && tier.recommended ? (
                      <Badge variant="accent">Popular</Badge>
                    ) : null}
                  </div>
                  <div className="flex items-baseline gap-1">
                    <span className="num font-display text-2xl font-semibold text-[var(--fg)]">
                      {tier.price}
                    </span>
                    <span className="text-xs text-[var(--fg-muted)]">{tier.period}</span>
                  </div>
                  <p className="text-xs text-[var(--fg-muted)]">{tier.capacity}</p>
                  <ul className="grid gap-2 border-t border-[var(--border)] pt-3">
                    {tier.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2 text-xs text-[var(--fg-muted)]">
                        <CheckCircle2 aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-[var(--success)]" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Button
                  variant={'recommended' in tier && tier.recommended ? 'inverted' : 'outline'}
                  fullWidth
                  loading={subscribingTier === tier.id}
                  onClick={() => void handleSubscribe(tier.id)}
                >
                  {demoMode ? `Activate ${tier.name} (Demo)` : `Subscribe ${tier.price}/mo`}
                </Button>
              </div>
            ))}
          </div>
        </div>
      </DashboardShell>
    )
  }

  return (
    <DashboardShell
      workspace="host"
      title="Host Studio"
      subtitle={`${user.display_name} · ${events.length} hosted events across Mumbai`}
      navItems={navItems}
      user={{ name: user.display_name, avatar: user.avatar, role: user.role }}
      demoMode={demoMode}
      actions={
        <Link href="/host/events/new">
          <Button variant="inverted">
            <Plus aria-hidden="true" className="size-4" />
            Create Event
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
            delta={approvals.length > 0 ? `${approvals.length} awaiting review` : 'All caught up'}
            deltaTone={approvals.length > 0 ? 'negative' : 'neutral'}
          />
          <StatCard label="Upcoming events" value={upcomingCount} />
        </StatStrip>

        {/* Pending Approvals Queue */}
        {approvals.length > 0 ? (
          <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)]">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--fg)]">
                  Pending Guestlist Requests
                </h2>
                <p className="text-xs text-[var(--fg-muted)]">
                  Approving unlocks private venue coordinates and payment checkout.
                </p>
              </div>
              <Link
                href="/host/approvals"
                className="text-xs font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]"
              >
                View all
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-left text-xs font-normal text-[var(--fg-muted)]">
                    <th className="px-5 py-2.5 font-normal">Guest</th>
                    <th className="px-4 py-2.5 font-normal">Event</th>
                    <th className="px-4 py-2.5 font-normal">Tier</th>
                    <th className="num px-4 py-2.5 font-normal">Qty</th>
                    <th className="num px-4 py-2.5 font-normal">Amount</th>
                    <th className="px-5 py-2.5 text-right font-normal">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {approvals.slice(0, 5).map((req) => (
                    <tr key={req.order_id} className="hover:bg-[var(--bg-raised)]/40">
                      <td className="px-5 py-3">
                        <p className="font-medium text-[var(--fg)]">{req.attendee_name}</p>
                        <p className="text-xs text-[var(--fg-muted)]">
                          {req.attendee_instagram || (req.attendee_username ? `@${req.attendee_username}` : 'Verified guest')}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--fg-muted)]">
                        <Link href={`/host/events/${req.event_id}`} className="hover:text-[var(--fg)]">
                          {req.event_title}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--fg-muted)]">
                        {req.tier_name || 'Standard'}
                      </td>
                      <td className="num px-4 py-3 text-[var(--fg)]">{req.quantity}</td>
                      <td className="num px-4 py-3 text-[var(--fg)]">
                        {moneyAlways(req.total_paise)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="inverted"
                            loading={busyId === req.order_id}
                            onClick={() => void handleDecision(req.order_id, true)}
                          >
                            <Check aria-hidden="true" className="size-3.5" />
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busyId === req.order_id}
                            onClick={() => void handleDecision(req.order_id, false)}
                          >
                            <X aria-hidden="true" className="size-3.5" />
                            Decline
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        {/* Hosted Events Table */}
        <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)]">
          <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--fg)]">
                Your Events
              </h2>
              <p className="text-xs text-[var(--fg-muted)]">
                Select an event to manage tiers, guestlist, door check-in, and earnings.
              </p>
            </div>
            <span className="num text-xs text-[var(--fg-muted)]">{events.length} total</span>
          </div>

          {events.length === 0 ? (
            <div className="p-8">
              <EmptyState
                title="No events published yet"
                description="Launch your first Mumbai house party or showcase with custom ticket tiers and QR entry."
                action={
                  <Link href="/host/events/new">
                    <Button variant="inverted">Create Event</Button>
                  </Link>
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-left text-xs font-normal text-[var(--fg-muted)]">
                    <th className="px-5 py-2.5 font-normal">Event</th>
                    <th className="px-4 py-2.5 font-normal">When (IST)</th>
                    <th className="px-4 py-2.5 font-normal">Status</th>
                    <th className="num px-4 py-2.5 font-normal">Sold / Cap</th>
                    <th className="num px-4 py-2.5 font-normal">Gross</th>
                    <th className="num px-4 py-2.5 font-normal">Net</th>
                    <th className="px-5 py-2.5 text-right font-normal">Manage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {events.map((ev) => (
                    <tr key={ev.id} className="hover:bg-[var(--bg-raised)]/40">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <img
                            src={ev.cover}
                            alt={ev.title}
                            className="size-10 shrink-0 rounded-[6px] object-cover"
                          />
                          <div className="min-w-0">
                            <Link
                              href={`/host/events/${ev.id}`}
                              className="flex items-center gap-1.5 font-medium text-[var(--fg)] hover:underline"
                            >
                              <span className="truncate">{ev.title}</span>
                              {ev.is_private ? (
                                <Lock aria-hidden="true" className="size-3 shrink-0 text-[var(--fg-muted)]" />
                              ) : null}
                            </Link>
                            <p className="truncate text-xs text-[var(--fg-muted)]">
                              {EVENT_CATEGORY_LABELS[ev.category]} · {ev.area}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[var(--fg-muted)] whitespace-nowrap">
                        {formatISTDate(ev.starts_at)}
                      </td>
                      <td className="px-4 py-3.5">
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
                      </td>
                      <td className="num px-4 py-3.5 text-[var(--fg)]">
                        {ev.sold_count} <span className="text-[var(--fg-muted)]">/ {ev.max_capacity}</span>
                      </td>
                      <td className="num px-4 py-3.5 text-[var(--fg)]">
                        {moneyAlways(ev.gross_paise)}
                      </td>
                      <td className="num px-4 py-3.5 text-[var(--fg)]">
                        {moneyAlways(ev.net_paise)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Link href={`/host/events/${ev.id}`}>
                          <Button size="sm" variant="outline">
                            Manage
                            <ArrowUpRight aria-hidden="true" className="size-3.5" />
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </DashboardShell>
  )
}
