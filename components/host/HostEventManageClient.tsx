'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Lock,
  Plus,
  Send,
  ShieldAlert,
  X,
} from 'lucide-react'
import { DashboardShell } from '@/components/layout/DashboardShell'
import { QrScannerPanel } from '@/components/shared/QrScannerPanel'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useToast } from '@/components/ui/toast'
import type { HostEventDetailData } from '@/lib/dashboard-data'
import { formatISTDate, moneyAlways, type Profile } from '@/lib/types'
import { EventEditorForm } from './EventEditorForm'
import { getHostNavItems } from './HostOverviewClient'

export interface HostEventManageClientProps {
  user: Profile
  demoMode: boolean
  detail: HostEventDetailData
  clubs: Array<{ id: string; name: string; area: string; address: string }>
}

export function HostEventManageClient({
  user,
  demoMode,
  detail,
  clubs,
}: HostEventManageClientProps) {
  const router = useRouter()
  const { toast } = useToast()

  const [event, setEvent] = useState(detail.event)
  const [tiers, setTiers] = useState(detail.tiers)
  const [guests, setGuests] = useState(detail.guests)
  const [tickets] = useState(detail.tickets)

  const [guestFilter, setGuestFilter] = useState<'all' | 'requested' | 'confirmed' | 'declined'>('all')
  const [guestSearch, setGuestSearch] = useState('')
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null)
  const [editingEvent, setEditingEvent] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelling, setCancelling] = useState(false)

  // Tier add/edit dialog
  const [tierOpen, setTierOpen] = useState(false)
  const [tierForm, setTierForm] = useState({
    id: '' as string | undefined,
    name: '',
    price_inr: 1499,
    quantity: 40,
    max_per_order: 4,
    is_vip: false,
    perks_text: '',
  })
  const [savingTier, setSavingTier] = useState(false)

  // Co-host invite
  const [cohostHandle, setCohostHandle] = useState('')
  const [cohostNote, setCohostNote] = useState('')
  const [invitingCohost, setInvitingCohost] = useState(false)

  const pendingCount = guests.filter((g) => g.status === 'requested').length
  const capacityPct = event.max_capacity > 0
    ? Math.min(100, Math.round((event.sold_count / event.max_capacity) * 100))
    : 0

  const filteredGuests = guests.filter((g) => {
    if (guestFilter !== 'all' && g.status !== guestFilter) return false
    if (guestSearch.trim()) {
      const q = guestSearch.trim().toLowerCase()
      return (
        g.attendee_name.toLowerCase().includes(q) ||
        (g.attendee_username || '').toLowerCase().includes(q) ||
        g.order_id.toLowerCase().includes(q)
      )
    }
    return true
  })

  const copyInviteLink = async () => {
    const base = typeof window !== 'undefined' ? window.location.origin : ''
    const codeParam = event.private_invite_code ? `?invite=${event.private_invite_code}` : ''
    const url = `${base}/events/${event.slug}${codeParam}`
    await navigator.clipboard.writeText(url)
    toast({ title: 'Invite link copied', description: url, variant: 'success' })
  }

  const handleGuestDecision = async (orderId: string, approve: boolean) => {
    setBusyOrderId(orderId)
    try {
      const res = await fetch('/api/host', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: approve ? 'approve-guest' : 'decline-guest',
          orderId,
        }),
      })
      const data = (await res.json()) as { status?: string; error?: string }
      if (!res.ok) throw new Error(data.error || 'Action failed.')
      setGuests((prev) =>
        prev.map((g) =>
          g.order_id === orderId ? { ...g, status: (data.status as typeof g.status) || 'approved' } : g
        )
      )
      toast({
        title: approve ? 'Guest approved' : 'Request declined',
        variant: approve ? 'success' : 'default',
      })
      router.refresh()
    } catch (err) {
      toast({ title: 'Update failed', description: (err as Error).message, variant: 'destructive' })
    } finally {
      setBusyOrderId(null)
    }
  }

  const handleCancelEvent = async () => {
    setCancelling(true)
    try {
      const res = await fetch('/api/host', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'cancel-event', eventId: event.id }),
      })
      const data = (await res.json()) as { error?: string; message?: string }
      if (!res.ok) throw new Error(data.error || 'Could not cancel event.')
      setEvent((prev) => ({ ...prev, status: 'cancelled' }))
      setCancelOpen(false)
      toast({ title: 'Event cancelled', description: data.message, variant: 'warning' })
      router.refresh()
    } catch (err) {
      toast({ title: 'Cancel failed', description: (err as Error).message, variant: 'destructive' })
    } finally {
      setCancelling(false)
    }
  }

  const handleSaveTier = async () => {
    setSavingTier(true)
    try {
      const res = await fetch('/api/host', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save-tier',
          eventId: event.id,
          tier: {
            id: tierForm.id,
            name: tierForm.name,
            price_paise: Math.round(tierForm.price_inr * 100),
            quantity: tierForm.quantity,
            max_per_order: tierForm.max_per_order,
            is_vip: tierForm.is_vip,
            perks: tierForm.perks_text
              .split(',')
              .map((p) => p.trim())
              .filter(Boolean),
          },
        }),
      })
      const data = (await res.json()) as { error?: string, review?:boolean }
      if (!res.ok) throw new Error(data.error || 'Could not save tier.')
      if(data.review){router.push('/host/safety');return}
      toast({ title: 'Ticket tier saved', variant: 'success' })
      setTierOpen(false)
      router.refresh()
      const refreshed = await fetch(`/api/host?eventId=${encodeURIComponent(event.id)}`)
      if (refreshed.ok) {
        const d = (await refreshed.json()) as HostEventDetailData
        setTiers(d.tiers)
      }
    } catch (err) {
      toast({ title: 'Save failed', description: (err as Error).message, variant: 'destructive' })
    } finally {
      setSavingTier(false)
    }
  }

  const handleInviteCohost = async () => {
    if (!cohostHandle.trim()) return
    setInvitingCohost(true)
    try {
      const res = await fetch('/api/host', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'invite-cohost',
          eventId: event.id,
          handleOrEmail: cohostHandle,
          note: cohostNote,
        }),
      })
      const data = (await res.json()) as { error?: string; message?: string }
      if (!res.ok) throw new Error(data.error || 'Invite failed.')
      toast({ title: data.message || 'Co-host invited', variant: 'success' })
      setCohostHandle('')
      setCohostNote('')
    } catch (err) {
      toast({ title: 'Invite failed', description: (err as Error).message, variant: 'destructive' })
    } finally {
      setInvitingCohost(false)
    }
  }

  return (
    <DashboardShell
      workspace="host"
      title={event.title}
      subtitle={`${formatISTDate(event.starts_at)} · ${event.venue_name}, ${event.area}`}
      navItems={getHostNavItems(pendingCount)}
      user={{ name: user.display_name, avatar: user.avatar, role: user.role }}
      demoMode={demoMode}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/host">
            <Button size="sm" variant="outline">
              <ArrowLeft aria-hidden="true" className="size-3.5" />
              All Events
            </Button>
          </Link>
          <Link href={`/events/${event.slug}`}>
            <Button size="sm" variant="outline">
              Public Page
            </Button>
          </Link>
        </div>
      }
    >
      <Tabs defaultValue="overview" className="gap-6">
        <TabsList variant="underline">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="tiers">Tickets &amp; Tiers</TabsTrigger>
          <TabsTrigger value="guests">
            Guest List {pendingCount > 0 ? `(${pendingCount})` : ''}
          </TabsTrigger>
          <TabsTrigger value="checkin">Door Check-In</TabsTrigger>
          <TabsTrigger value="earnings">Earnings &amp; Co-hosts</TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview" className="grid gap-6">
          {editingEvent ? (
            <div className="grid gap-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-[var(--fg)]">
                  Edit Event Details
                </h2>
                <Button size="sm" variant="outline" onClick={() => setEditingEvent(false)}>
                  Close editor
                </Button>
              </div>
              <EventEditorForm
                initial={{ ...event, tiers }}
                clubs={clubs}
                onSaved={() => {
                  setEditingEvent(false)
                  router.refresh()
                }}
              />
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
              <div className="grid gap-4 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border)] pb-4">
                  <div className="flex items-center gap-3">
                    <img
                      src={event.cover}
                      alt={event.title}
                      className="size-14 rounded-[var(--radius-sm)] object-cover"
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={event.status === 'published' ? 'success' : 'destructive'}>
                          {event.status}
                        </Badge>
                        {event.is_private ? (
                          <Badge variant="outline">
                            <Lock aria-hidden="true" className="size-3" />
                            Private
                          </Badge>
                        ) : null}
                        {event.approval_required ? (
                          <Badge variant="warning">Approval gated</Badge>
                        ) : null}
                      </div>
                      <p className="mt-1.5 text-xs text-[var(--fg-muted)]">{event.venue_address}</p>
                    </div>
                  </div>
                  <Button size="sm" variant="inverted" onClick={() => setEditingEvent(true)}>
                    Edit event
                  </Button>
                </div>

                {/* Live sales vs capacity */}
                <div className="grid gap-2">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs font-medium text-[var(--fg-muted)]">
                      Ticket sales vs capacity
                    </span>
                    <span className="num text-sm font-semibold text-[var(--fg)]">
                      {event.sold_count} / {event.max_capacity} ({capacityPct}%)
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-raised)]">
                    <div
                      className="h-full rounded-full bg-[var(--accent)]"
                      style={{ width: `${capacityPct}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 divide-y divide-[var(--border)] rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                  <div className="p-3">
                    <p className="text-xs text-[var(--fg-muted)]">Gross sales</p>
                    <p className="num mt-1 font-display text-lg font-semibold text-[var(--fg)]">
                      {moneyAlways(event.gross_paise)}
                    </p>
                  </div>
                  <div className="p-3">
                    <p className="text-xs text-[var(--fg-muted)]">Checked in</p>
                    <p className="num mt-1 font-display text-lg font-semibold text-[var(--fg)]">
                      {event.checked_in_count}
                    </p>
                  </div>
                  <div className="p-3">
                    <p className="text-xs text-[var(--fg-muted)]">Pending review</p>
                    <p className="num mt-1 font-display text-lg font-semibold text-[var(--fg)]">
                      {pendingCount}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid gap-4 self-start">
                {event.is_private ? (
                  <div className="grid gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
                    <h3 className="font-display text-sm font-semibold text-[var(--fg)]">
                      Private Invite Link
                    </h3>
                    <p className="text-xs text-[var(--fg-muted)]">
                      Invite code:{' '}
                      <span className="font-mono font-semibold text-[var(--fg)]">
                        {event.private_invite_code || 'Approval only'}
                      </span>
                    </p>
                    <Button size="sm" variant="outline" onClick={() => void copyInviteLink()}>
                      <Copy aria-hidden="true" className="size-3.5" />
                      Copy invite link
                    </Button>
                  </div>
                ) : null}

                {event.status === 'published' ? (
                  <div className="grid gap-3 rounded-[var(--radius-md)] border border-[color-mix(in_oklch,var(--destructive)_35%,var(--border))] bg-[var(--bg-elevated)] p-5">
                    <div className="flex items-start gap-2.5">
                      <ShieldAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--destructive)]" />
                      <div>
                        <h3 className="font-display text-sm font-semibold text-[var(--fg)]">
                          Cancel Event
                        </h3>
                        <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
                          Voids unredeemed QR passes and reverses held payouts.
                        </p>
                      </div>
                    </div>
                    <Button size="sm" variant="destructive" onClick={() => setCancelOpen(true)}>
                      Cancel event
                    </Button>
                  </div>
                ) : null}
              </div>
            </div>
          )}
        </TabsContent>

        {/* Tickets & Tiers Tab */}
        <TabsContent value="tiers" className="grid gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--fg)]">
                Ticket Tiers
              </h2>
              <p className="text-xs text-[var(--fg-muted)]">
                Inventory allocation and live sell-through per pass type.
              </p>
            </div>
            <Button
              size="sm"
              variant="inverted"
              onClick={() => {
                setTierForm({
                  id: undefined,
                  name: '',
                  price_inr: 1499,
                  quantity: 30,
                  max_per_order: 4,
                  is_vip: false,
                  perks_text: '',
                })
                setTierOpen(true)
              }}
            >
              <Plus aria-hidden="true" className="size-3.5" />
              Add tier
            </Button>
          </div>

          <div className="overflow-x-auto rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)]">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-xs font-normal text-[var(--fg-muted)]">
                  <th className="px-5 py-2.5 font-normal">Tier</th>
                  <th className="num px-4 py-2.5 font-normal">Price</th>
                  <th className="num px-4 py-2.5 font-normal">Sold</th>
                  <th className="num px-4 py-2.5 font-normal">Remaining</th>
                  <th className="num px-4 py-2.5 font-normal">Allocation</th>
                  <th className="px-5 py-2.5 text-right font-normal">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {tiers.map((tier) => (
                  <tr key={tier.id} className="hover:bg-[var(--bg-raised)]/40">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-[var(--fg)]">{tier.name}</span>
                        {tier.is_vip ? <Badge variant="accent">VIP</Badge> : null}
                      </div>
                      {tier.perks.length > 0 ? (
                        <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
                          {tier.perks.join(' · ')}
                        </p>
                      ) : null}
                    </td>
                    <td className="num px-4 py-3.5 text-[var(--fg)]">
                      {moneyAlways(tier.price_paise)}
                    </td>
                    <td className="num px-4 py-3.5 text-[var(--fg)]">{tier.sold_count}</td>
                    <td className="num px-4 py-3.5 text-[var(--fg-muted)]">{tier.remaining}</td>
                    <td className="num px-4 py-3.5 text-[var(--fg)]">{tier.quantity}</td>
                    <td className="px-5 py-3.5 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setTierForm({
                            id: tier.id,
                            name: tier.name,
                            price_inr: Math.round(tier.price_paise / 100),
                            quantity: tier.quantity,
                            max_per_order: tier.max_per_order,
                            is_vip: tier.is_vip,
                            perks_text: tier.perks.join(', '),
                          })
                          setTierOpen(true)
                        }}
                      >
                        Edit
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </TabsContent>

        {/* Guest List Tab */}
        <TabsContent value="guests" className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(['all', 'requested', 'confirmed', 'declined'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setGuestFilter(status)}
                  className={
                    guestFilter === status
                      ? 'min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--fg)] bg-[var(--fg)] px-3 text-xs font-medium text-[var(--bg)]'
                      : 'min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--border-bright)] px-3 text-xs font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]'
                  }
                >
                  {status === 'all' ? 'All guests' : status[0].toUpperCase() + status.slice(1)}
                </button>
              ))}
              <Input
                value={guestSearch}
                onChange={(e) => setGuestSearch(e.target.value)}
                placeholder="Search guest or order ID..."
                className="min-h-[44px] w-full text-base sm:w-56 sm:text-sm"
              />
            </div>

            <a href={`/api/host/guests?eventId=${encodeURIComponent(event.id)}`}>
              <Button size="sm" variant="outline">
                <Download aria-hidden="true" className="size-3.5" />
                Export CSV
              </Button>
            </a>
          </div>

          <div className="overflow-x-auto rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)]">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-xs font-normal text-[var(--fg-muted)]">
                  <th className="px-5 py-2.5 font-normal">Guest</th>
                  <th className="px-4 py-2.5 font-normal">Tier</th>
                  <th className="px-4 py-2.5 font-normal">Status</th>
                  <th className="num px-4 py-2.5 font-normal">Qty</th>
                  <th className="num px-4 py-2.5 font-normal">Total</th>
                  <th className="num px-4 py-2.5 font-normal">Checked In</th>
                  <th className="px-5 py-2.5 text-right font-normal">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {filteredGuests.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-8 text-center text-xs text-[var(--fg-muted)]">
                      No matching guest orders.
                    </td>
                  </tr>
                ) : (
                  filteredGuests.map((g) => (
                    <tr key={g.order_id} className="hover:bg-[var(--bg-raised)]/40">
                      <td className="px-5 py-3">
                        <p className="font-medium text-[var(--fg)]">{g.attendee_name}</p>
                        <p className="text-xs text-[var(--fg-muted)]">
                          {g.attendee_instagram || g.attendee_phone || g.order_id}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--fg-muted)]">
                        {g.vip_table_name || g.tier_name || 'General'}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            g.status === 'confirmed'
                              ? 'success'
                              : g.status === 'requested'
                                ? 'warning'
                                : g.status === 'declined'
                                  ? 'destructive'
                                  : 'default'
                          }
                        >
                          {g.status}
                        </Badge>
                      </td>
                      <td className="num px-4 py-3 text-[var(--fg)]">{g.quantity}</td>
                      <td className="num px-4 py-3 text-[var(--fg)]">
                        {moneyAlways(g.total_paise)}
                      </td>
                      <td className="num px-4 py-3 text-[var(--fg-muted)]">
                        {g.checked_in_count} / {g.ticket_count}
                      </td>
                      <td className="px-5 py-3 text-right">
                        {g.status === 'requested' ? (
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="inverted"
                              loading={busyOrderId === g.order_id}
                              onClick={() => void handleGuestDecision(g.order_id, true)}
                            >
                              <Check aria-hidden="true" className="size-3.5" />
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busyOrderId === g.order_id}
                              onClick={() => void handleGuestDecision(g.order_id, false)}
                            >
                              <X aria-hidden="true" className="size-3.5" />
                              Decline
                            </Button>
                          </div>
                        ) : (
                          <span className="font-mono text-xs text-[var(--fg-subtle)]">
                            {g.order_id.slice(0, 10)}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </TabsContent>

        {/* Door Check-In Tab */}
        <TabsContent value="checkin" className="grid gap-6">
          <QrScannerPanel
            eventId={event.id}
            eventTitle={event.title}
            initialTotal={tickets.filter((t) => t.status === 'valid' || t.status === 'checked_in').length}
            initialCheckedIn={tickets.filter((t) => t.status === 'checked_in').length}
            onCheckInSuccess={() => router.refresh()}
          />

          {tickets.length > 0 ? (
            <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
                <h3 className="font-display text-sm font-semibold text-[var(--fg)]">
                  Issued Door Passes ({tickets.length})
                </h3>
                <span className="text-xs text-[var(--fg-muted)]">
                  Copy a token to test manual or offline scanning
                </span>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {tickets.slice(0, 8).map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-[var(--fg)]">
                        {t.attendee_name}
                      </p>
                      <p className="truncate font-mono text-[11px] text-[var(--fg-muted)]">
                        {t.qr_code.slice(0, 26)}…
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={t.status === 'checked_in' ? 'success' : 'default'}>
                        {t.status}
                      </Badge>
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(t.qr_code)
                          toast({ title: 'QR token copied', variant: 'success' })
                        }}
                        aria-label={`Copy token for ${t.attendee_name}`}
                        className="inline-flex size-11 items-center justify-center rounded-[6px] border border-[var(--border)] text-[var(--fg-muted)] hover:text-[var(--fg)]"
                      >
                        <Copy aria-hidden="true" className="size-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </TabsContent>

        {/* Earnings & Co-hosts Tab */}
        <TabsContent value="earnings" className="grid gap-6 lg:grid-cols-2">
          <div className="grid gap-4 self-start rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
            <h2 className="font-display text-base font-semibold text-[var(--fg)]">
              Settlement Breakdown
            </h2>
            <div className="grid divide-y divide-[var(--border)] text-sm">
              <div className="flex items-center justify-between py-2.5">
                <span className="text-[var(--fg-muted)]">Gross ticket sales</span>
                <span className="num font-medium text-[var(--fg)]">
                  {moneyAlways(event.gross_paise)}
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-[var(--fg-muted)]">dwn2night platform fee</span>
                <span className="num text-[var(--fg-muted)]">
                  -{moneyAlways(event.platform_fee_paise)}
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-[var(--fg-muted)]">Razorpay gateway pass-through</span>
                <span className="num text-[var(--fg-muted)]">
                  {moneyAlways(event.gateway_fee_paise)}
                </span>
              </div>
              <div className="flex items-center justify-between pt-3 font-semibold">
                <span className="text-[var(--fg)]">Net host payout</span>
                <span className="num font-display text-lg text-[var(--fg)]">
                  {moneyAlways(event.net_paise)}
                </span>
              </div>
            </div>
          </div>

          <div className="grid gap-4 self-start rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--fg)]">
                Co-host Invite
              </h2>
              <p className="text-xs text-[var(--fg-muted)]">
                Invite a Mumbai co-organizer or door lead by @username or email.
              </p>
            </div>
            <Input
              label="Co-host handle or email"
              placeholder="@zoya_pali or host@dwn2night.in"
              value={cohostHandle}
              onChange={(e) => setCohostHandle(e.target.value)}
            />
            <Input
              label="Note (optional)"
              placeholder="Managing door check-in from 10 PM"
              value={cohostNote}
              onChange={(e) => setCohostNote(e.target.value)}
            />
            <Button
              variant="inverted"
              loading={invitingCohost}
              disabled={!cohostHandle.trim()}
              onClick={() => void handleInviteCohost()}
            >
              <Send aria-hidden="true" className="size-3.5" />
              Send co-host invite
            </Button>
          </div>
        </TabsContent>
      </Tabs>

      {/* Tier Editor Dialog */}
      <Dialog open={tierOpen} onOpenChange={setTierOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tierForm.id ? 'Edit ticket tier' : 'Add ticket tier'}</DialogTitle>
            <DialogDescription>
              Update ticket pricing, allocation, and VIP perks.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <Input
              label="Tier name"
              value={tierForm.name}
              onChange={(e) => setTierForm((f) => ({ ...f, name: e.target.value }))}
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Price (INR)"
                type="number"
                min={0}
                value={tierForm.price_inr}
                onChange={(e) =>
                  setTierForm((f) => ({ ...f, price_inr: Number(e.target.value) || 0 }))
                }
              />
              <Input
                label="Quantity"
                type="number"
                min={1}
                value={tierForm.quantity}
                onChange={(e) =>
                  setTierForm((f) => ({ ...f, quantity: Number(e.target.value) || 1 }))
                }
              />
            </div>
            <Input
              label="Perks (comma-separated)"
              value={tierForm.perks_text}
              onChange={(e) => setTierForm((f) => ({ ...f, perks_text: e.target.value }))}
            />
            <Checkbox
              label="VIP tier"
              checked={tierForm.is_vip}
              onChange={(e) => setTierForm((f) => ({ ...f, is_vip: e.target.checked }))}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTierOpen(false)}>
              Cancel
            </Button>
            <Button variant="inverted" loading={savingTier} onClick={() => void handleSaveTier()}>
              Save tier
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel Confirmation Dialog */}
      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel {event.title}?</DialogTitle>
            <DialogDescription>
              This marks the event as cancelled, voids all unredeemed QR passes, and reverses held payouts.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelOpen(false)}>
              Keep event live
            </Button>
            <Button variant="destructive" loading={cancelling} onClick={() => void handleCancelEvent()}>
              Confirm cancellation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardShell>
  )
}
