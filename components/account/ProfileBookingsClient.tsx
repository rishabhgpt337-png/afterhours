'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  ArrowRight,
  BadgeCheck,
  Bell,
  Building2,
  CheckCheck,
  LogOut,
  Megaphone,
  PlusCircle,
  ReceiptText,
  Sparkles,
  UserRound,
} from 'lucide-react'
import {
  formatISTDate,
  formatRelativeOrIST,
  moneyAlways,
  type NotificationItem,
  type OrderStatus,
  type OrderType,
  type Profile,
} from '@/lib/types'
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
} from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'
import { AccountNav } from './AccountNav'

export interface BookingLedgerItem {
  id: string
  order_type: OrderType
  status: OrderStatus
  can_resume: boolean
  can_confirm: boolean
  attendance_confirmed: boolean
  case_status: string | null
  payment_id: string | null
  refund_id: string | null
  refund_amount: number | null
  quantity: number
  total_paise: number
  discount_paise: number
  discount_code: string | null
  referral_code: string | null
  created_at: string
  paid_at: string | null
  event_id: string | null
  event_title: string | null
  event_slug: string | null
  starts_at: string | null
  club_id: string | null
  club_name: string | null
  club_slug: string | null
  tier_id: string | null
  tier_name: string | null
  vip_table_id: string | null
  vip_table_name: string | null
}

function BookingSafety({ order }: { order: BookingLedgerItem }) {
  const { toast } = useToast()
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [reason, setReason] = useState('')
  async function submit(action: 'confirm' | 'dispute') {
    setBusy(true)
    try {
      const res = await fetch('/api/host/safety', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, orderId: order.id, ...(action === 'dispute' ? { reason } : {}) }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Try again later.')
      toast({ title: action === 'confirm' ? 'Attendance confirmed' : 'Issue reported for review', variant: 'success' })
      setReason('')
      router.refresh()
    } catch (error) {
      toast({ title: 'Could not update booking', description: error instanceof Error ? error.message : 'Try again.', variant: 'destructive' })
    } finally { setBusy(false) }
  }
  return <div className="grid gap-2 text-sm">
    {order.attendance_confirmed ? <p>Attendance confirmed</p> : order.can_confirm && !order.case_status ?
      <Button variant="ghost" disabled={busy} onClick={() => submit('confirm')}>I attended this event</Button> : null}
    {order.case_status ? <p>Issue status · {order.case_status}</p> :
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Report a booking issue" disabled={busy} value={reason}
          onChange={event => setReason(event.target.value)} className="min-h-11 max-w-full rounded-xl bg-[var(--bg)] px-3">
          <option value="">Report an issue</option>
          <option value="no_show">Event did not happen</option>
          <option value="fraud">Suspected fraud</option>
          <option value="cancelled">Event cancelled</option>
          <option value="other">Other issue</option>
        </select>
        {reason && <Button variant="destructive" disabled={busy} onClick={() => submit('dispute')}>Submit report</Button>}
      </div>}
  </div>
}

const profileSchema = z.object({
  display_name: z.string().trim().min(2, 'Display name must be at least 2 characters.').max(60),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .refine(
      (v) => v === '' || /^[a-z0-9_]{3,30}$/.test(v),
      'Username must be 3-30 lowercase letters, numbers, or underscores.'
    ),
  phone: z.string().trim().max(24),
  city: z.string().trim().min(2, 'City is required.').max(40),
  bio: z.string().trim().max(400),
  instagram: z.string().trim().max(60),
  avatar: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || /^https?:\/\/.+/i.test(v),
      'Avatar must be a valid http(s) image URL.'
    ),
})

type ProfileFormValues = z.infer<typeof profileSchema>

function orderStatusMeta(status: OrderStatus): {
  label: string
  variant: 'success' | 'warning' | 'destructive' | 'info' | 'default'
} {
  switch (status) {
    case 'confirmed':
      return { label: 'Confirmed', variant: 'success' }
    case 'approved':
      return { label: 'Approved', variant: 'info' }
    case 'requested':
      return { label: 'Requested', variant: 'warning' }
    case 'pending':
    case 'creating':
      return { label: 'Pending', variant: 'warning' }
    case 'refunded':
      return { label: 'Refunded', variant: 'default' }
    case 'declined':
    case 'cancelled':
    case 'failed':
    case 'expired':
      return {
        label: status.charAt(0).toUpperCase() + status.slice(1),
        variant: 'destructive',
      }
    default:
      return { label: status, variant: 'default' }
  }
}

function orderTypeLabel(type: OrderType): string {
  if (type === 'vip_table') return 'VIP Table'
  if (type === 'subscription') return 'Club Plan'
  return 'Ticket'
}

export function ProfileBookingsClient({
  initialProfile,
  bookings,
  initialNotifications,
  demoMode,
}: {
  initialProfile: Profile
  bookings: BookingLedgerItem[]
  initialNotifications: NotificationItem[]
  demoMode: boolean
}) {
  const router = useRouter()
  const { toast } = useToast()

  const [profile, setProfile] = useState<Profile>(initialProfile)
  const [notifications, setNotifications] = useState<NotificationItem[]>(initialNotifications)
  const [markingNotifId, setMarkingNotifId] = useState<string | null>(null)
  const [signingOut, setSigningOut] = useState(false)

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      display_name: initialProfile.display_name,
      username: initialProfile.username ?? '',
      phone: initialProfile.phone ?? '',
      city: initialProfile.city || 'Mumbai',
      bio: initialProfile.bio || '',
      instagram: initialProfile.instagram || '',
      avatar: initialProfile.avatar ?? '',
    },
  })

  const unreadCount = notifications.filter((n) => !n.read_at).length

  async function onProfileSubmit(values: ProfileFormValues) {
    try {
      const res = await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'update-profile', ...values }),
      })
      const data = (await res.json()) as { error?: string; profile?: Profile }
      if (!res.ok || !data.profile) {
        throw new Error(data.error || 'Could not update profile.')
      }
      setProfile(data.profile)
      toast({
        title: 'Profile updated',
        description: 'Your dwn2night profile details are saved.',
        variant: 'success',
      })
      router.refresh()
    } catch (err) {
      toast({
        title: 'Save failed',
        description: err instanceof Error ? err.message : 'Please check your input.',
        variant: 'destructive',
      })
    }
  }

  async function markNotificationRead(id?: string) {
    setMarkingNotifId(id ?? 'all')
    try {
      const res = await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'mark-notifications-read', ...(id ? { id } : {}) }),
      })
      if (!res.ok) throw new Error('Could not mark notification read.')
      const nowIso = new Date().toISOString()
      setNotifications((prev) =>
        prev.map((item) => (!id || item.id === id ? { ...item, read_at: item.read_at ?? nowIso } : item))
      )
      router.refresh()
    } catch (err) {
      toast({
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'destructive',
      })
    } finally {
      setMarkingNotifId(null)
    }
  }

  async function handleSignOut() {
    setSigningOut(true)
    try {
      await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'logout' }),
      })
      router.push('/auth')
      router.refresh()
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <AccountNav />

      {/* Profile Identity Header */}
      <Card className="mb-6">
        <CardContent className="flex flex-col justify-between gap-6 p-6 lg:flex-row lg:items-center">
          <div className="flex items-start gap-4">
            <Avatar src={profile.avatar} name={profile.display_name} size="xl" />
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-2xl font-bold text-[var(--fg)] sm:text-3xl">
                  {profile.display_name}
                </h1>
                {profile.is_verified ? (
                  <BadgeCheck aria-label="Verified profile" className="size-5 text-[var(--accent-glow)]" />
                ) : null}
                <Badge variant="accent" className="capitalize">
                  {profile.role.replace('_', ' ')}
                </Badge>
              </div>
              <p className="text-sm text-[var(--fg-muted)]">
                {profile.username ? (
                  <span className="font-mono text-[var(--fg)]">@{profile.username}</span>
                ) : (
                  <span>No username set</span>
                )}
                {' · '}
                <span>{profile.city}</span>
                {profile.instagram ? ` · ${profile.instagram}` : ''}
              </p>
              {profile.bio ? (
                <p className="max-w-2xl text-sm text-[var(--fg-muted)]">{profile.bio}</p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {demoMode && <select className="min-h-11 rounded-lg bg-[var(--bg-raised)] px-3 text-sm" aria-label="Switch demo role" value={initialProfile.role} onChange={async e=>{
              const result=await fetch('/api/account',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'switch-demo-role',role:e.target.value})})
              if(result.ok)window.location.assign('/')
            }}>
              <option value="attendee">Attendee</option><option value="host">Host</option>
              <option value="club_owner">Club owner</option><option value="promoter">Promoter</option>
              <option value="staff">Door staff</option><option value="admin">Admin</option>
            </select>}
            <Button variant="ghost" onClick={handleSignOut} loading={signingOut}>
              <LogOut aria-hidden="true" className="size-4" />
              <span>{demoMode ? 'Reset Demo' : 'Sign Out'}</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Role Upgrade & Organizer Quick Links */}
      <div className="mb-8 grid gap-3 sm:grid-cols-3">
        <Link
          href="/host"
          className="group flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)] p-4 transition-colors hover:border-[var(--accent)]"
        >
          <div className="flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--accent-soft)] text-[var(--accent-glow)]">
              <PlusCircle aria-hidden="true" className="size-5" />
            </div>
            <div>
              <p className="font-display text-sm font-semibold text-[var(--fg)]">Become a Host</p>
              <p className="text-xs text-[var(--fg-muted)]">Launch house parties &amp; guestlists</p>
            </div>
          </div>
          <ArrowRight aria-hidden="true" className="size-4 text-[var(--fg-muted)] group-hover:text-[var(--fg)]" />
        </Link>

        <Link
          href="/club/onboarding"
          className="group flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)] p-4 transition-colors hover:border-[var(--accent)]"
        >
          <div className="flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--accent-soft)] text-[var(--accent-glow)]">
              <Building2 aria-hidden="true" className="size-5" />
            </div>
            <div>
              <p className="font-display text-sm font-semibold text-[var(--fg)]">List a Mumbai Club</p>
              <p className="text-xs text-[var(--fg-muted)]">VIP tables, staff &amp; Route payouts</p>
            </div>
          </div>
          <ArrowRight aria-hidden="true" className="size-4 text-[var(--fg-muted)] group-hover:text-[var(--fg)]" />
        </Link>

        <Link
          href="/promoter"
          className="group flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)] p-4 transition-colors hover:border-[var(--accent)]"
        >
          <div className="flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--accent-soft)] text-[var(--accent-glow)]">
              <Megaphone aria-hidden="true" className="size-5" />
            </div>
            <div>
              <p className="font-display text-sm font-semibold text-[var(--fg)]">Become a Promoter</p>
              <p className="text-xs text-[var(--fg-muted)]">Earn referral commissions per table</p>
            </div>
          </div>
          <ArrowRight aria-hidden="true" className="size-4 text-[var(--fg-muted)] group-hover:text-[var(--fg)]" />
        </Link>
      </div>

      {/* Main Tabs */}
      <Tabs defaultValue="bookings">
        <TabsList variant="underline">
          <TabsTrigger value="bookings">
            <ReceiptText aria-hidden="true" className="size-4" />
            <span>Orders &amp; VIP Tables</span>
            <Badge variant="default" className="num px-2 py-0 text-[11px]">
              {bookings.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="profile">
            <UserRound aria-hidden="true" className="size-4" />
            <span>Edit Profile</span>
          </TabsTrigger>
          <TabsTrigger value="notifications">
            <Bell aria-hidden="true" className="size-4" />
            <span>Notifications</span>
            <Badge variant={unreadCount > 0 ? 'accent' : 'default'} className="num px-2 py-0 text-[11px]">
              {unreadCount > 0 ? `${unreadCount} new` : notifications.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Orders & VIP Tables */}
        <TabsContent value="bookings" className="pt-2">
          {bookings.length > 0 ? (
            <div className="grid gap-3 md:grid-cols-2">
              {bookings.map((order) => {
                const meta = orderStatusMeta(order.status)
                const canPay = order.status === 'approved' || order.can_resume
                const checkoutQuery = new URLSearchParams({ orderId: order.id })
                if (order.tier_id) {
                  checkoutQuery.set('tier', order.tier_id)
                  checkoutQuery.set('qty', String(order.quantity))
                }
                if (order.vip_table_id) {
                  checkoutQuery.set('vipTable', order.vip_table_id)
                }

                return (
                  <div
                    key={order.id}
                    className="flex flex-col justify-between gap-3 rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={meta.variant}>{meta.label}</Badge>
                          <span className="num text-xs text-[var(--fg-muted)]">
                            {formatISTDate(order.created_at, { short: true })}
                          </span>
                        </div>
                        <div className="mt-1.5">
                          {order.event_slug ? (
                            <Link
                              href={`/events/${order.event_slug}`}
                              className="font-poster text-xl text-[var(--fg)] hover:text-[var(--orange)]"
                            >
                              {order.event_title}
                            </Link>
                          ) : order.club_slug ? (
                            <Link
                              href={`/clubs/${order.club_slug}`}
                              className="font-poster text-xl text-[var(--fg)] hover:text-[var(--orange)]"
                            >
                              {order.club_name}
                            </Link>
                          ) : (
                            <span className="font-poster text-xl text-[var(--fg)]">
                              dwn2night Order
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
                          {orderTypeLabel(order.order_type)} · {order.quantity}× ·{' '}
                          {order.vip_table_name || order.tier_name || 'Standard'}
                        </p>
                      </div>
                      <span className="num shrink-0 text-base font-extrabold text-[var(--acid)]">
                        {moneyAlways(order.total_paise)}
                      </span>
                    </div>

                    {order.payment_id && <p className="break-all text-xs text-[var(--fg-muted)]">Demo receipt · {order.payment_id}</p>}
                    {order.refund_id && <p className="break-all text-xs">Demo refund · {moneyAlways(order.refund_amount ?? 0)} · {order.refund_id}</p>}
                    {order.status === 'confirmed' && order.event_id && order.total_paise > 0 && <BookingSafety order={order} />}
                    <div className="flex items-center justify-between border-t border-[var(--line)] pt-2.5">
                      <span className="num text-[11px] text-[var(--fg-subtle)]">{order.id}</span>
                      {order.status === 'confirmed' && order.order_type !== 'subscription' ? (
                        <Link
                          href="/account/tickets"
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg)] px-3 text-xs font-bold text-[var(--fg)] uppercase hover:border-[var(--acid)]"
                        >
                          <span>QR Ticket</span>
                          <ArrowRight aria-hidden="true" className="size-3.5" />
                        </Link>
                      ) : canPay && order.event_slug ? (
                        <Link
                          href={`/events/${order.event_slug}/checkout?${checkoutQuery.toString()}`}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--radius-card)] border-2 border-[var(--ink)] bg-[var(--orange)] px-3 text-xs font-extrabold text-[var(--ink)] uppercase"
                        >
                          <span>{order.can_resume ? 'Resume payment' : 'Pay Now'}</span>
                          <ArrowRight aria-hidden="true" className="size-3.5" />
                        </Link>
                      ) : order.event_slug ? (
                        <Link
                          href={`/events/${order.event_slug}`}
                          className="inline-flex min-h-[40px] items-center gap-1 px-2 text-xs font-semibold text-[var(--fg-muted)] hover:text-[var(--fg)]"
                        >
                          View Flyer
                        </Link>
                      ) : null}
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <EmptyState
              icon={<ReceiptText className="size-5" />}
              title="No bookings yet"
              description="Your ticket purchases, VIP table deposits, and guestlist requests will appear here."
              action={
                <Link
                  href="/events"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--radius-sm)] bg-[var(--accent)] px-4 text-sm font-medium text-[var(--fg)]"
                >
                  Explore Events
                </Link>
              }
            />
          )}
        </TabsContent>

        {/* Tab 2: Edit Profile */}
        <TabsContent value="profile" className="pt-2">
          <Card className="max-w-2xl">
            <CardHeader>
              <CardTitle>Profile Settings</CardTitle>
              <CardDescription>
                This info appears on your guestlist requests, transferred passes, and organizer card.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={form.handleSubmit(onProfileSubmit)} className="grid gap-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Display Name"
                    required
                    error={form.formState.errors.display_name?.message}
                    {...form.register('display_name')}
                  />
                  <Input
                    label="Username"
                    placeholder="aarav_m"
                    helper="Used for direct ticket transfers"
                    error={form.formState.errors.username?.message}
                    {...form.register('username')}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="City"
                    placeholder="Mumbai"
                    error={form.formState.errors.city?.message}
                    {...form.register('city')}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Instagram Handle"
                    placeholder="@aarav.mumbai"
                    error={form.formState.errors.instagram?.message}
                    {...form.register('instagram')}
                  />
                  <Input
                    label="Avatar Image URL"
                    placeholder="https://images.unsplash.com/..."
                    error={form.formState.errors.avatar?.message}
                    {...form.register('avatar')}
                  />
                </div>

                <Textarea
                  label="Bio"
                  placeholder="Tell hosts and friends what nights you're into..."
                  error={form.formState.errors.bio?.message}
                  {...form.register('bio')}
                />

                <div className="flex justify-end pt-2">
                  <Button type="submit" variant="primary" loading={form.formState.isSubmitting}>
                    Save Profile
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: Notifications */}
        <TabsContent value="notifications" className="pt-2">
          <div className="mb-4 flex items-center justify-between gap-3">
            <p className="text-sm text-[var(--fg-muted)]">
              Ticket confirmations, private address unlocks, and payout alerts.
            </p>
            {unreadCount > 0 ? (
              <Button
                size="sm"
                variant="outline"
                loading={markingNotifId === 'all'}
                onClick={() => markNotificationRead()}
              >
                <CheckCheck aria-hidden="true" className="size-4" />
                Mark All Read
              </Button>
            ) : null}
          </div>

          {notifications.length > 0 ? (
            <div className="grid gap-2.5">
              {notifications.map((item) => {
                const isUnread = !item.read_at
                return (
                  <Card
                    key={item.id}
                    className={cn(
                      isUnread && 'border-[color-mix(in_oklch,var(--accent)_45%,var(--border))]'
                    )}
                  >
                    <CardContent className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          {isUnread ? (
                            <span className="size-2 shrink-0 rounded-full bg-[var(--accent)]" />
                          ) : null}
                          <p className="font-display text-sm font-semibold text-[var(--fg)]">
                            {item.title}
                          </p>
                          <Badge variant="outline" className="text-[10px] capitalize">
                            {item.kind}
                          </Badge>
                        </div>
                        <p className="text-sm text-[var(--fg-muted)]">{item.body}</p>
                        <p className="text-xs text-[var(--fg-subtle)]">
                          {formatRelativeOrIST(item.created_at)}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {item.link ? (
                          <Link
                            href={item.link}
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border-bright)] px-3 text-xs font-medium text-[var(--fg)] hover:bg-[var(--bg-raised)]"
                          >
                            <span>Open</span>
                            <ArrowRight aria-hidden="true" className="size-3.5" />
                          </Link>
                        ) : null}
                        {isUnread ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            loading={markingNotifId === item.id}
                            onClick={() => markNotificationRead(item.id)}
                          >
                            Mark read
                          </Button>
                        ) : null}
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          ) : (
            <EmptyState
              icon={<Bell className="size-5" />}
              title="All caught up"
              description="You have no notifications yet."
            />
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
