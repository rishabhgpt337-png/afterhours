'use client'

import { useEffect, useMemo, useState, type FormEvent } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowRight,
  CalendarPlus,
  Check,
  Clock,
  Copy,
  Download,
  Lock,
  MapPin,
  QrCode,
  RefreshCw,
  Send,
  ShieldCheck,
  Ticket as TicketIcon,
  Unlock,
  WifiOff,
} from 'lucide-react'
import { triggerHaptic } from '@/lib/haptics'
import {
  formatISTDate,
  formatISTTime,
  money,
  moneyAlways,
  type OrderStatus,
  type OrderType,
  type TicketStatus,
} from '@/lib/types'
import {
  Badge,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Input,
  Panel,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { useToast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'
import { getPhotoFallback, StickerBadge, TapeStrip } from '@/components/shared/FlyerPrimitives'
import { AccountNav } from './AccountNav'

const OFFLINE_STORAGE_KEY = 'afterhours_offline_tickets_v1'

export interface WalletTicket {
  id: string
  order_id: string
  event_id: string
  tier_id: string | null
  attendee_name: string
  attendee_email: string | null
  attendee_phone: string | null
  qr_code: string
  qr_data_url: string
  status: TicketStatus
  checked_in_at: string | null
  transfer_token: string | null
  order_status: OrderStatus
  order_type: OrderType
  total_paise: number
  event_title: string
  event_slug: string
  starts_at: string
  ends_at: string | null
  venue_name: string
  venue_address: string
  area: string
  city: string
  cover: string
  is_private: boolean
  event_status: string
  refund_policy_bps: number
  refund_deadline_hours: number
  tier_name: string
  is_vip: boolean
}

export interface WalletRequest {
  id: string
  event_id: string
  club_id: string | null
  tier_id: string | null
  vip_table_id: string | null
  order_type: OrderType
  status: OrderStatus
  quantity: number
  total_paise: number
  expires_at: string | null
  created_at: string
  event_title: string
  event_slug: string
  starts_at: string
  ends_at: string | null
  venue_name: string
  area: string
  city: string
  cover: string
  is_private: boolean
  tier_name: string | null
  vip_table_name: string | null
}

function isOptimizableSrc(src: string): boolean {
  if (src.startsWith('/')) return true
  try {
    return new URL(src).hostname === 'images.unsplash.com'
  } catch {
    return false
  }
}

function isTicketPast(ticket: WalletTicket): boolean {
  if (ticket.event_status === 'completed') return true
  const endMs = ticket.ends_at
    ? new Date(ticket.ends_at).getTime()
    : new Date(ticket.starts_at).getTime() + 4 * 3600 * 1000
  return endMs <= Date.now()
}

function getTicketStatusMeta(ticket: WalletTicket): {
  label: string
  tone: 'acid' | 'orange' | 'pink' | 'ink'
} {
  if (ticket.status === 'checked_in') {
    const timeStr = ticket.checked_in_at ? formatISTTime(ticket.checked_in_at) : ''
    return {
      label: timeStr ? `Checked In ${timeStr}` : 'Checked In',
      tone: 'orange',
    }
  }
  if (ticket.status === 'valid') return { label: 'Valid Pass', tone: 'acid' }
  if (ticket.status === 'transferred') return { label: 'Transferred', tone: 'ink' }
  if (ticket.status === 'refunded') return { label: 'Refunded', tone: 'pink' }
  return { label: 'Voided', tone: 'ink' }
}

function getRequestStatusMeta(status: OrderStatus): {
  label: string
  variant: 'warning' | 'success' | 'destructive' | 'info' | 'default'
} {
  if (status === 'approved') return { label: 'Approved — Pay Now', variant: 'success' }
  if (status === 'requested') return { label: 'Awaiting Approval', variant: 'warning' }
  if (status === 'pending' || status === 'creating') return { label: 'Payment Pending', variant: 'info' }
  if (status === 'declined') return { label: 'Declined', variant: 'destructive' }
  return { label: status, variant: 'default' }
}

export function TicketsWalletClient({
  initialTickets,
  initialRequests,
  initialClaimToken = '',
  demoMode,
}: {
  initialTickets: WalletTicket[]
  initialRequests: WalletRequest[]
  initialClaimToken?: string
  demoMode: boolean
}) {
  const router = useRouter()
  const { toast } = useToast()

  const [tickets, setTickets] = useState<WalletTicket[]>(initialTickets)
  const [requests, setRequests] = useState<WalletRequest[]>(initialRequests)
  const [offlineIds, setOfflineIds] = useState<Record<string, boolean>>({})
  const [isOffline, setIsOffline] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [qrSheetTicket, setQrSheetTicket] = useState<WalletTicket | null>(null)

  const [transferTicket, setTransferTicket] = useState<WalletTicket | null>(null)
  const [recipientUsername, setRecipientUsername] = useState('')
  const [recipientEmail, setRecipientEmail] = useState('')
  const [recipientName, setRecipientName] = useState('')
  const [transferSubmitting, setTransferSubmitting] = useState(false)

  const [refundTicket, setRefundTicket] = useState<WalletTicket | null>(null)
  const [refundSubmitting, setRefundSubmitting] = useState(false)

  const [claimOpen, setClaimOpen] = useState(Boolean(initialClaimToken))
  const [claimToken, setClaimToken] = useState(initialClaimToken)
  const [claimSubmitting, setClaimSubmitting] = useState(false)

  useEffect(() => {
    setTickets(initialTickets)
  }, [initialTickets])

  useEffect(() => {
    setRequests(initialRequests)
  }, [initialRequests])

  useEffect(() => {
    if (typeof window === 'undefined') return
    setIsOffline(!navigator.onLine)

    try {
      const raw = localStorage.getItem(OFFLINE_STORAGE_KEY)
      if (raw) {
        const cached = JSON.parse(raw) as WalletTicket[]
        const map: Record<string, boolean> = {}
        for (const item of cached) map[item.id] = true
        setOfflineIds(map)
        if (!navigator.onLine && cached.length > 0 && initialTickets.length === 0) {
          setTickets(cached)
        }
      }
    } catch {
      // Ignore malformed cache
    }

    const onOffline = () => setIsOffline(true)
    const onOnline = () => setIsOffline(false)
    window.addEventListener('offline', onOffline)
    window.addEventListener('online', onOnline)
    return () => {
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('online', onOnline)
    }
  }, [initialTickets.length])

  const upcomingTickets = useMemo(
    () =>
      tickets.filter(
        (t) => (t.status === 'valid' || t.status === 'checked_in') && !isTicketPast(t)
      ),
    [tickets]
  )

  const pastTickets = useMemo(
    () =>
      tickets.filter(
        (t) => (t.status === 'valid' || t.status === 'checked_in') && isTicketPast(t)
      ),
    [tickets]
  )

  const voidedTickets = useMemo(
    () =>
      tickets.filter(
        (t) => t.status === 'refunded' || t.status === 'voided' || t.status === 'transferred'
      ),
    [tickets]
  )

  async function refreshWallet() {
    try {
      const res = await fetch('/api/tickets', { cache: 'no-store' })
      if (!res.ok) return
      const data = (await res.json()) as { tickets: WalletTicket[]; requests: WalletRequest[] }
      setTickets(data.tickets)
      setRequests(data.requests)
    } catch {
      // Ignore hiccup
    }
  }

  async function copyText(value: string, key: string, label: string) {
    triggerHaptic('tap')
    try {
      await navigator.clipboard.writeText(value)
      setCopiedId(key)
      toast({ title: `${label} copied`, variant: 'success', duration: 2500 })
      setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 2000)
    } catch {
      toast({ title: 'Copy failed', variant: 'destructive' })
    }
  }

  function toggleOfflineSave(ticket: WalletTicket) {
    triggerHaptic('tap')
    try {
      const raw = localStorage.getItem(OFFLINE_STORAGE_KEY)
      const cached: WalletTicket[] = raw ? JSON.parse(raw) : []
      const exists = cached.some((item) => item.id === ticket.id)
      const next = exists
        ? cached.filter((item) => item.id !== ticket.id)
        : [ticket, ...cached.filter((item) => item.id !== ticket.id)]

      localStorage.setItem(OFFLINE_STORAGE_KEY, JSON.stringify(next))
      setOfflineIds((prev) => ({ ...prev, [ticket.id]: !exists }))
      toast({
        title: exists ? 'Removed from offline wallet' : 'Saved for offline door scan',
        variant: 'success',
      })
    } catch {
      toast({ title: 'Offline storage unavailable', variant: 'destructive' })
    }
  }

  async function handleTransferSubmit(e: FormEvent) {
    e.preventDefault()
    if (!transferTicket) return
    setTransferSubmitting(true)
    try {
      const res = await fetch('/api/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'transfer',
          ticketId: transferTicket.id,
          recipientUsername: recipientUsername.trim(),
          recipientEmail: recipientEmail.trim(),
          recipientName: recipientName.trim(),
        }),
      })
      const data = (await res.json()) as {
        error?: string
        mode?: 'direct' | 'token'
        transferToken?: string
        recipientName?: string
      }
      if (!res.ok) throw new Error(data.error || 'Could not transfer ticket.')

      await refreshWallet()
      router.refresh()

      if (data.mode === 'direct') {
        toast({ title: `Pass moved to ${data.recipientName}`, variant: 'success' })
        setTransferTicket(null)
      } else {
        toast({
          title: 'Transfer token ready',
          description: `Share ${data.transferToken} with your friend.`,
          variant: 'success',
        })
        setTransferTicket((prev) =>
          prev ? { ...prev, transfer_token: data.transferToken || null } : null
        )
      }
      setRecipientUsername('')
      setRecipientEmail('')
      setRecipientName('')
    } catch (err) {
      toast({
        title: 'Transfer failed',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'destructive',
      })
    } finally {
      setTransferSubmitting(false)
    }
  }

  async function handleCancelTransfer(ticketId: string) {
    setTransferSubmitting(true)
    try {
      const res = await fetch('/api/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'cancel-transfer', ticketId }),
      })
      const data = (await res.json()) as { error?: string }
      if (!res.ok) throw new Error(data.error || 'Could not cancel transfer.')
      await refreshWallet()
      setTransferTicket(null)
      toast({ title: 'Transfer link cancelled', variant: 'info' })
    } catch (err) {
      toast({
        title: 'Action failed',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'destructive',
      })
    } finally {
      setTransferSubmitting(false)
    }
  }

  async function handleClaimSubmit(e: FormEvent) {
    e.preventDefault()
    if (!claimToken.trim()) return
    setClaimSubmitting(true)
    try {
      const res = await fetch('/api/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'claim-transfer', transferToken: claimToken.trim() }),
      })
      const data = (await res.json()) as { error?: string; eventTitle?: string }
      if (!res.ok) throw new Error(data.error || 'Could not claim transfer.')
      await refreshWallet()
      router.refresh()
      setClaimOpen(false)
      setClaimToken('')
      triggerHaptic('success')
      toast({
        title: 'Ticket claimed!',
        description: data.eventTitle ? `Added ${data.eventTitle} to your wallet.` : 'Pass added.',
        variant: 'success',
      })
    } catch (err) {
      toast({
        title: 'Claim failed',
        description: err instanceof Error ? err.message : 'Invalid transfer token.',
        variant: 'destructive',
      })
    } finally {
      setClaimSubmitting(false)
    }
  }

  async function handleRefundConfirm() {
    if (!refundTicket) return
    setRefundSubmitting(true)
    try {
      const res = await fetch('/api/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'request-refund', orderId: refundTicket.order_id }),
      })
      const data = (await res.json()) as { error?: string; refundPaise?: number }
      if (!res.ok) throw new Error(data.error || 'Refund request rejected.')

      await refreshWallet()
      router.refresh()
      setRefundTicket(null)
      toast({
        title: 'Demo refund recorded',
        description: `${moneyAlways(data.refundPaise ?? 0)} simulated. See your receipt in Bookings.`,
        variant: 'success',
      })
    } catch (err) {
      toast({
        title: 'Refund unavailable',
        description: err instanceof Error ? err.message : 'Check event refund policy.',
        variant: 'destructive',
      })
    } finally {
      setRefundSubmitting(false)
    }
  }

  function renderTicketCard(ticket: WalletTicket) {
    const statusMeta = getTicketStatusMeta(ticket)
    const isPast = isTicketPast(ticket)
    const isValidUpcoming = ticket.status === 'valid' && !isPast
    const isSavedOffline = Boolean(offlineIds[ticket.id])
    const showQr =
      Boolean(ticket.qr_data_url) &&
      (ticket.status === 'valid' || ticket.status === 'checked_in')
    const hasUnlockedAddress =
      ticket.is_private &&
      Boolean(ticket.venue_address) &&
      (ticket.status === 'valid' || ticket.status === 'checked_in') &&
      ticket.order_status === 'confirmed'
    const coverSrc = ticket.cover || getPhotoFallback(ticket.event_id)

    return (
      <article key={ticket.id} className="flyer-card relative overflow-visible p-4">
        <TapeStrip className="absolute -top-2.5 left-1/2 -translate-x-1/2" />

        <div className="grid gap-4 md:grid-cols-[1fr_220px]">
          {/* Left ticket body */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <StickerBadge tone={statusMeta.tone} tilt="-1deg">
                {statusMeta.label}
              </StickerBadge>
              <StickerBadge tone="paper" tilt="0.5deg">
                {ticket.tier_name}
              </StickerBadge>
              {ticket.is_private ? (
                <StickerBadge tone="ink" tilt="0deg">
                  <Lock aria-hidden="true" className="size-3" />
                  Private
                </StickerBadge>
              ) : null}
            </div>

            <div className="flex gap-3">
              <Link
                href={`/events/${ticket.event_slug}`}
                className="relative h-20 w-24 shrink-0 overflow-hidden rounded-[4px] border-2 border-[var(--ink)] bg-[var(--ink)]"
              >
                <Image
                  src={coverSrc}
                  alt={ticket.event_title}
                  fill
                  sizes="96px"
                  unoptimized={!isOptimizableSrc(coverSrc)}
                  className="object-cover"
                />
              </Link>
              <div className="min-w-0">
                <Link href={`/events/${ticket.event_slug}`}>
                  <h2 className="font-poster text-2xl text-[var(--ink)] hover:text-[var(--orange)]">
                    {ticket.event_title}
                  </h2>
                </Link>
                <p className="num mt-0.5 text-xs font-bold text-[var(--ink)]/75">
                  {formatISTDate(ticket.starts_at)}
                </p>
                <p className="flex items-center gap-1 text-xs font-semibold text-[var(--ink)]/75">
                  <MapPin aria-hidden="true" className="size-3.5 shrink-0 text-[var(--orange)]" />
                  <span className="truncate">
                    {ticket.venue_name} · {ticket.area}
                  </span>
                </p>
              </div>
            </div>

            {hasUnlockedAddress ? (
              <div className="flex flex-col justify-between gap-2 rounded-[4px] border-2 border-[var(--ink)] bg-[var(--acid)] p-2.5 sm:flex-row sm:items-center">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] font-extrabold text-[var(--ink)] uppercase">
                    <Unlock aria-hidden="true" className="size-3" />
                    Private Address Unlocked
                  </span>
                  <p className="text-xs font-bold text-[var(--ink)]">{ticket.venue_address}</p>
                </div>
                <button
                  type="button"
                  onClick={() => copyText(ticket.venue_address, `addr-${ticket.id}`, 'Address')}
                  className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-[4px] border border-[var(--ink)] bg-white px-2.5 font-mono text-xs font-bold text-[var(--ink)]"
                >
                  <Copy aria-hidden="true" className="size-3" />
                  Copy
                </button>
              </div>
            ) : null}

            {/* Mono pass metadata */}
            <div className="grid grid-cols-2 gap-2 rounded-[4px] border border-[var(--ink)]/25 bg-white/60 p-2.5 text-xs sm:grid-cols-3">
              <div>
                <span className="block font-mono text-[10px] font-bold text-[var(--ink)]/60 uppercase">
                  Holder
                </span>
                <span className="font-bold text-[var(--ink)]">{ticket.attendee_name}</span>
              </div>
              <div>
                <span className="block font-mono text-[10px] font-bold text-[var(--ink)]/60 uppercase">
                  Pass Code
                </span>
                <span className="num font-bold text-[var(--ink)]">
                  {ticket.qr_code.slice(0, 14)}…
                </span>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <span className="block font-mono text-[10px] font-bold text-[var(--ink)]/60 uppercase">
                  Paid
                </span>
                <span className="num font-bold text-[var(--ink)]">{money(ticket.total_paise)}</span>
              </div>
            </div>

            {ticket.transfer_token && ticket.status === 'valid' ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border-2 border-[var(--ink)] bg-[var(--orange)]/20 p-2.5 text-xs">
                <span className="num font-bold text-[var(--ink)]">
                  TRANSFER: {ticket.transfer_token}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      copyText(ticket.transfer_token!, `trf-${ticket.id}`, 'Transfer token')
                    }
                    className="font-mono font-bold underline"
                  >
                    Copy
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCancelTransfer(ticket.id)}
                    className="font-mono font-bold text-[#B91C1C] underline"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : null}

            {/* Actions */}
            {ticket.status === 'valid' || ticket.status === 'checked_in' ? (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {showQr ? (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('tear')
                      setQrSheetTicket(ticket)
                    }}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-[var(--radius-card)] border-2 border-[var(--ink)] bg-[var(--orange)] px-4 text-xs font-extrabold text-[var(--ink)] uppercase shadow-[3px_3px_0_#0A0A0B] md:hidden"
                  >
                    <QrCode aria-hidden="true" className="size-4" />
                    <span>Open QR Pass</span>
                  </button>
                ) : null}

                <a
                  href={`/api/tickets/${ticket.id}/ics`}
                  download
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-card)] border-2 border-[var(--ink)] bg-white px-3 text-xs font-bold text-[var(--ink)] uppercase"
                >
                  <CalendarPlus aria-hidden="true" className="size-4" />
                  <span>Calendar</span>
                </a>

                <button
                  type="button"
                  onClick={() => toggleOfflineSave(ticket)}
                  className={cn(
                    'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-card)] border-2 border-[var(--ink)] px-3 text-xs font-bold uppercase',
                    isSavedOffline
                      ? 'bg-[var(--acid)] text-[var(--ink)]'
                      : 'bg-white text-[var(--ink)]'
                  )}
                >
                  <Download aria-hidden="true" className="size-4" />
                  <span>{isSavedOffline ? 'Offline Ready' : 'Save Offline'}</span>
                </button>

                {isValidUpcoming ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setTransferTicket(ticket)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-card)] border-2 border-[var(--ink)] bg-white px-3 text-xs font-bold text-[var(--ink)] uppercase"
                    >
                      <Send aria-hidden="true" className="size-3.5" />
                      <span>Transfer</span>
                    </button>
                    {demoMode && ticket.total_paise > 0 ? (
                      <button
                        type="button"
                        onClick={() => setRefundTicket(ticket)}
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-card)] border border-[var(--ink)]/40 px-3 text-xs font-bold text-[var(--ink)]/75 uppercase"
                      >
                        <RefreshCw aria-hidden="true" className="size-3.5" />
                        <span>Refund</span>
                      </button>
                    ) : null}
                  </>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Perforated Right Tear Stub (always shown on md+, opens sheet on mobile) */}
          <div className="ticket-tear-seam flex flex-col items-center justify-center gap-2.5 pt-4 md:border-t-0 md:border-l-2 md:border-dashed md:border-[var(--ink)]/30 md:pt-0 md:pl-4">
            {showQr ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tear')
                    setQrSheetTicket(ticket)
                  }}
                  className="hidden rounded-[4px] border-2 border-[var(--ink)] bg-white p-2 shadow-[3px_3px_0_#0A0A0B] md:block"
                  aria-label="Enlarge QR pass"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={ticket.qr_data_url}
                    alt={`QR pass for ${ticket.event_title}`}
                    width={156}
                    height={156}
                    className="block size-[156px]"
                  />
                </button>
                <p className="num hidden break-all text-center text-[10px] font-bold text-[var(--ink)]/75 md:block">
                  {ticket.qr_code}
                </p>
                <button
                  type="button"
                  onClick={() => copyText(ticket.qr_code, `qr-${ticket.id}`, 'Pass code')}
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-[4px] border-2 border-[var(--ink)] bg-white px-3 font-mono text-xs font-bold text-[var(--ink)] uppercase"
                >
                  {copiedId === `qr-${ticket.id}` ? (
                    <Check aria-hidden="true" className="size-3.5 text-[#15803D]" />
                  ) : (
                    <Copy aria-hidden="true" className="size-3.5" />
                  )}
                  <span>Copy Code</span>
                </button>
              </>
            ) : (
              <div className="py-4 text-center">
                <TicketIcon aria-hidden="true" className="mx-auto size-7 text-[var(--ink)]/50" />
                <p className="mt-1 font-mono text-xs font-bold text-[var(--ink)]/70 uppercase">
                  {statusMeta.label}
                </p>
              </div>
            )}
          </div>
        </div>
      </article>
    )
  }

  function renderRequestCard(req: WalletRequest) {
    const meta = getRequestStatusMeta(req.status)
    const canPay = req.status === 'approved' || req.status === 'pending' || req.status === 'creating'
    const checkoutParams = new URLSearchParams({ orderId: req.id })
    if (req.tier_id) {
      checkoutParams.set('tier', req.tier_id)
      checkoutParams.set('qty', String(req.quantity))
    }
    if (req.vip_table_id) {
      checkoutParams.set('vipTable', req.vip_table_id)
    }
    const coverSrc = req.cover || getPhotoFallback(req.event_id)

    return (
      <Card key={req.id}>
        <CardContent className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <Link
              href={`/events/${req.event_slug}`}
              className="relative hidden aspect-[16/10] w-28 shrink-0 overflow-hidden rounded-[4px] border border-[var(--border-bright)] sm:block"
            >
              <Image
                src={coverSrc}
                alt={req.event_title}
                fill
                sizes="112px"
                unoptimized={!isOptimizableSrc(coverSrc)}
                className="object-cover"
              />
            </Link>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={meta.variant}>{meta.label}</Badge>
                {req.is_private ? (
                  <Badge variant="outline">
                    <Lock aria-hidden="true" className="size-3" />
                    Address sealed
                  </Badge>
                ) : null}
              </div>
              <Link href={`/events/${req.event_slug}`} className="block">
                <h3 className="font-poster text-xl text-[var(--fg)] hover:text-[var(--orange)]">
                  {req.event_title}
                </h3>
              </Link>
              <p className="num text-xs text-[var(--fg-muted)]">
                {formatISTDate(req.starts_at)} · {req.venue_name}, {req.area}
              </p>
              <p className="text-xs text-[var(--fg-muted)]">
                {req.vip_table_name || req.tier_name || 'Pass'} × {req.quantity} ·{' '}
                <span className="num font-bold text-[var(--fg)]">{money(req.total_paise)}</span>
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {canPay ? (
              <Link
                href={`/events/${req.event_slug}/checkout?${checkoutParams.toString()}`}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[var(--radius-card)] border-2 border-[var(--ink)] bg-[var(--orange)] px-4 text-sm font-extrabold text-[var(--ink)] uppercase shadow-[3px_3px_0_#000] sm:w-auto"
              >
                <span>Complete Payment</span>
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            ) : (
              <Link
                href={`/events/${req.event_slug}`}
                className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--radius-card)] border border-[var(--border-bright)] px-4 text-sm font-semibold text-[var(--fg-muted)] hover:text-[var(--fg)]"
              >
                View Flyer
              </Link>
            )}
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 pb-20 sm:px-6 lg:px-8">
      <AccountNav />

      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <StickerBadge tone="acid" tilt="-1deg" className="mb-1.5">
            DOOR WALLET
          </StickerBadge>
          <h1 className="font-poster text-4xl text-[var(--fg)]">MY TICKETS</h1>
          <p className="mt-1 text-sm text-[var(--fg-muted)]">
            Perforated QR passes, unlocked house party addresses, and calendar exports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setClaimOpen(true)}>
            <TicketIcon aria-hidden="true" className="size-4" />
            Claim Token
          </Button>
          <Link
            href="/events"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-card)] border-2 border-[var(--ink)] bg-[var(--orange)] px-4 text-sm font-extrabold text-[var(--ink)] uppercase shadow-[3px_3px_0_#000]"
          >
            <span>Browse Events</span>
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
      </div>

      {isOffline ? (
        <Panel className="mb-5 flex items-center gap-3 border-[var(--acid)]">
          <WifiOff aria-hidden="true" className="size-5 shrink-0 text-[var(--acid)]" />
          <div className="text-sm">
            <p className="font-bold text-[var(--fg)]">Offline Mode Active</p>
            <p className="text-xs text-[var(--fg-muted)]">
              Showing passes saved locally for basement / rooftop doors.
            </p>
          </div>
        </Panel>
      ) : null}

      <Tabs defaultValue="upcoming">
        <TabsList variant="pill" className="w-full justify-start">
          <TabsTrigger value="upcoming">
            <span>Upcoming</span>
            <span className="num rounded-full bg-black/25 px-1.5 text-[11px]">
              {upcomingTickets.length}
            </span>
          </TabsTrigger>
          <TabsTrigger value="past">
            <span>Past</span>
            <span className="num rounded-full bg-black/25 px-1.5 text-[11px]">
              {pastTickets.length}
            </span>
          </TabsTrigger>
          <TabsTrigger value="pending">
            <span>Requests</span>
            <span className="num rounded-full bg-black/25 px-1.5 text-[11px]">
              {requests.length}
            </span>
          </TabsTrigger>
          <TabsTrigger value="voided">
            <span>Archived</span>
            <span className="num rounded-full bg-black/25 px-1.5 text-[11px]">
              {voidedTickets.length}
            </span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="upcoming" className="grid gap-5 pt-2">
          {upcomingTickets.length > 0 ? (
            upcomingTickets.map(renderTicketCard)
          ) : (
            <EmptyState
              icon={<TicketIcon className="size-5" />}
              title="No upcoming passes yet"
              description="Book a Mumbai club night or house party to drop your QR pass here."
              action={
                <Link
                  href="/events"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--radius-card)] border-2 border-[var(--ink)] bg-[var(--orange)] px-4 text-sm font-extrabold text-[var(--ink)] uppercase"
                >
                  Browse Mumbai Events
                </Link>
              }
            />
          )}
        </TabsContent>

        <TabsContent value="past" className="grid gap-5 pt-2">
          {pastTickets.length > 0 ? (
            pastTickets.map(renderTicketCard)
          ) : (
            <EmptyState
              icon={<Clock className="size-5" />}
              title="No past passes"
              description="Checked-in and completed nights show up here."
            />
          )}
        </TabsContent>

        <TabsContent value="pending" className="grid gap-4 pt-2">
          {requests.length > 0 ? (
            requests.map(renderRequestCard)
          ) : (
            <EmptyState
              icon={<ShieldCheck className="size-5" />}
              title="No pending requests"
              description="Guestlist approval requests appear here."
            />
          )}
        </TabsContent>

        <TabsContent value="voided" className="grid gap-5 pt-2">
          {voidedTickets.length > 0 ? (
            voidedTickets.map(renderTicketCard)
          ) : (
            <EmptyState
              icon={<RefreshCw className="size-5" />}
              title="No refunded or transferred tickets"
              description="Refunded or transferred passes are archived here."
            />
          )}
        </TabsContent>
      </Tabs>

      {/* Full QR Bottom Sheet */}
      <Sheet open={Boolean(qrSheetTicket)} onOpenChange={(open) => !open && setQrSheetTicket(null)}>
        <SheetContent side="bottom">
          {qrSheetTicket ? (
            <>
              <SheetHeader>
                <SheetTitle>{qrSheetTicket.event_title}</SheetTitle>
                <SheetDescription>
                  {qrSheetTicket.tier_name} · {qrSheetTicket.attendee_name}
                </SheetDescription>
              </SheetHeader>

              <div className="flyer-card relative mx-auto w-full max-w-sm space-y-4 p-5 text-center">
                <div className="relative mx-auto w-fit rounded-[6px] border-2 border-[var(--ink)] bg-white p-3 shadow-[4px_4px_0_#0A0A0B]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qrSheetTicket.qr_data_url}
                    alt={`QR pass for ${qrSheetTicket.event_title}`}
                    width={220}
                    height={220}
                    className="block size-[220px]"
                  />
                  <div
                    aria-hidden="true"
                    className="qr-scan-beam pointer-events-none absolute inset-x-2 top-3 h-1 rounded-full bg-[var(--orange)] shadow-[0_0_10px_#FF5B1F]"
                  />
                </div>

                <div className="ticket-tear-seam space-y-2 pt-3">
                  <p className="num break-all rounded-[4px] border border-[var(--ink)]/25 bg-white/80 px-3 py-2 text-xs font-bold text-[var(--ink)]">
                    {qrSheetTicket.qr_code}
                  </p>
                  <p className="num text-xs font-bold text-[var(--ink)]/75">
                    {formatISTDate(qrSheetTicket.starts_at)} · {qrSheetTicket.venue_name}
                  </p>
                </div>

                <Button
                  variant="primary"
                  fullWidth
                  onClick={() =>
                    copyText(qrSheetTicket.qr_code, `sheet-${qrSheetTicket.id}`, 'QR token')
                  }
                >
                  <Copy aria-hidden="true" className="size-4" />
                  <span>Copy Signed Pass Token</span>
                </Button>
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>

      {/* Transfer Ticket Sheet/Dialog */}
      <Dialog open={Boolean(transferTicket)} onOpenChange={(open) => !open && setTransferTicket(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Transfer Pass</DialogTitle>
            <DialogDescription>
              Send directly to an @username or mint a one-time transfer token.
            </DialogDescription>
          </DialogHeader>

          {transferTicket ? (
            <form onSubmit={handleTransferSubmit} className="grid gap-4">
              <div className="rounded-[4px] border border-[var(--line)] bg-[var(--bg)] p-3 text-xs">
                <p className="font-bold text-[var(--fg)]">{transferTicket.event_title}</p>
                <p className="mt-0.5 text-[var(--fg-muted)]">
                  {transferTicket.tier_name} · {formatISTDate(transferTicket.starts_at)}
                </p>
              </div>

              {transferTicket.transfer_token ? (
                <div className="rounded-[4px] border border-[var(--acid)] bg-[var(--acid)]/10 p-3 text-xs">
                  <p className="font-bold text-[var(--acid)]">Active Transfer Token</p>
                  <p className="num mt-1 text-sm font-bold text-[var(--fg)]">
                    {transferTicket.transfer_token}
                  </p>
                  <div className="mt-3 flex gap-2">
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() =>
                        copyText(transferTicket.transfer_token!, 'dlg-trf', 'Transfer token')
                      }
                    >
                      Copy Token
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleCancelTransfer(transferTicket.id)}
                      loading={transferSubmitting}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : null}

              <Input
                disabled={demoMode}
                label="Recipient Username (optional)"
                placeholder="@reyansh_k"
                helper={demoMode ? "Use a transfer code in demo mode so the recipient can confirm their age." : "Leave blank to generate a shareable token."}
                value={recipientUsername}
                onChange={(e) => setRecipientUsername(e.target.value)}
              />
              <Input
                label="Recipient Full Name (optional)"
                placeholder="Guest name"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
              />
              <Input
                type="email"
                label="Recipient Email (optional)"
                placeholder="friend@mumbai.in"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
              />

              <DialogFooter>
                <Button variant="ghost" onClick={() => setTransferTicket(null)}>
                  Close
                </Button>
                <Button type="submit" variant="primary" loading={transferSubmitting}>
                  {recipientUsername.trim() ? 'Transfer Now' : 'Generate Token'}
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Claim Transfer Token Dialog */}
      <Dialog open={claimOpen} onOpenChange={setClaimOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Claim Transferred Pass</DialogTitle>
            <DialogDescription>
              Paste the transfer token from your friend to mint a fresh QR pass.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleClaimSubmit} className="grid gap-4">
            <Input
              label="Transfer Token"
              placeholder="TRF-A1B2C3D4E5"
              value={claimToken}
              onChange={(e) => setClaimToken(e.target.value)}
              className="font-mono uppercase"
              required
            />
            <DialogFooter>
              <Button variant="ghost" onClick={() => setClaimOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={claimSubmitting}>
                Claim Pass
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Refund Confirmation Dialog */}
      <Dialog open={Boolean(refundTicket)} onOpenChange={(open) => !open && setRefundTicket(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Simulate refund</DialogTitle>
            <DialogDescription>
              This demo refunds all tickets on the order according to event policy. No money moves.
            </DialogDescription>
          </DialogHeader>

          {refundTicket ? (
            <div className="grid gap-4">
              <div className="space-y-2 rounded-[4px] border border-[var(--line)] bg-[var(--bg)] p-4 text-sm">
                <p className="font-bold text-[var(--fg)]">{refundTicket.event_title}</p>
                <div className="flex items-center justify-between text-xs text-[var(--fg-muted)]">
                  <span>Policy</span>
                  <span className="font-semibold text-[var(--fg)]">
                    {refundTicket.refund_policy_bps === 0
                      ? 'Non-refundable'
                      : `${Math.round(refundTicket.refund_policy_bps / 100)}% refundable`}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-[var(--fg-muted)]">
                  <span>Deadline</span>
                  <span className="num font-semibold text-[var(--fg)]">
                    {refundTicket.refund_deadline_hours}h before start
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-[var(--line)] pt-2 text-xs">
                  <span className="text-[var(--fg-muted)]">Estimated Refund</span>
                  <span className="num text-sm font-bold text-[var(--acid)]">
                    {moneyAlways(
                      Math.round((refundTicket.total_paise * refundTicket.refund_policy_bps) / 10000)
                    )}
                  </span>
                </div>
              </div>

              <DialogFooter>
                <Button variant="ghost" onClick={() => setRefundTicket(null)}>
                  Keep Ticket
                </Button>
                <Button
                  variant="destructive"
                  loading={refundSubmitting}
                  disabled={refundTicket.refund_policy_bps === 0}
                  onClick={handleRefundConfirm}
                >
                  Confirm Refund
                </Button>
              </DialogFooter>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
