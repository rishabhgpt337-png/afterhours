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
  RefreshCw,
  Send,
  ShieldCheck,
  Ticket as TicketIcon,
  Unlock,
  WifiOff,
} from 'lucide-react'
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
import { useToast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'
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
  variant: 'success' | 'info' | 'warning' | 'destructive' | 'default'
} {
  if (ticket.status === 'checked_in') {
    const timeStr = ticket.checked_in_at ? formatISTTime(ticket.checked_in_at) : ''
    return {
      label: timeStr ? `Checked In at ${timeStr}` : 'Checked In',
      variant: 'info',
    }
  }
  if (ticket.status === 'valid') return { label: 'Valid', variant: 'success' }
  if (ticket.status === 'transferred') return { label: 'Transferred', variant: 'default' }
  if (ticket.status === 'refunded') return { label: 'Refunded', variant: 'warning' }
  return { label: 'Voided', variant: 'destructive' }
}

function getRequestStatusMeta(status: OrderStatus): {
  label: string
  variant: 'warning' | 'success' | 'destructive' | 'info' | 'default'
} {
  if (status === 'approved') return { label: 'Approved — Ready to Pay', variant: 'success' }
  if (status === 'requested') return { label: 'Awaiting Host Approval', variant: 'warning' }
  if (status === 'pending' || status === 'creating') return { label: 'Payment Pending', variant: 'info' }
  if (status === 'declined') return { label: 'Declined', variant: 'destructive' }
  return { label: status, variant: 'default' }
}

export function TicketsWalletClient({
  initialTickets,
  initialRequests,
  initialClaimToken = '',
}: {
  initialTickets: WalletTicket[]
  initialRequests: WalletRequest[]
  initialClaimToken?: string
}) {
  const router = useRouter()
  const { toast } = useToast()

  const [tickets, setTickets] = useState<WalletTicket[]>(initialTickets)
  const [requests, setRequests] = useState<WalletRequest[]>(initialRequests)
  const [offlineIds, setOfflineIds] = useState<Record<string, boolean>>({})
  const [isOffline, setIsOffline] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  // Dialog states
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

  // Load offline saved tickets from localStorage and listen to online/offline state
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
      // Ignore malformed localStorage cache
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
      // Ignore network hiccup
    }
  }

  async function copyText(value: string, key: string, label: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedId(key)
      toast({ title: `${label} copied`, variant: 'success', duration: 2500 })
      setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 2000)
    } catch {
      toast({ title: 'Copy failed', description: 'Select and copy the text manually.', variant: 'destructive' })
    }
  }

  function toggleOfflineSave(ticket: WalletTicket) {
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
        title: exists ? 'Removed from offline wallet' : 'Saved for offline door access',
        description: exists
          ? 'This QR pass was removed from browser storage.'
          : 'Your QR code and unlocked venue details stay available without signal.',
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
        toast({
          title: 'Ticket transferred',
          description: `Pass moved directly to ${data.recipientName}'s wallet.`,
          variant: 'success',
        })
        setTransferTicket(null)
      } else {
        toast({
          title: 'Transfer token ready',
          description: `Share token ${data.transferToken} with your friend so they can claim it.`,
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
      toast({
        title: 'Ticket claimed',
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
        title: 'Refund processed',
        description: `Refund of ${moneyAlways(data.refundPaise ?? 0)} initiated for your order.`,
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
    const showQr = Boolean(ticket.qr_data_url) && (ticket.status === 'valid' || ticket.status === 'checked_in')
    const hasUnlockedAddress =
      ticket.is_private &&
      Boolean(ticket.venue_address) &&
      (ticket.status === 'valid' || ticket.status === 'checked_in') &&
      ticket.order_status === 'confirmed'

    return (
      <Card key={ticket.id} className="overflow-hidden">
        <CardContent className="grid gap-6 p-5 lg:grid-cols-[1fr_240px]">
          {/* Left: Event & pass metadata */}
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-4 sm:flex-row">
              <Link
                href={`/events/${ticket.event_slug}`}
                className="relative aspect-[16/10] w-full shrink-0 overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-raised)] sm:w-44"
              >
                <Image
                  src={ticket.cover}
                  alt={ticket.event_title}
                  fill
                  sizes="(max-width: 640px) 100vw, 176px"
                  unoptimized={!isOptimizableSrc(ticket.cover)}
                  className="object-cover"
                />
              </Link>

              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                  <Badge variant={ticket.is_vip ? 'accent' : 'outline'}>{ticket.tier_name}</Badge>
                  {ticket.is_private ? (
                    <Badge variant="outline">
                      <Lock aria-hidden="true" className="size-3" />
                      Private Event
                    </Badge>
                  ) : null}
                </div>

                <Link href={`/events/${ticket.event_slug}`} className="block">
                  <h2 className="font-display text-xl font-semibold text-[var(--fg)] transition-colors hover:text-[var(--accent-glow)]">
                    {ticket.event_title}
                  </h2>
                </Link>

                <div className="grid gap-1 text-sm text-[var(--fg-muted)]">
                  <p className="num flex items-center gap-2">
                    <Clock aria-hidden="true" className="size-4 shrink-0 text-[var(--accent-glow)]" />
                    <span>{formatISTDate(ticket.starts_at)}</span>
                  </p>
                  <p className="flex items-center gap-2">
                    <MapPin aria-hidden="true" className="size-4 shrink-0 text-[var(--fg-muted)]" />
                    <span>
                      {ticket.venue_name} · {ticket.area}, {ticket.city}
                    </span>
                  </p>
                </div>
              </div>
            </div>

            {/* Private unlocked exact address */}
            {hasUnlockedAddress ? (
              <div className="flex flex-col justify-between gap-3 rounded-[var(--radius-md)] border border-[color-mix(in_oklch,var(--success)_40%,var(--border))] bg-[color-mix(in_oklch,var(--success)_8%,var(--bg-raised))] p-3.5 sm:flex-row sm:items-center">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[oklch(0.84_0.15_145)]">
                    <Unlock aria-hidden="true" className="size-3.5" />
                    <span>Private Venue Address Unlocked</span>
                  </div>
                  <p className="text-sm font-medium text-[var(--fg)]">{ticket.venue_address}</p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => copyText(ticket.venue_address, `addr-${ticket.id}`, 'Venue address')}
                >
                  {copiedId === `addr-${ticket.id}` ? (
                    <Check aria-hidden="true" className="size-3.5 text-[var(--success)]" />
                  ) : (
                    <Copy aria-hidden="true" className="size-3.5" />
                  )}
                  Copy Address
                </Button>
              </div>
            ) : !ticket.is_private && ticket.venue_address ? (
              <p className="text-xs text-[var(--fg-muted)]">
                Address: <span className="text-[var(--fg)]">{ticket.venue_address}</span>
              </p>
            ) : null}

            {/* Attendee & Order strip */}
            <div className="grid gap-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-raised)] p-3 text-xs sm:grid-cols-3">
              <div>
                <span className="text-[var(--fg-muted)]">Pass Holder</span>
                <p className="mt-0.5 font-medium text-[var(--fg)]">{ticket.attendee_name}</p>
                {ticket.attendee_phone ? (
                  <p className="font-mono text-[11px] text-[var(--fg-muted)]">{ticket.attendee_phone}</p>
                ) : null}
              </div>
              <div>
                <span className="text-[var(--fg-muted)]">Order Reference</span>
                <p className="mt-0.5 font-mono text-[var(--fg)]">{ticket.order_id}</p>
              </div>
              <div>
                <span className="text-[var(--fg-muted)]">Paid Total</span>
                <p className="num mt-0.5 font-mono font-medium text-[var(--fg)]">
                  {money(ticket.total_paise)}
                </p>
              </div>
            </div>

            {/* Pending transfer notice */}
            {ticket.transfer_token && ticket.status === 'valid' ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--border-bright)] bg-[var(--accent-soft)] px-3.5 py-2.5 text-xs">
                <div>
                  <span className="text-[var(--fg-muted)]">Pending transfer token: </span>
                  <span className="font-mono font-semibold text-[var(--fg)]">
                    {ticket.transfer_token}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      copyText(ticket.transfer_token!, `trf-${ticket.id}`, 'Transfer token')
                    }
                  >
                    <Copy aria-hidden="true" className="size-3.5" />
                    Copy
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleCancelTransfer(ticket.id)}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            ) : null}

            {/* Action buttons */}
            {ticket.status === 'valid' || ticket.status === 'checked_in' ? (
              <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
                <a
                  href={`/api/tickets/${ticket.id}/ics`}
                  download
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-bright)] bg-transparent px-3.5 text-xs font-medium text-[var(--fg)] transition-colors hover:bg-[var(--bg-raised)]"
                >
                  <CalendarPlus aria-hidden="true" className="size-4" />
                  <span>Add to Calendar (.ics)</span>
                </a>

                <Button
                  size="sm"
                  variant={isSavedOffline ? 'primary' : 'outline'}
                  onClick={() => toggleOfflineSave(ticket)}
                >
                  <Download aria-hidden="true" className="size-3.5" />
                  {isSavedOffline ? 'Saved Offline' : 'Save Offline'}
                </Button>

                {isValidUpcoming ? (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setTransferTicket(ticket)}
                    >
                      <Send aria-hidden="true" className="size-3.5" />
                      Transfer
                    </Button>

                    {ticket.total_paise > 0 ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setRefundTicket(ticket)}
                      >
                        <RefreshCw aria-hidden="true" className="size-3.5" />
                        Request Refund
                      </Button>
                    ) : null}
                  </>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Right: High-contrast scannable QR code + signed token */}
          <div className="flex flex-col items-center justify-center gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-raised)] p-4">
            {showQr ? (
              <>
                <div className="rounded-[var(--radius-md)] bg-white p-2.5 shadow-sm">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={ticket.qr_data_url}
                    alt={`QR pass for ${ticket.event_title}`}
                    width={180}
                    height={180}
                    className="block size-[180px]"
                  />
                </div>
                <div className="w-full space-y-1.5 text-center">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--fg-muted)]">
                    Signed Door Pass
                  </p>
                  <p className="break-all rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--fg-muted)]">
                    {ticket.qr_code}
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    fullWidth
                    onClick={() => copyText(ticket.qr_code, `qr-${ticket.id}`, 'Ticket QR code')}
                  >
                    {copiedId === `qr-${ticket.id}` ? (
                      <Check aria-hidden="true" className="size-3.5 text-[var(--success)]" />
                    ) : (
                      <Copy aria-hidden="true" className="size-3.5" />
                    )}
                    Copy Code
                  </Button>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center gap-2 py-8 text-center">
                <TicketIcon aria-hidden="true" className="size-8 text-[var(--fg-subtle)]" />
                <p className="text-xs font-medium text-[var(--fg-muted)]">
                  QR code deactivated ({statusMeta.label})
                </p>
                <p className="font-mono text-[11px] text-[var(--fg-subtle)]">{ticket.id}</p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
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

    return (
      <Card key={req.id}>
        <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-4">
            <Link
              href={`/events/${req.event_slug}`}
              className="relative hidden aspect-[16/10] w-32 shrink-0 overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-raised)] sm:block"
            >
              <Image
                src={req.cover}
                alt={req.event_title}
                fill
                sizes="128px"
                unoptimized={!isOptimizableSrc(req.cover)}
                className="object-cover"
              />
            </Link>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={meta.variant}>{meta.label}</Badge>
                {req.is_private ? (
                  <Badge variant="outline">
                    <Lock aria-hidden="true" className="size-3" />
                    Address locked until confirmed
                  </Badge>
                ) : null}
              </div>
              <Link href={`/events/${req.event_slug}`} className="block">
                <h3 className="font-display text-lg font-semibold text-[var(--fg)] hover:text-[var(--accent-glow)]">
                  {req.event_title}
                </h3>
              </Link>
              <p className="num text-xs text-[var(--fg-muted)]">
                {formatISTDate(req.starts_at)} · {req.venue_name}, {req.area}
              </p>
              <p className="text-xs text-[var(--fg-muted)]">
                {req.vip_table_name || req.tier_name || 'Guest Pass'} × {req.quantity} ·{' '}
                <span className="num font-mono text-[var(--fg)]">{money(req.total_paise)}</span>
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {canPay ? (
              <Link
                href={`/events/${req.event_slug}/checkout?${checkoutParams.toString()}`}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--accent)] px-4 text-sm font-medium text-[var(--fg)] transition-colors hover:bg-[var(--accent-glow)]"
              >
                <span>Complete Payment</span>
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            ) : (
              <Link
                href={`/events/${req.event_slug}`}
                className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-bright)] px-4 text-sm font-medium text-[var(--fg-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--fg)]"
              >
                View Event
              </Link>
            )}
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <AccountNav />

      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[var(--fg)]">
            Tickets QR Wallet
          </h1>
          <p className="mt-1 text-sm text-[var(--fg-muted)]">
            Signed passes, unlocked private addresses, calendar exports, and guestlist approvals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setClaimOpen(true)}>
            <TicketIcon aria-hidden="true" className="size-4" />
            Claim Transfer Token
          </Button>
          <Link
            href="/events"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--accent)] px-4 text-sm font-medium text-[var(--fg)] transition-colors hover:bg-[var(--accent-glow)]"
          >
            <span>Explore Events</span>
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
      </div>

      {isOffline ? (
        <Panel className="mb-6 flex items-center gap-3 border-[color-mix(in_oklch,var(--warning)_45%,var(--border))]">
          <WifiOff aria-hidden="true" className="size-5 shrink-0 text-[var(--warning)]" />
          <div className="text-sm">
            <p className="font-medium text-[var(--fg)]">Offline mode active</p>
            <p className="text-xs text-[var(--fg-muted)]">
              Showing passes saved to your device wallet. Live transfers and refunds require internet.
            </p>
          </div>
        </Panel>
      ) : null}

      <Tabs defaultValue="upcoming">
        <TabsList variant="underline">
          <TabsTrigger value="upcoming">
            <span>Upcoming</span>
            <Badge variant="accent" className="num px-2 py-0 text-[11px]">
              {upcomingTickets.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="past">
            <span>Past</span>
            <Badge variant="default" className="num px-2 py-0 text-[11px]">
              {pastTickets.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="pending">
            <span>Pending Requests</span>
            <Badge variant={requests.length > 0 ? 'warning' : 'default'} className="num px-2 py-0 text-[11px]">
              {requests.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="voided">
            <span>Refunded / Voided</span>
            <Badge variant="default" className="num px-2 py-0 text-[11px]">
              {voidedTickets.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="upcoming" className="grid gap-4 pt-2">
          {upcomingTickets.length > 0 ? (
            upcomingTickets.map(renderTicketCard)
          ) : (
            <EmptyState
              icon={<TicketIcon className="size-5" />}
              title="No upcoming tickets yet"
              description="Book an upcoming Mumbai club night, sundowner, or house party to get your signed QR pass here."
              action={
                <Link
                  href="/events"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--accent)] px-4 text-sm font-medium text-[var(--fg)]"
                >
                  Browse Mumbai Events
                </Link>
              }
            />
          )}
        </TabsContent>

        <TabsContent value="past" className="grid gap-4 pt-2">
          {pastTickets.length > 0 ? (
            pastTickets.map(renderTicketCard)
          ) : (
            <EmptyState
              icon={<Clock className="size-5" />}
              title="No past passes"
              description="Completed nights and checked-in events appear here with your attendance record."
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
              description="Guestlist approval requests and unpaid reservations show up here."
            />
          )}
        </TabsContent>

        <TabsContent value="voided" className="grid gap-4 pt-2">
          {voidedTickets.length > 0 ? (
            voidedTickets.map(renderTicketCard)
          ) : (
            <EmptyState
              icon={<RefreshCw className="size-5" />}
              title="No refunded or transferred tickets"
              description="Passes you refund or transfer to another guest are archived here."
            />
          )}
        </TabsContent>
      </Tabs>

      {/* Transfer Ticket Dialog */}
      <Dialog open={Boolean(transferTicket)} onOpenChange={(open) => !open && setTransferTicket(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Transfer Ticket</DialogTitle>
            <DialogDescription>
              Send this pass directly to an Afterhours username, or generate a one-time transfer
              token to share with your guest.
            </DialogDescription>
          </DialogHeader>

          {transferTicket ? (
            <form onSubmit={handleTransferSubmit} className="grid gap-4">
              <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-raised)] p-3 text-xs">
                <p className="font-semibold text-[var(--fg)]">{transferTicket.event_title}</p>
                <p className="mt-0.5 text-[var(--fg-muted)]">
                  {transferTicket.tier_name} · {formatISTDate(transferTicket.starts_at)}
                </p>
              </div>

              {transferTicket.transfer_token ? (
                <div className="rounded-[var(--radius-sm)] border border-[var(--accent)] bg-[var(--accent-soft)] p-3.5 text-xs">
                  <p className="font-medium text-[var(--fg)]">Active Transfer Token</p>
                  <p className="mt-1 font-mono text-sm font-semibold text-[var(--fg)]">
                    {transferTicket.transfer_token}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() =>
                        copyText(
                          transferTicket.transfer_token!,
                          'dlg-trf',
                          'Transfer token'
                        )
                      }
                    >
                      <Copy aria-hidden="true" className="size-3.5" />
                      Copy Token
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleCancelTransfer(transferTicket.id)}
                      loading={transferSubmitting}
                    >
                      Cancel Transfer
                    </Button>
                  </div>
                </div>
              ) : null}

              <Input
                label="Recipient Afterhours Username (optional)"
                placeholder="@reyansh_k"
                helper="Leave blank to generate a shareable transfer token instead."
                value={recipientUsername}
                onChange={(e) => setRecipientUsername(e.target.value)}
              />
              <Input
                label="Recipient Full Name (optional)"
                placeholder="Guest name for door list"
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
                  {recipientUsername.trim() ? 'Transfer Now' : 'Generate Transfer Token'}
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
            <DialogTitle>Claim Transferred Ticket</DialogTitle>
            <DialogDescription>
              Paste the transfer token shared by your friend to mint a fresh QR pass in your wallet.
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

      {/* Refund Policy & Confirmation Dialog */}
      <Dialog open={Boolean(refundTicket)} onOpenChange={(open) => !open && setRefundTicket(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Request Order Refund</DialogTitle>
            <DialogDescription>
              Review this event&apos;s refund policy before cancelling your pass. All tickets on the
              same order will be refunded together.
            </DialogDescription>
          </DialogHeader>

          {refundTicket ? (
            <div className="grid gap-4">
              <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-raised)] p-4 text-sm">
                <p className="font-semibold text-[var(--fg)]">{refundTicket.event_title}</p>
                <div className="flex items-center justify-between text-xs text-[var(--fg-muted)]">
                  <span>Refund Policy</span>
                  <span className="font-medium text-[var(--fg)]">
                    {refundTicket.refund_policy_bps === 0
                      ? 'Non-refundable'
                      : `${Math.round(refundTicket.refund_policy_bps / 100)}% refundable`}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-[var(--fg-muted)]">
                  <span>Refund Deadline</span>
                  <span className="num font-medium text-[var(--fg)]">
                    {refundTicket.refund_deadline_hours}h before event start
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-[var(--border)] pt-2 text-xs">
                  <span className="text-[var(--fg-muted)]">Estimated Refund</span>
                  <span className="num font-mono text-sm font-semibold text-[var(--fg)]">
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
