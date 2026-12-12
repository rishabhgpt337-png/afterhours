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
  CheckCircle2,
  Clock,
  Lock,
  ShieldCheck,
  Tag,
  Ticket,
  UserCheck,
} from 'lucide-react'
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
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { useToast } from '@/components/ui/toast'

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
    message: 'You must confirm the venue age requirement and refund terms.',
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
  const [demoCheckoutReady, setDemoCheckoutReady] = useState(
    Boolean(existingOrder && existingOrder.status === 'pending' && demoMode)
  )
  const [submitting, setSubmitting] = useState(false)
  const [capturing, setCapturing] = useState(false)
  const [demoLoginBusy, setDemoLoginBusy] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null)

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

  // Hold countdown timer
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
      toast({
        title: `Code ${data.discount.code} applied`,
        description: `Saved ${moneyAlways(data.discountPaise)} on this booking.`,
        variant: 'success',
      })
    } catch (error) {
      setAppliedDiscountCode(null)
      setDiscountPaise(0)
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
      toast({
        title: `Promoter ${data.promoterName} credited`,
        variant: 'success',
      })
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

  async function launchRazorpay(rzp: { key: string; orderId: string; amount: number }, order: Order) {
    const loaded = await loadRazorpayScript()
    const RazorpayCtor = getWindowRazorpay()
    if (!loaded || !RazorpayCtor) {
      toast({
        title: 'Razorpay Checkout could not load',
        description: 'Check your network connection or disable script blockers.',
        variant: 'destructive',
      })
      return
    }
    const vals = getValues()
    const instance = new RazorpayCtor({
      key: rzp.key,
      amount: rzp.amount,
      currency: 'INR',
      name: 'Afterhours Mumbai',
      description: event.title,
      order_id: rzp.orderId,
      prefill: {
        name: vals.attendeeName,
        email: vals.attendeeEmail,
        contact: vals.attendeePhone,
      },
      theme: { color: '#7c3aed' },
      handler: () => {
        toast({
          title: 'Payment authorized',
          description: 'Confirming your QR passes...',
          variant: 'success',
        })
        router.push(`/account/tickets?order=${encodeURIComponent(order.id)}`)
      },
    })
    instance.open()
  }

  async function onSubmit(values: AttendeeFormValues) {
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
        toast({
          title: 'Pass confirmed!',
          description: 'Your signed QR ticket is ready in My Tickets.',
          variant: 'success',
        })
        router.push(`/account/tickets?order=${encodeURIComponent(createdOrder.id)}`)
        return
      }

      if (createdOrder.status === 'requested') {
        setRequestedOrder(createdOrder)
        toast({
          title: 'Guestlist request submitted',
          description: 'We will notify you once the host approves your spot.',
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
      toast({
        title: 'Payment captured (Demo Mode)',
        description: 'Your QR tickets are issued.',
        variant: 'success',
      })
      router.push(`/account/tickets?order=${encodeURIComponent(pendingOrder.id)}`)
    } catch (error) {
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
      <main className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
        <div className="space-y-6 rounded-[var(--radius-xl)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] p-8 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-glow)]">
            <Lock aria-hidden="true" className="size-6" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-bold text-[var(--fg)]">
              Sign in to complete checkout
            </h1>
            <p className="text-sm text-[var(--fg-muted)]">
              Signed QR tickets and private-venue unlocks are tied to your verified Afterhours
              account.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
            <Link
              href={`/auth?next=${encodeURIComponent(checkoutPath)}`}
              className="inline-flex min-h-[48px] items-center justify-center rounded-[var(--radius-md)] bg-[var(--accent)] px-6 text-sm font-medium text-[var(--fg)] hover:bg-[var(--accent-glow)]"
            >
              Sign in / Create account
            </Link>
            {demoMode ? (
              <Button
                variant="outline"
                size="lg"
                loading={demoLoginBusy}
                onClick={handleDemoAttendeeSignIn}
              >
                Continue as Demo Attendee
              </Button>
            ) : null}
          </div>
        </div>
      </main>
    )
  }

  if (requestedOrder) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
        <div className="space-y-6 rounded-[var(--radius-xl)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] p-8">
          <Badge variant="warning">Awaiting host approval</Badge>
          <h1 className="font-display text-3xl font-bold text-[var(--fg)]">
            Request sent for {event.title}
          </h1>
          <p className="text-sm leading-relaxed text-[var(--fg-muted)]">
            The host reviews guestlist requests before unlocking payment and exact venue coordinates
            in {event.area}. Track your request status anytime in My Tickets.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/account/tickets"
              className="inline-flex min-h-[44px] items-center rounded-[var(--radius-sm)] bg-[var(--accent)] px-5 text-sm font-medium text-[var(--fg)]"
            >
              Go to My Tickets
            </Link>
            <Link
              href={`/events/${event.slug}`}
              className="inline-flex min-h-[44px] items-center rounded-[var(--radius-sm)] border border-[var(--border-bright)] px-5 text-sm font-medium text-[var(--fg)]"
            >
              Back to event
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

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <Link
        href={`/events/${event.slug}`}
        className="mb-6 inline-flex min-h-[40px] items-center gap-2 text-sm text-[var(--fg-muted)] hover:text-[var(--fg)]"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        <span>Back to {event.title}</span>
      </Link>

      <div className="grid gap-8 lg:grid-cols-[1fr_400px]">
        {/* Left column: Attendee form & Payment step */}
        <div className="space-y-6">
          <div className="space-y-1">
            <h1 className="font-display text-3xl font-bold text-[var(--fg)]">
              {isVipMode ? 'Reserve VIP table' : 'Checkout'}
            </h1>
            <p className="text-sm text-[var(--fg-muted)]">
              Booking as <span className="text-[var(--fg)]">{viewer.display_name}</span>. Tickets
              are cryptographically signed for door scanning.
            </p>
          </div>

          {pendingOrder ? (
            <div className="space-y-5 rounded-[var(--radius-xl)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
                <div>
                  <Badge variant="info">Inventory reserved</Badge>
                  <h2 className="mt-2 font-display text-xl font-bold text-[var(--fg)]">
                    Complete payment
                  </h2>
                  <p className="num font-mono text-xs text-[var(--fg-muted)]">
                    Order ID: {pendingOrder.id}
                  </p>
                </div>
                {countdownLabel ? (
                  <div className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-bright)] bg-[var(--bg)] px-3 py-2">
                    <Clock aria-hidden="true" className="size-4 text-[var(--warning)]" />
                    <span className="num font-mono text-sm font-semibold text-[var(--fg)]">
                      {countdownLabel}
                    </span>
                  </div>
                ) : null}
              </div>

              {secondsLeft === 0 ? (
                <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--destructive)] bg-[color-mix(in_oklch,var(--destructive)_12%,transparent)] p-4 text-sm">
                  <p className="font-medium text-[var(--fg)]">Hold window expired.</p>
                  <Button variant="outline" onClick={() => setPendingOrder(null)}>
                    Start fresh reservation
                  </Button>
                </div>
              ) : demoCheckoutReady ? (
                <div className="space-y-4">
                  <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] p-4 text-xs leading-relaxed text-[var(--fg-muted)]">
                    Demo Mode is active (no live Razorpay charge). Clicking{' '}
                    <strong className="text-[var(--fg)]">Pay (demo)</strong> simulates an
                    HMAC-verified capture, issues signed QR passes, and logs the organizer payout
                    entry.
                  </div>
                  <Button
                    variant="primary"
                    size="lg"
                    fullWidth
                    loading={capturing}
                    onClick={handleDemoCapture}
                  >
                    <CheckCircle2 aria-hidden="true" className="size-4" />
                    <span>Pay (demo) · {moneyAlways(pendingOrder.total_paise)}</span>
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
                  Open Razorpay Checkout · {moneyAlways(pendingOrder.total_paise)}
                </Button>
              )}
            </div>
          ) : (
            <form
              onSubmit={handleSubmit(onSubmit)}
              className="space-y-6 rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--bg-elevated)] p-6"
            >
              {/* Tier & quantity selector if not VIP */}
              {!initialVipTable && event.tiers.length > 0 ? (
                <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
                  <div className="grid gap-1.5">
                    <label htmlFor="tier-select" className="text-sm font-medium text-[var(--fg)]">
                      Ticket tier
                    </label>
                    <select
                      id="tier-select"
                      value={activeTier?.id || ''}
                      onChange={(e) => {
                        setTierId(e.target.value)
                        setQuantity(1)
                      }}
                      className="min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--border-bright)] bg-[var(--bg)] px-3 text-sm text-[var(--fg)]"
                    >
                      {event.tiers.map((t) => (
                        <option key={t.id} value={t.id} disabled={t.remaining <= 0}>
                          {t.name} — {money(t.price_paise)} ({t.remaining} left)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid gap-1.5">
                    <label htmlFor="qty-select" className="text-sm font-medium text-[var(--fg)]">
                      Quantity
                    </label>
                    <select
                      id="qty-select"
                      value={quantity}
                      onChange={(e) => setQuantity(Number(e.target.value))}
                      className="num min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--border-bright)] bg-[var(--bg)] px-3 font-mono text-sm text-[var(--fg)]"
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

              {/* Attendee inputs */}
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Attendee full name"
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
                label="Email for QR pass delivery"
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

              {/* Promo & Referral codes */}
              <div className="grid gap-4 border-t border-[var(--border)] pt-5 sm:grid-cols-2">
                {!initialVipTable ? (
                  <div className="space-y-1.5">
                    <label htmlFor="promo-code" className="text-sm font-medium text-[var(--fg)]">
                      Discount code
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="promo-code"
                        value={discountInput}
                        onChange={(e) => setDiscountInput(e.target.value.toUpperCase())}
                        placeholder="AFTER10 / BANDRA200"
                        className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--border-bright)] bg-[var(--bg)] px-3 font-mono text-xs text-[var(--fg)]"
                      />
                      <Button
                        variant="outline"
                        size="sm"
                        loading={discountBusy}
                        onClick={handleApplyDiscount}
                      >
                        Apply
                      </Button>
                    </div>
                  </div>
                ) : null}

                <div className="space-y-1.5">
                  <label htmlFor="ref-code" className="text-sm font-medium text-[var(--fg)]">
                    Promoter referral code (optional)
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="ref-code"
                      value={referralInput}
                      onChange={(e) => setReferralInput(e.target.value.toUpperCase())}
                      placeholder="e.g. KABIR20"
                      className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--border-bright)] bg-[var(--bg)] px-3 font-mono text-xs text-[var(--fg)]"
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      loading={referralBusy}
                      onClick={handleVerifyReferral}
                    >
                      Verify
                    </Button>
                  </div>
                  {appliedReferral ? (
                    <p className="inline-flex items-center gap-1 text-xs text-[var(--success)]">
                      <UserCheck aria-hidden="true" className="size-3.5" />
                      Crediting {appliedReferral.promoterName}
                    </p>
                  ) : null}
                </div>
              </div>

              <Checkbox
                label={`I confirm I am ${event.age_restriction > 0 ? `${event.age_restriction}+` : 'eligible'} and accept the Afterhours terms & refund policy`}
                description="Valid government ID is checked at the venue gate."
                error={errors.ageAccepted?.message}
                {...register('ageAccepted')}
              />

              <Button type="submit" variant="primary" size="lg" fullWidth loading={submitting}>
                <Ticket aria-hidden="true" className="size-4" />
                <span>
                  {event.approval_required && existingOrder?.status !== 'approved'
                    ? 'Submit guestlist request'
                    : liveBreakdown.totalPaise === 0
                      ? 'Confirm free RSVP'
                      : `Reserve & continue · ${moneyAlways(liveBreakdown.totalPaise)}`}
                </span>
              </Button>
            </form>
          )}
        </div>

        {/* Right column: Exact Integer-Paise Summary */}
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="space-y-5 rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--bg-elevated)] p-6">
            <div className="flex gap-3.5 border-b border-[var(--border)] pb-4">
              <div className="relative size-16 shrink-0 overflow-hidden rounded-[var(--radius-md)] bg-[var(--bg-raised)]">
                <Image
                  src={event.cover}
                  alt={event.title}
                  fill
                  sizes="64px"
                  className="object-cover"
                />
              </div>
              <div className="min-w-0">
                <p className="font-display text-base font-semibold text-[var(--fg)]">
                  {event.title}
                </p>
                <p className="num mt-0.5 font-mono text-xs text-[var(--fg-muted)]">
                  {formatISTDate(event.starts_at, { short: true })} · {event.area}
                </p>
              </div>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between text-[var(--fg-muted)]">
                <span>
                  {initialVipTable
                    ? `${initialVipTable.name} (Deposit)`
                    : `${activeTier?.name || 'Pass'} × ${quantity}`}
                </span>
                <span className="num font-mono text-[var(--fg)]">
                  {moneyAlways(liveBreakdown.subtotalPaise)}
                </span>
              </div>

              {liveBreakdown.discountPaise > 0 ? (
                <div className="flex items-center justify-between text-[var(--success)]">
                  <span className="inline-flex items-center gap-1">
                    <Tag aria-hidden="true" className="size-3.5" />
                    Discount ({appliedDiscountCode})
                  </span>
                  <span className="num font-mono">
                    -{moneyAlways(liveBreakdown.discountPaise)}
                  </span>
                </div>
              ) : null}

              <div className="flex items-center justify-between text-xs text-[var(--fg-muted)]">
                <span>Platform fee (included in ticket)</span>
                <span className="num font-mono">
                  {moneyAlways(liveBreakdown.platformFeePaise)}
                </span>
              </div>

              <div className="flex items-center justify-between text-[var(--fg-muted)]">
                <span>Payment gateway fee</span>
                <span className="num font-mono text-[var(--fg)]">
                  {moneyAlways(liveBreakdown.gatewayFeePaise)}
                </span>
              </div>

              <div className="flex items-center justify-between border-t border-[var(--border)] pt-3">
                <span className="font-display text-base font-bold text-[var(--fg)]">Total</span>
                <span className="num font-mono text-xl font-bold text-[var(--fg)]">
                  {moneyAlways(liveBreakdown.totalPaise)}
                </span>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] p-3.5 text-xs text-[var(--fg-muted)]">
              <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--accent-glow)]" />
              <span>
                All pricing is calculated server-side in integer paise. QR passes are HMAC-SHA256
                signed.
              </span>
            </div>
          </div>
        </aside>
      </div>
    </main>
  )
}
