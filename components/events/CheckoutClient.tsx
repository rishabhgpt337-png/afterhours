'use client'

import { useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Lock,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tag,
  Ticket,
  UserCheck,
} from 'lucide-react'
import { triggerHaptic } from '@/lib/haptics'
import { calculateOrderAmounts } from '@/lib/pricing'
import {
  formatISTDate,
  money,
  moneyAlways,
  type EventDetail,
  type Order,
  type Profile,
  type VipTable,
} from '@/lib/types'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { useToast } from '@/components/ui/toast'
import { getPhotoFallback, StickerBadge, TapeStrip } from '@/components/shared/FlyerPrimitives'

interface RazorpayConstructor {
  new (options: Record<string, unknown>): { open: () => void }
}

const attendeeFormSchema = z.object({
  attendeeName: z.string().trim().min(2, 'Enter your full name for the door list.').max(100),
  attendeeEmail: z.string().trim().email('Enter a valid email address.').or(z.literal('')),
  attendeePhone: z
    .string()
    .trim()
    .min(8, 'Enter a valid 10-digit Indian mobile number.')
    .max(20),
  ageAccepted: z.boolean().refine((v) => v === true, {
    message: 'Confirm the venue age gate and refund terms.',
  }),
})

type AttendeeFormValues = z.infer<typeof attendeeFormSchema>

interface CheckoutClientProps {
  event: EventDetail
  viewer: Profile | null
  demoMode: boolean
  initialTierId: string
  initialQty: number
  initialInviteCode: string
  initialVipTable: VipTable | null
  existingOrder: Order | null
  commissionBps: number
  gatewayFeeBps: number
  checkoutPath: string
}

const PAYMENT_METHODS = [
  { id: 'upi', label: 'UPI (GPay / PhonePe)', Icon: Smartphone },
  { id: 'card', label: 'Card', Icon: CreditCard },
  { id: 'netbanking', label: 'Netbanking', Icon: Building2 },
] as const

const CONFETTI_PIECES = [
  { left: '8%', color: '#FF5B1F', delay: '0ms', rotate: '-14deg' },
  { left: '18%', color: '#E9FF3D', delay: '60ms', rotate: '18deg' },
  { left: '29%', color: '#FF2E93', delay: '120ms', rotate: '-22deg' },
  { left: '41%', color: '#E9FF3D', delay: '40ms', rotate: '10deg' },
  { left: '53%', color: '#FF5B1F', delay: '100ms', rotate: '26deg' },
  { left: '66%', color: '#F3EDE1', delay: '20ms', rotate: '-18deg' },
  { left: '78%', color: '#FF2E93', delay: '90ms', rotate: '12deg' },
  { left: '89%', color: '#E9FF3D', delay: '140ms', rotate: '-8deg' },
] as const

function getWindowRazorpay(): RazorpayConstructor | undefined {
  if (typeof window === 'undefined') return undefined
  return (window as unknown as { Razorpay?: RazorpayConstructor }).Razorpay
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (getWindowRazorpay()) {
      resolve(true)
      return
    }
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.onload = () => resolve(true)
    script.onerror = () => resolve(false)
    document.body.appendChild(script)
  })
}

export function CheckoutClient({
  event,
  viewer,
  demoMode,
  initialTierId,
  initialQty,
  initialInviteCode,
  initialVipTable,
  existingOrder,
  commissionBps,
  gatewayFeeBps,
  checkoutPath,
}: CheckoutClientProps) {
  const router = useRouter()
  const { toast } = useToast()

  const isVipMode = Boolean(initialVipTable) || existingOrder?.order_type === 'vip_table'
  const selectedTier =
    event.tiers.find((t) => t.id === (existingOrder?.tier_id || initialTierId)) ??
    event.tiers.find((t) => t.remaining > 0) ??
    event.tiers[0] ??
    null

  const [tierId, setTierId] = useState(selectedTier?.id || '')
  const [quantity, setQuantity] = useState(existingOrder?.quantity || initialQty || 1)
  const [inviteCode, setInviteCode] = useState(initialInviteCode)
  const [payMethod, setPayMethod] = useState<'upi' | 'card' | 'netbanking'>('upi')

  const [discountInput, setDiscountInput] = useState(existingOrder?.discount_code || '')
  const [appliedDiscountCode, setAppliedDiscountCode] = useState<string | null>(
    existingOrder?.discount_code || null
  )
  const [discountPaise, setDiscountPaise] = useState(existingOrder?.discount_paise || 0)
  const [discountBusy, setDiscountBusy] = useState(false)

  const [referralInput, setReferralInput] = useState(existingOrder?.referral_code || '')
  const [appliedReferral, setAppliedReferral] = useState<{
    code: string
    promoterName: string
  } | null>(null)
  const [referralBusy, setReferralBusy] = useState(false)

  const [pendingOrder, setPendingOrder] = useState<Order | null>(
    existingOrder && existingOrder.status === 'pending' ? existingOrder : null
  )
  const [requestedOrder, setRequestedOrder] = useState<Order | null>(
    existingOrder && existingOrder.status === 'requested' ? existingOrder : null
  )
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null)

  const [demoCheckoutReady, setDemoCheckoutReady] = useState(
    Boolean(existingOrder && existingOrder.status === 'pending' && demoMode)
  )
  const [submitting, setSubmitting] = useState(false)
  const [capturing, setCapturing] = useState(false)
  const [demoLoginBusy, setDemoLoginBusy] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null)
  const [coverErr, setCoverErr] = useState(false)

  const activeTier = event.tiers.find((t) => t.id === tierId) ?? selectedTier

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<AttendeeFormValues>({
    resolver: zodResolver(attendeeFormSchema),
    defaultValues: {
      attendeeName: viewer?.display_name || '',
      attendeeEmail: viewer?.username ? `${viewer.username}@afterhours.in` : '',
      attendeePhone: viewer?.phone || '',
      ageAccepted: false,
    },
  })

  useEffect(() => {
    if (!pendingOrder?.expires_at) {
      setSecondsLeft(null)
      return
    }
    const expiresMs = new Date(pendingOrder.expires_at).getTime()
    const tick = () => {
      const remaining = Math.max(0, Math.floor((expiresMs - Date.now()) / 1000))
      setSecondsLeft(remaining)
    }
    tick()
    const interval = setInterval(tick, 1000)
    return () => clearInterval(interval)
  }, [pendingOrder?.expires_at])

  const liveBreakdown = useMemo(() => {
    if (pendingOrder) {
      const subtotal = pendingOrder.unit_price_paise * pendingOrder.quantity
      return {
        subtotalPaise: subtotal,
        discountPaise: pendingOrder.discount_paise,
        netTicketPaise: Math.max(0, subtotal - pendingOrder.discount_paise),
        platformFeePaise: pendingOrder.platform_fee_paise,
        gatewayFeePaise: pendingOrder.gateway_fee_paise,
        totalPaise: pendingOrder.total_paise,
        organizerNetPaise: pendingOrder.organizer_net_paise,
      }
    }
    const unitPrice = initialVipTable
      ? initialVipTable.deposit_paise > 0
        ? initialVipTable.deposit_paise
        : initialVipTable.min_spend_paise
      : activeTier?.price_paise ?? 0
    const qty = initialVipTable ? 1 : quantity
    return calculateOrderAmounts({
      unitPricePaise: unitPrice,
      quantity: qty,
      discountPaise,
      commissionBps,
      gatewayFeeBps,
    })
  }, [
    pendingOrder,
    initialVipTable,
    activeTier?.price_paise,
    quantity,
    discountPaise,
    commissionBps,
    gatewayFeeBps,
  ])

  async function handleDemoAttendeeSignIn() {
    triggerHaptic('tap')
    setDemoLoginBusy(true)
    try {
      const res = await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'demo-login',
          personaId: 'demo-attendee',
          role: 'attendee',
        }),
      })
      if (!res.ok) throw new Error('Sign-in failed')
      toast({ title: 'Signed in as Aarav Mehta (Demo)', variant: 'success' })
      router.refresh()
    } catch {
      toast({ title: 'Could not sign in', variant: 'destructive' })
    } finally {
      setDemoLoginBusy(false)
    }
  }

  async function handleApplyDiscount() {
    if (!discountInput.trim()) return
    triggerHaptic('tap')
    setDiscountBusy(true)
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'validate-discount',
          code: discountInput.trim(),
          eventId: event.id,
          clubId: event.club_id,
          tierId: initialVipTable ? null : activeTier?.id || null,
          vipTableId: initialVipTable?.id || null,
          quantity: initialVipTable ? 1 : quantity,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Invalid discount code')
      setAppliedDiscountCode(data.discount.code)
      setDiscountPaise(data.discountPaise)
      triggerHaptic('success')
      toast({
        title: `Code ${data.discount.code} applied`,
        description: `Saved ${moneyAlways(data.discountPaise)}`,
        variant: 'success',
      })
    } catch (error) {
      setAppliedDiscountCode(null)
      setDiscountPaise(0)
      triggerHaptic('error')
      toast({
        title: 'Promo code not applied',
        description: error instanceof Error ? error.message : 'Check the code and minimum spend.',
        variant: 'destructive',
      })
    } finally {
      setDiscountBusy(false)
    }
  }

  async function handleVerifyReferral() {
    if (!referralInput.trim()) return
    triggerHaptic('tap')
    setReferralBusy(true)
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'validate-referral',
          code: referralInput.trim(),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Referral code not found')
      setAppliedReferral({
        code: data.referralCode,
        promoterName: data.promoterName,
      })
      toast({ title: `Crediting ${data.promoterName}`, variant: 'success' })
    } catch (error) {
      setAppliedReferral(null)
      toast({
        title: 'Referral code invalid',
        description: error instanceof Error ? error.message : 'Try another code.',
        variant: 'warning',
      })
    } finally {
      setReferralBusy(false)
    }
  }

  function celebrateConfirmedOrder(order: Order) {
    triggerHaptic('tear')
    setConfirmedOrder(order)
  }

  async function launchRazorpay(rzp: { key: string; orderId: string; amount: number }, order: Order) {
    const loaded = await loadRazorpayScript()
    const RazorpayCtor = getWindowRazorpay()
    if (!loaded || !RazorpayCtor) {
      toast({
        title: 'Razorpay Checkout could not load',
        description: 'Check your network or script blockers.',
        variant: 'destructive',
      })
      return
    }
    const vals = getValues()
    const instance = new RazorpayCtor({
      key: rzp.key,
      amount: rzp.amount,
      currency: 'INR',
      name: 'afterhours Mumbai',
      description: event.title,
      order_id: rzp.orderId,
      method: {
        upi: payMethod === 'upi',
        card: payMethod === 'card',
        netbanking: payMethod === 'netbanking',
      },
      prefill: {
        name: vals.attendeeName,
        email: vals.attendeeEmail,
        contact: vals.attendeePhone,
      },
      theme: { color: '#FF5B1F' },
      handler: () => {
        celebrateConfirmedOrder(order)
      },
    })
    instance.open()
  }

  async function onSubmit(values: AttendeeFormValues) {
    triggerHaptic('tap')
    setSubmitting(true)
    try {
      const payload = initialVipTable
        ? {
            action: 'create-vip-order',
            vipTableId: initialVipTable.id,
            attendeeName: values.attendeeName,
            attendeeEmail: values.attendeeEmail,
            attendeePhone: values.attendeePhone,
            referralCode: appliedReferral?.code || referralInput.trim() || null,
            ageAccepted: values.ageAccepted,
          }
        : {
            action: 'create-ticket-order',
            eventId: event.id,
            tierId: activeTier?.id || '',
            quantity,
            attendeeName: values.attendeeName,
            attendeeEmail: values.attendeeEmail,
            attendeePhone: values.attendeePhone,
            discountCode: appliedDiscountCode,
            referralCode: appliedReferral?.code || referralInput.trim() || null,
            inviteCode: inviteCode.trim() || null,
            ageAccepted: values.ageAccepted,
          }

      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not create order')

      const createdOrder = data.order as Order

      if (createdOrder.status === 'confirmed') {
        celebrateConfirmedOrder(createdOrder)
        return
      }

      if (createdOrder.status === 'requested') {
        triggerHaptic('success')
        setRequestedOrder(createdOrder)
        toast({
          title: 'Guestlist request sent',
          description: 'We will ping you once the host approves.',
          variant: 'success',
        })
        return
      }

      setPendingOrder(createdOrder)
      setDemoCheckoutReady(Boolean(data.demoCheckout))

      if (data.razorpay) {
        await launchRazorpay(data.razorpay, createdOrder)
      }
    } catch (error) {
      triggerHaptic('error')
      toast({
        title: 'Booking could not be placed',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      })
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDemoCapture() {
    if (!pendingOrder) return
    triggerHaptic('tap')
    setCapturing(true)
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'demo-capture',
          orderId: pendingOrder.id,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Demo payment capture failed')
      celebrateConfirmedOrder(pendingOrder)
    } catch (error) {
      triggerHaptic('error')
      toast({
        title: 'Payment failed',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      })
    } finally {
      setCapturing(false)
    }
  }

  if (!viewer) {
    return (
      <main className="mx-auto max-w-xl px-4 py-12">
        <div className="flyer-card relative space-y-5 p-6 text-center">
          <TapeStrip className="absolute -top-2.5 left-1/2 -translate-x-1/2" />
          <div className="mx-auto flex size-12 items-center justify-center rounded-full border-2 border-[var(--ink)] bg-[var(--acid)] text-[var(--ink)]">
            <Lock aria-hidden="true" className="size-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-poster text-3xl text-[var(--ink)]">SIGN IN TO LOCK PASS</h1>
            <p className="text-sm font-medium text-[var(--ink)]/75">
              Signed QR passes and private Mumbai addresses are tied to your account.
            </p>
          </div>
          <div className="flex flex-col gap-2.5">
            <Link
              href={`/auth?next=${encodeURIComponent(checkoutPath)}`}
              className="inline-flex min-h-[50px] items-center justify-center rounded-[var(--radius-card)] border-2 border-[var(--ink)] bg-[var(--orange)] px-6 text-base font-extrabold text-[var(--ink)] uppercase shadow-[4px_4px_0_#000]"
            >
              Sign in / Create Account
            </Link>
            {demoMode ? (
              <Button
                variant="inverted"
                size="lg"
                loading={demoLoginBusy}
                onClick={handleDemoAttendeeSignIn}
              >
                One-Tap Demo Attendee (Aarav)
              </Button>
            ) : null}
          </div>
        </div>
      </main>
    )
  }

  /* Success -> Confetti + Perforated Ticket + QR Scan-Line + Haptic */
  if (confirmedOrder) {
    return (
      <main className="relative mx-auto max-w-xl overflow-hidden px-4 py-8">
        {/* Risograph confetti burst (hidden in reduced-motion) */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-44 overflow-hidden">
          {CONFETTI_PIECES.map((c, idx) => (
            <span
              key={idx}
              style={{
                left: c.left,
                backgroundColor: c.color,
                animationDelay: c.delay,
                transform: `rotate(${c.rotate})`,
              }}
              className="absolute top-2 h-3.5 w-2 animate-bounce rounded-[1px] border border-black"
            />
          ))}
        </div>

        <div className="flyer-card relative overflow-hidden p-5">
          <TapeStrip className="absolute -top-2.5 left-1/2 -translate-x-1/2" />
          <div className="space-y-2 text-center">
            <StickerBadge tone="acid" tilt="-1.5deg">
              <Sparkles aria-hidden="true" className="size-3.5" />
              PASS ISSUED // IST
            </StickerBadge>
            <h1 className="font-poster text-4xl text-[var(--ink)]">YOU&apos;RE IN.</h1>
            <p className="text-sm font-semibold text-[var(--ink)]/75">
              {event.title} · {formatISTDate(event.starts_at, { short: true })}
            </p>
          </div>

          {/* QR Scan-line visual */}
          <div className="ticket-tear-seam mt-5 pt-5">
            <div className="relative mx-auto flex size-44 flex-col items-center justify-center overflow-hidden rounded-[6px] border-2 border-[var(--ink)] bg-white p-3 shadow-[4px_4px_0_#0A0A0B]">
              <QrCode aria-hidden="true" className="size-32 text-[var(--ink)]" strokeWidth={1.5} />
              <div
                aria-hidden="true"
                className="qr-scan-beam pointer-events-none absolute inset-x-2 top-3 h-1 rounded-full bg-[var(--orange)] shadow-[0_0_10px_#FF5B1F]"
              />
            </div>
            <p className="num mt-3 text-center text-xs font-bold text-[var(--ink)]">
              ORDER #{confirmedOrder.id.slice(0, 12).toUpperCase()} · {moneyAlways(confirmedOrder.total_paise)}
            </p>
          </div>

          <div className="mt-6 flex flex-col gap-2.5">
            <Link
              href={`/account/tickets?order=${encodeURIComponent(confirmedOrder.id)}`}
              onClick={() => triggerHaptic('tap')}
              className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-[var(--radius-card)] border-2 border-[var(--ink)] bg-[var(--orange)] px-6 text-base font-extrabold text-[var(--ink)] uppercase shadow-[4px_4px_0_#000]"
            >
              <Ticket aria-hidden="true" className="size-5" />
              <span>Open My QR Ticket</span>
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
            <Link
              href="/events"
              className="inline-flex min-h-[46px] items-center justify-center rounded-[var(--radius-card)] border-2 border-[var(--ink)] bg-transparent px-5 text-sm font-bold text-[var(--ink)] uppercase"
            >
              Back to Mumbai Flyers
            </Link>
          </div>
        </div>
      </main>
    )
  }

  if (requestedOrder) {
    return (
      <main className="mx-auto max-w-xl px-4 py-10">
        <div className="flyer-card relative space-y-5 p-6">
          <TapeStrip className="absolute -top-2.5 left-1/2 -translate-x-1/2" />
          <StickerBadge tone="orange" tilt="-1deg">
            GUESTLIST REQUESTED
          </StickerBadge>
          <h1 className="font-poster text-3xl text-[var(--ink)]">
            REQUEST SENT FOR {event.title}
          </h1>
          <p className="text-sm font-medium leading-relaxed text-[var(--ink)]/80">
            The host reviews invites before unlocking payment and exact coordinates in {event.area}.
            Track your status in My Tickets.
          </p>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <Link
              href="/account/tickets"
              className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-[var(--radius-card)] border-2 border-[var(--ink)] bg-[var(--orange)] px-5 text-sm font-extrabold text-[var(--ink)] uppercase shadow-[3px_3px_0_#000]"
            >
              Go to My Tickets
            </Link>
            <Link
              href={`/events/${event.slug}`}
              className="inline-flex min-h-[48px] items-center justify-center rounded-[var(--radius-card)] border-2 border-[var(--ink)] px-5 text-sm font-bold text-[var(--ink)] uppercase"
            >
              Back to Flyer
            </Link>
          </div>
        </div>
      </main>
    )
  }

  const countdownLabel =
    secondsLeft !== null
      ? `${String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:${String(secondsLeft % 60).padStart(2, '0')}`
      : null

  const coverSrc = coverErr ? getPhotoFallback(event.id) : event.cover || getPhotoFallback(event.id)

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 pb-20 sm:px-6 lg:px-8">
      <Link
        href={`/events/${event.slug}`}
        className="mb-4 inline-flex min-h-[44px] items-center gap-2 font-mono text-xs font-bold text-[var(--fg-muted)] uppercase hover:text-[var(--fg)]"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        <span>Back to {event.title}</span>
      </Link>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        {/* Left: Mobile-first Checkout Sheet Flow */}
        <div className="space-y-5">
          <div>
            <StickerBadge tone="acid" tilt="-1deg" className="mb-2">
              {demoMode ? 'DEMO CHECKOUT' : 'SECURE RAZORPAY'}
            </StickerBadge>
            <h1 className="font-poster text-4xl text-[var(--fg)]">
              {isVipMode ? 'RESERVE VIP TABLE' : 'CHECKOUT PASS'}
            </h1>
            <p className="mt-1 text-sm text-[var(--fg-muted)]">
              Booking as <strong className="text-[var(--fg)]">{viewer.display_name}</strong> ·
              HMAC-SHA256 signed QR door pass.
            </p>
          </div>

          {pendingOrder ? (
            <div className="flyer-card relative space-y-5 p-5">
              <TapeStrip className="absolute -top-2.5 left-1/2 -translate-x-1/2" />
              <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-dashed border-[var(--paper-line)] pb-4">
                <div>
                  <StickerBadge tone="orange" tilt="0deg">
                    SPOT HELD
                  </StickerBadge>
                  <h2 className="font-poster mt-2 text-2xl text-[var(--ink)]">COMPLETE PAYMENT</h2>
                  <p className="num text-xs font-semibold text-[var(--ink)]/70">
                    ORDER: {pendingOrder.id}
                  </p>
                </div>
                {countdownLabel ? (
                  <div className="flex items-center gap-2 rounded-[4px] border-2 border-[var(--ink)] bg-[var(--acid)] px-3 py-1.5">
                    <Clock aria-hidden="true" className="size-4 text-[var(--ink)]" />
                    <span className="num text-base font-extrabold text-[var(--ink)]">
                      {countdownLabel}
                    </span>
                  </div>
                ) : null}
              </div>

              {/* Payment method pills */}
              <div className="space-y-2">
                <p className="font-mono text-xs font-bold text-[var(--ink)]/70 uppercase">
                  Payment Method
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {PAYMENT_METHODS.map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap')
                        setPayMethod(id)
                      }}
                      className={cn(
                        'flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-[var(--radius-card)] border-2 border-[var(--ink)] px-2 text-center text-xs font-bold transition-colors',
                        payMethod === id
                          ? 'bg-[var(--acid)] text-[var(--ink)] shadow-[3px_3px_0_#0A0A0B]'
                          : 'bg-white/70 text-[var(--ink)]/80 hover:bg-white'
                      )}
                    >
                      <Icon aria-hidden="true" className="size-4" />
                      <span className="line-clamp-1">{label.split(' ')[0]}</span>
                    </button>
                  ))}
                </div>
              </div>

              {secondsLeft === 0 ? (
                <div className="space-y-3 rounded-[var(--radius-card)] border-2 border-[var(--ink)] bg-[#FF3355]/20 p-4 text-sm text-[var(--ink)]">
                  <p className="font-bold">Hold window expired.</p>
                  <Button variant="inverted" onClick={() => setPendingOrder(null)}>
                    Start Fresh Reservation
                  </Button>
                </div>
              ) : demoCheckoutReady ? (
                <div className="space-y-3">
                  <div className="rounded-[4px] border border-[var(--ink)]/30 bg-white/60 p-3 text-xs font-medium text-[var(--ink)]/80">
                    Demo Mode active — no real ₹ charge. Tapping below simulates HMAC-verified{' '}
                    <strong>{payMethod.toUpperCase()}</strong> capture &amp; issues QR passes.
                  </div>
                  <Button
                    variant="primary"
                    size="lg"
                    fullWidth
                    loading={capturing}
                    onClick={handleDemoCapture}
                  >
                    <CheckCircle2 aria-hidden="true" className="size-5" />
                    <span>
                      Pay via {payMethod.toUpperCase()} (Demo) · {moneyAlways(pendingOrder.total_paise)}
                    </span>
                  </Button>
                </div>
              ) : (
                <Button
                  variant="primary"
                  size="lg"
                  fullWidth
                  onClick={() =>
                    pendingOrder.gateway_order_id &&
                    launchRazorpay(
                      {
                        key: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || '',
                        orderId: pendingOrder.gateway_order_id,
                        amount: pendingOrder.total_paise,
                      },
                      pendingOrder
                    )
                  }
                >
                  Pay via {payMethod.toUpperCase()} · {moneyAlways(pendingOrder.total_paise)}
                </Button>
              )}
            </div>
          ) : (
            <form
              onSubmit={handleSubmit(onSubmit)}
              className="space-y-5 rounded-[var(--radius-card)] border-2 border-[var(--border-bright)] bg-[var(--bg-elevated)] p-4 sm:p-6"
            >
              {!initialVipTable && event.tiers.length > 0 ? (
                <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
                  <div className="grid gap-1.5">
                    <label htmlFor="tier-select" className="text-sm font-semibold text-[var(--fg)]">
                      Ticket tier
                    </label>
                    <select
                      id="tier-select"
                      value={activeTier?.id || ''}
                      onChange={(e) => {
                        setTierId(e.target.value)
                        setQuantity(1)
                      }}
                      className="min-h-[48px] rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg)] px-3 text-base text-[var(--fg)]"
                    >
                      {event.tiers.map((t) => (
                        <option key={t.id} value={t.id} disabled={t.remaining <= 0}>
                          {t.name} — {money(t.price_paise)} ({t.remaining} left)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid gap-1.5">
                    <label htmlFor="qty-select" className="text-sm font-semibold text-[var(--fg)]">
                      Quantity
                    </label>
                    <select
                      id="qty-select"
                      value={quantity}
                      onChange={(e) => setQuantity(Number(e.target.value))}
                      className="num min-h-[48px] rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg)] px-3 text-base text-[var(--fg)]"
                    >
                      {Array.from(
                        {
                          length: Math.max(
                            1,
                            Math.min(
                              activeTier?.max_per_order ?? 6,
                              activeTier?.remaining ?? 1
                            )
                          ),
                        },
                        (_, idx) => idx + 1
                      ).map((n) => (
                        <option key={n} value={n}>
                          {n} {n === 1 ? 'pass' : 'passes'}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ) : null}

              {/* Preferred payment method */}
              <div className="space-y-2">
                <p className="font-mono text-xs font-bold text-[var(--fg-muted)] uppercase">
                  Pay With
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {PAYMENT_METHODS.map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap')
                        setPayMethod(id)
                      }}
                      className={cn(
                        'flex min-h-[50px] flex-col items-center justify-center gap-1 rounded-[var(--radius-card)] border px-2 text-xs font-bold transition-colors',
                        payMethod === id
                          ? 'border-[var(--ink)] bg-[var(--acid)] text-[var(--ink)] shadow-[3px_3px_0_#000]'
                          : 'border-[var(--border-bright)] bg-[var(--bg)] text-[var(--fg-muted)] hover:text-[var(--fg)]'
                      )}
                    >
                      <Icon aria-hidden="true" className="size-4" />
                      <span>{label.split(' ')[0]}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Door list full name"
                  required
                  error={errors.attendeeName?.message}
                  {...register('attendeeName')}
                />
                <Input
                  label="Mobile number"
                  required
                  placeholder="+91 98200 00000"
                  error={errors.attendeePhone?.message}
                  {...register('attendeePhone')}
                />
              </div>

              <Input
                label="Email for QR pass"
                type="email"
                placeholder="you@example.com"
                error={errors.attendeeEmail?.message}
                {...register('attendeeEmail')}
              />

              {event.is_private && !initialVipTable ? (
                <Input
                  label="Private invite code (if provided by host)"
                  placeholder="e.g. PALI2026"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                />
              ) : null}

              <div className="grid gap-4 border-t border-[var(--line)] pt-4 sm:grid-cols-2">
                {!initialVipTable ? (
                  <div className="space-y-1.5">
                    <label htmlFor="promo-code" className="text-sm font-semibold text-[var(--fg)]">
                      Promo code
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="promo-code"
                        value={discountInput}
                        onChange={(e) => setDiscountInput(e.target.value.toUpperCase())}
                        placeholder="AFTER10"
                        className="min-h-[48px] w-full rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg)] px-3 font-mono text-base text-[var(--fg)]"
                      />
                      <Button
                        variant="outline"
                        loading={discountBusy}
                        onClick={handleApplyDiscount}
                      >
                        Apply
                      </Button>
                    </div>
                  </div>
                ) : null}

                <div className="space-y-1.5">
                  <label htmlFor="ref-code" className="text-sm font-semibold text-[var(--fg)]">
                    Promoter code (optional)
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="ref-code"
                      value={referralInput}
                      onChange={(e) => setReferralInput(e.target.value.toUpperCase())}
                      placeholder="KABIR20"
                      className="min-h-[48px] w-full rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg)] px-3 font-mono text-base text-[var(--fg)]"
                    />
                    <Button
                      variant="outline"
                      loading={referralBusy}
                      onClick={handleVerifyReferral}
                    >
                      Verify
                    </Button>
                  </div>
                  {appliedReferral ? (
                    <p className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--acid)]">
                      <UserCheck aria-hidden="true" className="size-3.5" />
                      Crediting {appliedReferral.promoterName}
                    </p>
                  ) : null}
                </div>
              </div>

              <Checkbox
                label={`I confirm I am ${event.age_restriction > 0 ? `${event.age_restriction}+` : 'eligible'} and accept the venue rules & refund policy`}
                description="Government ID required at door check-in."
                error={errors.ageAccepted?.message}
                {...register('ageAccepted')}
              />

              <Button type="submit" variant="primary" size="lg" fullWidth loading={submitting}>
                <Ticket aria-hidden="true" className="size-5" />
                <span>
                  {event.approval_required && existingOrder?.status !== 'approved'
                    ? 'Submit Guestlist Request'
                    : liveBreakdown.totalPaise === 0
                      ? 'Confirm Free RSVP'
                      : `Reserve & Pay · ${moneyAlways(liveBreakdown.totalPaise)}`}
                </span>
              </Button>
            </form>
          )}
        </div>

        {/* Right: Perforated Paper Receipt Stub */}
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="flyer-card relative space-y-4 p-5">
            <TapeStrip className="absolute -top-2.5 left-1/2 -translate-x-1/2" />

            <div className="flex gap-3 border-b-2 border-dashed border-[var(--paper-line)] pb-4">
              <div className="relative size-16 shrink-0 overflow-hidden rounded-[4px] border-2 border-[var(--ink)] bg-[var(--ink)]">
                <Image
                  src={coverSrc}
                  alt={event.title}
                  fill
                  sizes="64px"
                  onError={() => setCoverErr(true)}
                  className="object-cover"
                />
              </div>
              <div className="min-w-0">
                <p className="font-poster text-xl text-[var(--ink)]">{event.title}</p>
                <p className="num mt-0.5 text-xs font-bold text-[var(--ink)]/70">
                  {formatISTDate(event.starts_at, { short: true })} · {event.area}
                </p>
              </div>
            </div>

            <div className="space-y-2.5 text-sm font-semibold text-[var(--ink)]">
              <div className="flex items-center justify-between">
                <span>
                  {initialVipTable
                    ? `${initialVipTable.name} (Deposit)`
                    : `${activeTier?.name || 'Pass'} × ${quantity}`}
                </span>
                <span className="num">{moneyAlways(liveBreakdown.subtotalPaise)}</span>
              </div>

              {liveBreakdown.discountPaise > 0 ? (
                <div className="flex items-center justify-between text-[#15803D]">
                  <span className="inline-flex items-center gap-1">
                    <Tag aria-hidden="true" className="size-3.5" />
                    Promo ({appliedDiscountCode})
                  </span>
                  <span className="num">-{moneyAlways(liveBreakdown.discountPaise)}</span>
                </div>
              ) : null}

              <div className="flex items-center justify-between text-xs text-[var(--ink)]/70">
                <span>Platform fee (included)</span>
                <span className="num">{moneyAlways(liveBreakdown.platformFeePaise)}</span>
              </div>

              <div className="flex items-center justify-between text-[var(--ink)]/80">
                <span>Gateway fee</span>
                <span className="num">{moneyAlways(liveBreakdown.gatewayFeePaise)}</span>
              </div>

              <div className="ticket-tear-seam flex items-center justify-between pt-4">
                <span className="font-poster text-xl">TOTAL</span>
                <span className="num text-2xl font-extrabold">
                  {moneyAlways(liveBreakdown.totalPaise)}
                </span>
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-[4px] border border-[var(--ink)]/25 bg-white/55 p-3 text-xs font-medium text-[var(--ink)]/80">
              <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--orange)]" />
              <span>Server-side paise calculation · HMAC-SHA256 signed QR passes.</span>
            </div>
          </div>
        </aside>
      </div>
    </main>
  )
}
