'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  Check,
  Download,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import { EventEditorForm } from '@/components/host/EventEditorForm'
import { DashboardShell } from '@/components/layout/DashboardShell'
import { QrScannerPanel } from '@/components/shared/QrScannerPanel'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useToast } from '@/components/ui/toast'
import type { HostEventDetailData } from '@/lib/dashboard-data'
import { formatISTDate, moneyAlways, type Profile } from '@/lib/types'
import { getClubNavItems } from './ClubOverviewClient'

export interface ClubEventManageClientProps {
  user: Profile
  demoMode: boolean
  detail: HostEventDetailData
  clubs: Array<{ id: string; name: string; area: string; address: string }>
}

export function ClubEventManageClient({
  user,
  demoMode,
  detail,
  clubs,
}: ClubEventManageClientProps) {
  const router = useRouter()
  const { toast } = useToast()

  const [event] = useState(detail.event)
  const [tiers] = useState(detail.tiers)
  const [guests, setGuests] = useState(detail.guests)
  const [tickets] = useState(detail.tickets)
  const [vipTables, setVipTables] = useState(detail.vipTables)
  const [promoters, setPromoters] = useState(detail.promoters)
  const [staff, setStaff] = useState(detail.staff)
  const [discountCodes, setDiscountCodes] = useState(detail.discountCodes)

  const [editingEvent, setEditingEvent] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  // VIP Table CRUD dialog
  const [vipOpen, setVipOpen] = useState(false)
  const [vipForm, setVipForm] = useState({
    id: undefined as string | undefined,
    name: '',
    min_spend_inr: 35000,
    max_guests: 8,
    slots: 3,
    deposit_inr: 10000,
    perks_text: 'Dedicated server, Priority entry',
  })

  // Discount Code CRUD dialog
  const [codeOpen, setCodeOpen] = useState(false)
  const [codeForm, setCodeForm] = useState({
    id: undefined as string | undefined,
    code: '',
    discount_type: 'percent' as 'percent' | 'flat',
    discount_value: 15,
    max_uses: 100,
  })

  // Staff quick invite
  const [staffInvite, setStaffInvite] = useState('')
  const [staffRole, setStaffRole] = useState<'scanner' | 'manager' | 'promoter_manager'>('scanner')

  const clubId = event.club_id || clubs[0]?.id || ''
  const vipBookings = guests.filter((g) => g.order_type === 'vip_table')
  const ticketGuests = guests.filter((g) => g.order_type !== 'vip_table')

  const saveVipTable = async () => {
    if (!clubId) {
      toast({ title: 'No club associated with this event', variant: 'destructive' })
      return
    }
    setBusyId('save-vip')
    try {
      const res = await fetch('/api/club', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save-vip-table',
          id: vipForm.id,
          clubId,
          eventId: event.id,
          name: vipForm.name,
          min_spend_paise: Math.round(vipForm.min_spend_inr * 100),
          max_guests: vipForm.max_guests,
          slots: vipForm.slots,
          deposit_paise: Math.round(vipForm.deposit_inr * 100),
          perks: vipForm.perks_text
            .split(',')
            .map((p) => p.trim())
            .filter(Boolean),
        }),
      })
      const data = (await res.json()) as { id?: string; error?: string }
      if (!res.ok) throw new Error(data.error || 'Could not save VIP table.')
      toast({ title: 'VIP table saved', variant: 'success' })
      setVipOpen(false)
      router.refresh()
      const refreshed = await fetch(`/api/host?eventId=${encodeURIComponent(event.id)}`)
      if (refreshed.ok) {
        const d = (await refreshed.json()) as HostEventDetailData
        setVipTables(d.vipTables)
      }
    } catch (err) {
      toast({ title: 'Save failed', description: (err as Error).message, variant: 'destructive' })
    } finally {
      setBusyId(null)
    }
  }

  const deleteVipTable = async (id: string) => {
    setBusyId(id)
    try {
      const res = await fetch('/api/club', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete-vip-table', id, clubId }),
      })
      const data = (await res.json()) as { error?: string }
      if (!res.ok) throw new Error(data.error || 'Delete failed.')
      setVipTables((prev) => prev.filter((t) => t.id !== id))
      toast({ title: 'VIP table removed', variant: 'default' })
    } catch (err) {
      toast({ title: 'Cannot remove', description: (err as Error).message, variant: 'destructive' })
    } finally {
      setBusyId(null)
    }
  }

  const handleVipDecision = async (orderId: string, decision: 'confirm' | 'decline') => {
    setBusyId(orderId)
    try {
      const res = await fetch('/api/club', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'vip-request-action', orderId, decision }),
      })
      const data = (await res.json()) as { status?: string; error?: string }
      if (!res.ok) throw new Error(data.error || 'Action failed.')
      setGuests((prev) =>
        prev.map((g) =>
          g.order_id === orderId ? { ...g, status: (data.status as typeof g.status) || g.status } : g
        )
      )
      toast({ title: `VIP reservation ${data.status}`, variant: 'success' })
      router.refresh()
    } catch (err) {
      toast({ title: 'Update failed', description: (err as Error).message, variant: 'destructive' })
    } finally {
      setBusyId(null)
    }
  }

  const saveDiscountCode = async () => {
    if (!clubId) return
    setBusyId('save-code')
    try {
      const rawValue =
        codeForm.discount_type === 'flat'
          ? Math.round(codeForm.discount_value * 100)
          : codeForm.discount_value
      const res = await fetch('/api/club', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save-discount-code',
          id: codeForm.id,
          clubId,
          eventId: event.id,
          code: codeForm.code,
          discount_type: codeForm.discount_type,
          discount_value: rawValue,
          max_uses: codeForm.max_uses,
        }),
      })
      const data = (await res.json()) as { error?: string }
      if (!res.ok) throw new Error(data.error || 'Could not save discount code.')
      toast({ title: 'Discount code saved', variant: 'success' })
      setCodeOpen(false)
      const refreshed = await fetch(`/api/host?eventId=${encodeURIComponent(event.id)}`)
      if (refreshed.ok) {
        const d = (await refreshed.json()) as HostEventDetailData
        setDiscountCodes(d.discountCodes)
      }
    } catch (err) {
      toast({ title: 'Save failed', description: (err as Error).message, variant: 'destructive' })
    } finally {
      setBusyId(null)
    }
  }

  const toggleDiscountCode = async (id: string, active: boolean) => {
    setBusyId(id)
    try {
      const res = await fetch('/api/club', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'toggle-discount-code', id, clubId, active }),
      })
      if (!res.ok) throw new Error('Update failed.')
      setDiscountCodes((prev) => prev.map((c) => (c.id === id ? { ...c, active } : c)))
    } catch (err) {
      toast({ title: 'Failed', description: (err as Error).message, variant: 'destructive' })
    } finally {
      setBusyId(null)
    }
  }

  const inviteStaff = async () => {
    if (!staffInvite.trim() || !clubId) return
    setBusyId('invite-staff')
    try {
      const res = await fetch('/api/club', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'invite-staff',
          clubId,
          inviteEmailOrUsername: staffInvite,
          role: staffRole,
        }),
      })
      const data = (await res.json()) as { error?: string }
      if (!res.ok) throw new Error(data.error || 'Invite failed.')
      toast({ title: 'Staff member invited', variant: 'success' })
      setStaffInvite('')
      const refreshed = await fetch(`/api/host?eventId=${encodeURIComponent(event.id)}`)
      if (refreshed.ok) {
        const d = (await refreshed.json()) as HostEventDetailData
        setStaff(d.staff)
      }
    } catch (err) {
      toast({ title: 'Invite failed', description: (err as Error).message, variant: 'destructive' })
    } finally {
      setBusyId(null)
    }
  }

  const togglePromoterStatus = async (p: (typeof promoters)[number]) => {
    const nextStatus = p.status === 'active' ? 'suspended' : 'active'
    setBusyId(p.id)
    try {
      const res = await fetch('/api/club', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update-promoter',
          clubId,
          promoterId: p.id,
          status: nextStatus,
          commission_bps: p.commission_bps,
          tier: p.tier,
        }),
      })
      if (!res.ok) throw new Error('Could not update promoter.')
      setPromoters((prev) =>
        prev.map((item) => (item.id === p.id ? { ...item, status: nextStatus } : item))
      )
      toast({ title: `${p.display_name} set to ${nextStatus}`, variant: 'success' })
    } catch (err) {
      toast({ title: 'Update failed', description: (err as Error).message, variant: 'destructive' })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <DashboardShell
      workspace="club"
      title={event.title}
      subtitle={`${event.club_name || event.venue_name} · ${formatISTDate(event.starts_at)}`}
      navItems={getClubNavItems(0)}
      user={{ name: user.display_name, avatar: user.avatar, role: user.role }}
      demoMode={demoMode}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/club">
            <Button size="sm" variant="outline">
              <ArrowLeft aria-hidden="true" className="size-3.5" />
              Club Portal
            </Button>
          </Link>
          <a href={`/api/host/guests?eventId=${encodeURIComponent(event.id)}`}>
            <Button size="sm" variant="outline">
              <Download aria-hidden="true" className="size-3.5" />
              Export CSV
            </Button>
          </a>
        </div>
      }
    >
      <Tabs defaultValue="vip" className="gap-6">
        <TabsList variant="underline">
          <TabsTrigger value="vip">VIP Tables ({vipTables.length})</TabsTrigger>
          <TabsTrigger value="checkin">Door Check-In</TabsTrigger>
          <TabsTrigger value="guests">Guests &amp; Tiers</TabsTrigger>
          <TabsTrigger value="promoters">Promoters &amp; Codes</TabsTrigger>
          <TabsTrigger value="details">Edit Event</TabsTrigger>
        </TabsList>

        {/* VIP Tables CRUD + Reservation Inbox */}
        <TabsContent value="vip" className="grid gap-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--fg)]">
                VIP Bottle Tables
              </h2>
              <p className="text-xs text-[var(--fg-muted)]">
                Configure minimum spend, guest count, deposits, and live slot inventory.
              </p>
            </div>
            <Button
              size="sm"
              variant="inverted"
              onClick={() => {
                setVipForm({
                  id: undefined,
                  name: '',
                  min_spend_inr: 40000,
                  max_guests: 8,
                  slots: 3,
                  deposit_inr: 10000,
                  perks_text: 'Dedicated server, Express lane',
                })
                setVipOpen(true)
              }}
            >
              <Plus aria-hidden="true" className="size-3.5" />
              Add VIP Table
            </Button>
          </div>

          <div className="overflow-x-auto rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)]">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-xs font-normal text-[var(--fg-muted)]">
                  <th className="px-5 py-2.5 font-normal">Table</th>
                  <th className="num px-4 py-2.5 font-normal">Max Guests</th>
                  <th className="num px-4 py-2.5 font-normal">Min Spend</th>
                  <th className="num px-4 py-2.5 font-normal">Deposit</th>
                  <th className="num px-4 py-2.5 font-normal">Booked / Slots</th>
                  <th className="px-5 py-2.5 text-right font-normal">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {vipTables.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-xs text-[var(--fg-muted)]">
                      No VIP tables configured for this event yet.
                    </td>
                  </tr>
                ) : (
                  vipTables.map((tbl) => (
                    <tr key={tbl.id} className="hover:bg-[var(--bg-raised)]/40">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-[var(--fg)]">{tbl.name}</p>
                        {tbl.perks.length > 0 ? (
                          <p className="text-xs text-[var(--fg-muted)]">{tbl.perks.join(' · ')}</p>
                        ) : null}
                      </td>
                      <td className="num px-4 py-3.5 text-[var(--fg)]">{tbl.max_guests}</td>
                      <td className="num px-4 py-3.5 text-[var(--fg)]">
                        {moneyAlways(tbl.min_spend_paise)}
                      </td>
                      <td className="num px-4 py-3.5 text-[var(--fg)]">
                        {moneyAlways(tbl.deposit_paise)}
                      </td>
                      <td className="num px-4 py-3.5 text-[var(--fg)]">
                        {tbl.booked_slots} <span className="text-[var(--fg-muted)]">/ {tbl.slots}</span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setVipForm({
                                id: tbl.id,
                                name: tbl.name,
                                min_spend_inr: Math.round(tbl.min_spend_paise / 100),
                                max_guests: tbl.max_guests,
                                slots: tbl.slots,
                                deposit_inr: Math.round(tbl.deposit_paise / 100),
                                perks_text: tbl.perks.join(', '),
                              })
                              setVipOpen(true)
                            }}
                          >
                            Edit
                          </Button>
                          {tbl.booked_slots === 0 ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busyId === tbl.id}
                              onClick={() => void deleteVipTable(tbl.id)}
                            >
                              <Trash2 aria-hidden="true" className="size-3.5 text-[var(--destructive)]" />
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

          {/* VIP Reservation Inbox for this event */}
          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)]">
            <div className="border-b border-[var(--border)] px-5 py-3.5">
              <h3 className="font-display text-sm font-semibold text-[var(--fg)]">
                VIP Table Bookings ({vipBookings.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-left text-xs font-normal text-[var(--fg-muted)]">
                    <th className="px-5 py-2.5 font-normal">Guest</th>
                    <th className="px-4 py-2.5 font-normal">Table</th>
                    <th className="px-4 py-2.5 font-normal">Status</th>
                    <th className="num px-4 py-2.5 font-normal">Deposit</th>
                    <th className="px-5 py-2.5 text-right font-normal">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {vipBookings.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-6 text-center text-xs text-[var(--fg-muted)]">
                        No VIP bookings yet for this event.
                      </td>
                    </tr>
                  ) : (
                    vipBookings.map((b) => (
                      <tr key={b.order_id}>
                        <td className="px-5 py-3">
                          <p className="font-medium text-[var(--fg)]">{b.attendee_name}</p>
                          <p className="text-xs text-[var(--fg-muted)]">{b.attendee_phone || b.order_id}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-[var(--fg-muted)]">
                          {b.vip_table_name || 'VIP Table'}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={b.status === 'confirmed' ? 'success' : b.status === 'declined' ? 'destructive' : 'warning'}>
                            {b.status}
                          </Badge>
                        </td>
                        <td className="num px-4 py-3 text-[var(--fg)]">{moneyAlways(b.total_paise)}</td>
                        <td className="px-5 py-3 text-right">
                          <div className="inline-flex gap-1.5">
                            {b.status !== 'confirmed' && b.status !== 'declined' ? (
                              <Button
                                size="sm"
                                variant="inverted"
                                loading={busyId === b.order_id}
                                onClick={() => void handleVipDecision(b.order_id, 'confirm')}
                              >
                                <Check aria-hidden="true" className="size-3.5" />
                                Confirm
                              </Button>
                            ) : null}
                            {b.status !== 'declined' ? (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busyId === b.order_id}
                                onClick={() => void handleVipDecision(b.order_id, 'decline')}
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
          </div>
        </TabsContent>

        {/* Door Check-In */}
        <TabsContent value="checkin">
          <QrScannerPanel
            eventId={event.id}
            eventTitle={event.title}
            initialTotal={tickets.filter((t) => t.status === 'valid' || t.status === 'checked_in').length}
            initialCheckedIn={tickets.filter((t) => t.status === 'checked_in').length}
            onCheckInSuccess={() => router.refresh()}
          />
        </TabsContent>

        {/* Guests & Tiers */}
        <TabsContent value="guests" className="grid gap-6">
          <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)]">
            <div className="border-b border-[var(--border)] px-5 py-3.5">
              <h2 className="font-display text-sm font-semibold text-[var(--fg)]">
                Ticket Tiers ({tiers.length})
              </h2>
            </div>
            <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-xs font-normal text-[var(--fg-muted)]">
                  <th className="px-5 py-2.5 font-normal">Tier</th>
                  <th className="num px-4 py-2.5 font-normal">Price</th>
                  <th className="num px-4 py-2.5 font-normal">Sold</th>
                  <th className="num px-5 py-2.5 font-normal">Allocation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {tiers.map((t) => (
                  <tr key={t.id}>
                    <td className="px-5 py-3 font-medium text-[var(--fg)]">{t.name}</td>
                    <td className="num px-4 py-3 text-[var(--fg)]">{moneyAlways(t.price_paise)}</td>
                    <td className="num px-4 py-3 text-[var(--fg)]">{t.sold_count}</td>
                    <td className="num px-5 py-3 text-[var(--fg-muted)]">{t.quantity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>

          <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-5 py-3.5">
              <h2 className="font-display text-sm font-semibold text-[var(--fg)]">
                Ticket Orders ({ticketGuests.length})
              </h2>
              <a href={`/api/host/guests?eventId=${encodeURIComponent(event.id)}`}>
                <Button size="sm" variant="outline">
                  <Download aria-hidden="true" className="size-3.5" />
                  CSV
                </Button>
              </a>
            </div>
            <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-xs font-normal text-[var(--fg-muted)]">
                  <th className="px-5 py-2.5 font-normal">Guest</th>
                  <th className="px-4 py-2.5 font-normal">Tier</th>
                  <th className="px-4 py-2.5 font-normal">Status</th>
                  <th className="num px-4 py-2.5 font-normal">Qty</th>
                  <th className="num px-5 py-2.5 font-normal">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {ticketGuests.map((g) => (
                  <tr key={g.order_id}>
                    <td className="px-5 py-3 font-medium text-[var(--fg)]">{g.attendee_name}</td>
                    <td className="px-4 py-3 text-xs text-[var(--fg-muted)]">{g.tier_name || 'Standard'}</td>
                    <td className="px-4 py-3">
                      <Badge variant={g.status === 'confirmed' ? 'success' : 'default'}>{g.status}</Badge>
                    </td>
                    <td className="num px-4 py-3 text-[var(--fg)]">{g.quantity}</td>
                    <td className="num px-5 py-3 text-[var(--fg)]">{moneyAlways(g.total_paise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>
        </TabsContent>

        {/* Promoters, Staff & Discount Codes */}
        <TabsContent value="promoters" className="grid gap-6">
          {/* Discount Codes CRUD */}
          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-3.5">
              <div>
                <h2 className="font-display text-sm font-semibold text-[var(--fg)]">
                  Discount Codes
                </h2>
                <p className="text-xs text-[var(--fg-muted)]">
                  Promo codes applied at checkout for this club and event.
                </p>
              </div>
              <Button
                size="sm"
                variant="inverted"
                onClick={() => {
                  setCodeForm({
                    id: undefined,
                    code: '',
                    discount_type: 'percent',
                    discount_value: 15,
                    max_uses: 100,
                  })
                  setCodeOpen(true)
                }}
              >
                <Plus aria-hidden="true" className="size-3.5" />
                New code
              </Button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-left text-xs font-normal text-[var(--fg-muted)]">
                    <th className="px-5 py-2.5 font-normal">Code</th>
                    <th className="px-4 py-2.5 font-normal">Discount</th>
                    <th className="num px-4 py-2.5 font-normal">Used / Limit</th>
                    <th className="px-4 py-2.5 font-normal">Status</th>
                    <th className="px-5 py-2.5 text-right font-normal">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {discountCodes.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-6 text-center text-xs text-[var(--fg-muted)]">
                        No event discount codes yet.
                      </td>
                    </tr>
                  ) : (
                    discountCodes.map((dc) => (
                      <tr key={dc.id}>
                        <td className="px-5 py-3 font-mono text-xs font-semibold text-[var(--fg)]">
                          {dc.code}
                        </td>
                        <td className="num px-4 py-3 text-xs text-[var(--fg)]">
                          {dc.discount_type === 'percent'
                            ? `${dc.discount_value}% off`
                            : `${moneyAlways(dc.discount_value)} off`}
                        </td>
                        <td className="num px-4 py-3 text-xs text-[var(--fg-muted)]">
                          {dc.used_count} / {dc.max_uses ?? '∞'}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={dc.active ? 'success' : 'default'}>
                            {dc.active ? 'active' : 'paused'}
                          </Badge>
                        </td>
                        <td className="px-5 py-3 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busyId === dc.id}
                            onClick={() => void toggleDiscountCode(dc.id, !dc.active)}
                          >
                            {dc.active ? 'Pause' : 'Enable'}
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Promoters */}
          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)]">
            <div className="border-b border-[var(--border)] px-5 py-3.5">
              <h2 className="font-display text-sm font-semibold text-[var(--fg)]">
                Promoters &amp; Referrals
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-left text-xs font-normal text-[var(--fg-muted)]">
                    <th className="px-5 py-2.5 font-normal">Promoter</th>
                    <th className="px-4 py-2.5 font-normal">Code</th>
                    <th className="num px-4 py-2.5 font-normal">Rate</th>
                    <th className="num px-4 py-2.5 font-normal">Orders</th>
                    <th className="num px-4 py-2.5 font-normal">Commission</th>
                    <th className="px-5 py-2.5 text-right font-normal">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {promoters.map((p) => (
                    <tr key={p.id}>
                      <td className="px-5 py-3 font-medium text-[var(--fg)]">{p.display_name}</td>
                      <td className="px-4 py-3 font-mono text-xs text-[var(--fg)]">{p.referral_code}</td>
                      <td className="num px-4 py-3 text-xs text-[var(--fg-muted)]">
                        {(p.commission_bps / 100).toFixed(1)}%
                      </td>
                      <td className="num px-4 py-3 text-[var(--fg)]">{p.orders_count}</td>
                      <td className="num px-4 py-3 text-[var(--fg)]">
                        {moneyAlways(p.commission_paise)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyId === p.id}
                          onClick={() => void togglePromoterStatus(p)}
                        >
                          {p.status}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Club Staff Quick Access */}
          <div className="grid gap-4 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
            <h2 className="font-display text-sm font-semibold text-[var(--fg)]">
              Door Staff &amp; Managers ({staff.length})
            </h2>
            <div className="flex flex-wrap items-end gap-2">
              <Input
                label="Invite by @username or email"
                placeholder="@rohan_scanner"
                value={staffInvite}
                onChange={(e) => setStaffInvite(e.target.value)}
                containerClassName="flex-1 min-w-[200px]"
              />
              <Select
                label="Role"
                value={staffRole}
                onChange={(e) =>
                  setStaffRole(e.target.value as 'scanner' | 'manager' | 'promoter_manager')
                }
                options={[
                  { value: 'scanner', label: 'Door Scanner' },
                  { value: 'manager', label: 'Club Manager' },
                  { value: 'promoter_manager', label: 'Promoter Manager' },
                ]}
              />
              <Button variant="inverted" loading={busyId === 'invite-staff'} onClick={inviteStaff}>
                Invite staff
              </Button>
            </div>
          </div>
        </TabsContent>

        {/* Edit Event */}
        <TabsContent value="details">
          {editingEvent ? (
            <EventEditorForm
              initial={{ ...event, tiers }}
              clubs={clubs}
              redirectBase="/club"
              onSaved={() => {
                setEditingEvent(false)
                router.refresh()
              }}
            />
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--fg)]">
                  Event Configuration
                </h2>
                <p className="text-xs text-[var(--fg-muted)]">
                  Update schedule, venue address, capacity, cover, or ticket tiers.
                </p>
              </div>
              <Button variant="inverted" onClick={() => setEditingEvent(true)}>
                Open editor
              </Button>
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* VIP Table Dialog */}
      <Dialog open={vipOpen} onOpenChange={setVipOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{vipForm.id ? 'Edit VIP table' : 'Create VIP table'}</DialogTitle>
            <DialogDescription>
              Set minimum spend, guest capacity, booking deposit, and included perks.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <Input
              label="Table name"
              placeholder="e.g. Main Console VIP Booth"
              value={vipForm.name}
              onChange={(e) => setVipForm((f) => ({ ...f, name: e.target.value }))}
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Min spend (INR)"
                type="number"
                value={vipForm.min_spend_inr}
                onChange={(e) =>
                  setVipForm((f) => ({ ...f, min_spend_inr: Number(e.target.value) || 0 }))
                }
              />
              <Input
                label="Booking deposit (INR)"
                type="number"
                value={vipForm.deposit_inr}
                onChange={(e) =>
                  setVipForm((f) => ({ ...f, deposit_inr: Number(e.target.value) || 0 }))
                }
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Max guests"
                type="number"
                min={1}
                value={vipForm.max_guests}
                onChange={(e) =>
                  setVipForm((f) => ({ ...f, max_guests: Number(e.target.value) || 1 }))
                }
              />
              <Input
                label="Available slots"
                type="number"
                min={1}
                value={vipForm.slots}
                onChange={(e) =>
                  setVipForm((f) => ({ ...f, slots: Number(e.target.value) || 1 }))
                }
              />
            </div>
            <Input
              label="Perks (comma-separated)"
              value={vipForm.perks_text}
              onChange={(e) => setVipForm((f) => ({ ...f, perks_text: e.target.value }))}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setVipOpen(false)}>
              Cancel
            </Button>
            <Button variant="inverted" loading={busyId === 'save-vip'} onClick={saveVipTable}>
              Save VIP table
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Discount Code Dialog */}
      <Dialog open={codeOpen} onOpenChange={setCodeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Discount Code</DialogTitle>
            <DialogDescription>
              Discount codes apply before platform and gateway fees at checkout.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <Input
              label="Code"
              placeholder="KITTYSU15"
              className="font-mono uppercase"
              value={codeForm.code}
              onChange={(e) => setCodeForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
            />
            <div className="grid grid-cols-2 gap-3">
              <Select
                label="Type"
                value={codeForm.discount_type}
                onChange={(e) =>
                  setCodeForm((f) => ({
                    ...f,
                    discount_type: e.target.value as 'percent' | 'flat',
                  }))
                }
                options={[
                  { value: 'percent', label: 'Percentage (%)' },
                  { value: 'flat', label: 'Flat INR (₹)' },
                ]}
              />
              <Input
                label={codeForm.discount_type === 'percent' ? 'Percent (%)' : 'Amount (INR)'}
                type="number"
                min={1}
                value={codeForm.discount_value}
                onChange={(e) =>
                  setCodeForm((f) => ({ ...f, discount_value: Number(e.target.value) || 1 }))
                }
              />
            </div>
            <Input
              label="Max uses"
              type="number"
              min={1}
              value={codeForm.max_uses}
              onChange={(e) =>
                setCodeForm((f) => ({ ...f, max_uses: Number(e.target.value) || 1 }))
              }
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCodeOpen(false)}>
              Cancel
            </Button>
            <Button variant="inverted" loading={busyId === 'save-code'} onClick={saveDiscountCode}>
              Save code
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardShell>
  )
}
