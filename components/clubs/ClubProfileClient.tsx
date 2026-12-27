'use client'

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Armchair,
  ArrowRight,
  AtSign,
  BadgeCheck,
  Calendar,
  Check,
  ExternalLink,
  MapPin,
  Star,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react'
import {
  formatISTDate,
  money,
  moneyAlways,
  type ClubCardData,
  type EventCardData,
  type Review,
  type VipTable,
} from '@/lib/types'
import { Avatar } from '@/components/ui/avatar'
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
import { Checkbox } from '@/components/ui/checkbox'
import { useToast } from '@/components/ui/toast'
import { EventCard } from '@/components/shared/EventCard'
import { safeImageUrl } from '@/lib/utils'

interface ClubProfileClientProps {
  club: ClubCardData
  upcomingEvents: EventCardData[]
  pastEvents: EventCardData[]
  vipTables: Array<VipTable & { event_slug?: string | null }>
  reviews: Review[]
  initialFollowing: boolean
  initialFavoriteIds: string[]
  isSignedIn: boolean
  demoMode: boolean
  viewerName?: string
  viewerPhone?: string | null
}

export function ClubProfileClient({
  club,
  upcomingEvents,
  pastEvents,
  vipTables,
  reviews,
  initialFollowing,
  initialFavoriteIds,
  isSignedIn,
  demoMode,
  viewerName = '',
  viewerPhone = '',
}: ClubProfileClientProps) {
  const router = useRouter()
  const { toast } = useToast()

  const [following, setFollowing] = useState(initialFollowing)
  const [followBusy, setFollowBusy] = useState(false)
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(() => new Set(initialFavoriteIds))

  // Fallback modal for club-level VIP tables not bound to a specific event slug
  const [vipDialogTable, setVipDialogTable] = useState<VipTable | null>(null)
  const [guestName, setGuestName] = useState(viewerName)
  const [guestPhone, setGuestPhone] = useState(viewerPhone || '')
  const [ageAccepted, setAgeAccepted] = useState(false)
  const [vipBusy, setVipBusy] = useState(false)

  async function handleToggleFollow() {
    if (!isSignedIn) {
      router.push(`/auth?next=${encodeURIComponent(`/clubs/${club.slug}`)}`)
      return
    }
    const next = !following
    setFollowBusy(true)
    setFollowing(next)
    try {
      const res = await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'toggle-follow', clubId: club.id, enabled: next }),
      })
      if (!res.ok) throw new Error('Follow failed')
      toast({
        title: next ? `Following ${club.name}` : `Unfollowed ${club.name}`,
        variant: 'success',
      })
    } catch {
      setFollowing(!next)
      toast({ title: 'Could not update follow', variant: 'destructive' })
    } finally {
      setFollowBusy(false)
    }
  }

  async function handleToggleFavorite(eventId: string, nextVal: boolean) {
    if (!isSignedIn) {
      router.push(`/auth?next=${encodeURIComponent(`/clubs/${club.slug}`)}`)
      return
    }
    setFavoriteIds((prev) => {
      const next = new Set(prev)
      if (nextVal) next.add(eventId)
      else next.delete(eventId)
      return next
    })
    try {
      const res = await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'toggle-favorite', eventId, enabled: nextVal }),
      })
      if (!res.ok) throw new Error('Favorite failed')
    } catch {
      toast({ title: 'Could not update saved event', variant: 'destructive' })
    }
  }

  function handleRequestVip(table: VipTable & { event_slug?: string | null }) {
    if (table.event_slug) {
      router.push(
        `/events/${table.event_slug}/checkout?vipTable=${encodeURIComponent(table.id)}`
      )
      return
    }
    if (!isSignedIn) {
      router.push(`/auth?next=${encodeURIComponent(`/clubs/${club.slug}`)}`)
      return
    }
    setVipDialogTable(table)
  }

  async function handleDirectVipBooking() {
    if (!vipDialogTable) return
    if (!guestName.trim() || !ageAccepted) {
      toast({
        title: 'Complete required fields',
        description: 'Enter guest name and confirm the 21+ venue policy.',
        variant: 'warning',
      })
      return
    }
    setVipBusy(true)
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create-vip-order',
          vipTableId: vipDialogTable.id,
          attendeeName: guestName.trim(),
          attendeePhone: guestPhone.trim() || undefined,
          ageAccepted,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'VIP reservation failed')
      if (data.demoCheckout && data.order?.id && demoMode) {
        const capRes = await fetch('/api/checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'demo-capture', orderId: data.order.id }),
        })
        const captured = await capRes.json()
        if (!capRes.ok || captured.order?.id !== data.order.id || captured.order?.status !== 'confirmed') {
          throw new Error(captured.error || 'Check your booking before trying again.')
        }
      } else if (data.order?.status !== 'confirmed') {
        throw new Error('Payment is pending. Check your bookings.')
      }
      setVipDialogTable(null)
      toast({ title: 'VIP table reserved', variant: 'success' })
      router.push('/account/tickets')
    } catch (error) {
      toast({
        title: 'Reservation failed',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      })
    } finally {
      setVipBusy(false)
    }
  }

  const instagramHandle = club.socials?.instagram?.replace(/^@/, '')
  const rawWebsiteUrl = club.socials?.website?.trim()
  const websiteUrl =
    rawWebsiteUrl && /^https?:\/\//i.test(rawWebsiteUrl) ? rawWebsiteUrl : undefined

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Cover Header */}
      <section className="overflow-hidden rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--bg-elevated)]">
        <div className="relative min-h-[300px] w-full bg-[var(--bg-raised)] sm:aspect-[21/9] sm:min-h-[260px]">
          <Image
            src={club.cover}
            alt={club.name}
            fill
            priority
            sizes="100vw"
            className="object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[oklch(0.08_0_0/0.92)] via-[oklch(0.08_0_0/0.35)] to-transparent"
          />

          <div className="relative z-10 flex min-h-[300px] flex-col justify-end gap-4 p-4 sm:min-h-[260px] sm:flex-row sm:items-end sm:justify-between sm:p-6">
            <div className="flex items-center gap-4">
              <Avatar src={club.logo || club.cover} name={club.name} size="lg" />
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  {club.verification_status === 'verified' ? (
                    <Badge
                      variant="info"
                      className="bg-[oklch(0.10_0_0/0.85)] text-[oklch(0.86_0.12_250)]"
                    >
                      <BadgeCheck aria-hidden="true" className="size-3.5" />
                      Verified Mumbai venue
                    </Badge>
                  ) : null}
                  {club.avg_rating ? (
                    <Badge variant="default" className="num bg-[oklch(0.10_0_0/0.85)]">
                      <Star aria-hidden="true" className="size-3 fill-[var(--warning)] text-[var(--warning)]" />
                      {club.avg_rating.toFixed(1)} ({club.review_count})
                    </Badge>
                  ) : null}
                </div>
                <h1 className="font-display text-3xl font-bold text-[var(--fg)] sm:text-4xl">
                  {club.name}
                </h1>
                <p className="flex items-center gap-1.5 text-sm text-[var(--fg-muted)]">
                  <MapPin aria-hidden="true" className="size-4 text-[var(--accent-glow)]" />
                  <span>{club.address}</span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {instagramHandle ? (
                <a
                  href={`https://instagram.com/${encodeURIComponent(instagramHandle)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-bright)] bg-[oklch(0.10_0_0/0.85)] px-3.5 text-xs font-medium text-[var(--fg)] hover:border-[var(--accent)]"
                >
                  <AtSign aria-hidden="true" className="size-4" />
                  <span>@{instagramHandle}</span>
                </a>
              ) : null}
              {websiteUrl ? (
                <a
                  href={websiteUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-bright)] bg-[oklch(0.10_0_0/0.85)] px-3.5 text-xs font-medium text-[var(--fg)] hover:border-[var(--accent)]"
                >
                  <ExternalLink aria-hidden="true" className="size-4" />
                  <span>Website</span>
                </a>
              ) : null}
              <Button
                variant={following ? 'outline' : 'inverted'}
                loading={followBusy}
                onClick={handleToggleFollow}
              >
                {following ? (
                  <>
                    <UserCheck aria-hidden="true" className="size-4" />
                    <span>Following</span>
                  </>
                ) : (
                  <>
                    <UserPlus aria-hidden="true" className="size-4" />
                    <span>Follow venue</span>
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>

        <div className="grid gap-4 border-t border-[var(--border)] p-6 lg:grid-cols-[1fr_auto] lg:items-center">
          <p className="max-w-3xl text-sm leading-relaxed text-[var(--fg-muted)]">
            {club.description}
          </p>
          <div className="flex items-center gap-6 font-mono text-xs text-[var(--fg-muted)]">
            <div>
              <span className="block text-[var(--fg-subtle)]">Area</span>
              <span className="text-sm font-semibold text-[var(--fg)]">{club.area}</span>
            </div>
            <div>
              <span className="block text-[var(--fg-subtle)]">Upcoming</span>
              <span className="num text-sm font-semibold text-[var(--fg)]">
                {upcomingEvents.length} nights
              </span>
            </div>
            <div>
              <span className="block text-[var(--fg-subtle)]">VIP Tables</span>
              <span className="num text-sm font-semibold text-[var(--fg)]">
                {vipTables.length}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Upcoming Events */}
      <section className="mt-12 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calendar aria-hidden="true" className="size-5 text-[var(--accent-glow)]" />
            <h2 className="font-display text-2xl font-bold text-[var(--fg)]">
              Upcoming nights at {club.name}
            </h2>
          </div>
        </div>

        {upcomingEvents.length > 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {upcomingEvents.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                href={`/events/${event.slug}`}
                isFavorited={favoriteIds.has(event.id)}
                onToggleFavorite={handleToggleFavorite}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--bg-elevated)] p-8 text-center text-sm text-[var(--fg-muted)]">
            No upcoming nights listed yet. Follow {club.name} for next weekend&apos;s lineup.
          </div>
        )}
      </section>

      {/* VIP Tables */}
      {vipTables.length > 0 ? (
        <section className="mt-12 space-y-5">
          <div className="flex items-center gap-2">
            <Armchair aria-hidden="true" className="size-5 text-[var(--accent-glow)]" />
            <h2 className="font-display text-2xl font-bold text-[var(--fg)]">
              VIP tables &amp; bottle service
            </h2>
          </div>

          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {vipTables.map((table) => (
              <div
                key={table.id}
                className="flex flex-col justify-between gap-4 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--bg-elevated)] p-5"
              >
                <div className="space-y-3">
                  {table.image && safeImageUrl(table.image, demoMode) ? (
                    <div className="relative aspect-[16/9] w-full overflow-hidden rounded-[var(--radius-md)] bg-[var(--bg-raised)]">
                      <Image
                        src={table.image}
                        alt={table.name}
                        fill
                        sizes="(max-width: 768px) 100vw, 33vw"
                        className="object-cover"
                      />
                    </div>
                  ) : null}

                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-lg font-semibold text-[var(--fg)]">
                      {table.name}
                    </h3>
                    <Badge variant={table.remaining_slots > 0 ? 'accent' : 'destructive'}>
                      {table.remaining_slots > 0
                        ? `${table.remaining_slots} left`
                        : 'Sold out'}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-[var(--radius-sm)] bg-[var(--bg)] p-3 text-xs">
                    <div>
                      <span className="text-[var(--fg-muted)]">Booking deposit</span>
                      <p className="num font-mono text-sm font-semibold text-[var(--fg)]">
                        {moneyAlways(table.deposit_paise || table.min_spend_paise)}
                      </p>
                    </div>
                    <div>
                      <span className="text-[var(--fg-muted)]">Minimum spend</span>
                      <p className="num font-mono text-sm font-semibold text-[var(--fg)]">
                        {money(table.min_spend_paise)}
                      </p>
                    </div>
                  </div>

                  <p className="num flex items-center gap-1.5 text-xs text-[var(--fg-muted)]">
                    <Users aria-hidden="true" className="size-3.5" />
                    Up to {table.max_guests} guests
                  </p>

                  {table.perks.length > 0 ? (
                    <ul className="space-y-1 text-xs text-[var(--fg-muted)]">
                      {table.perks.map((perk) => (
                        <li key={perk} className="flex items-center gap-1.5">
                          <Check aria-hidden="true" className="size-3.5 text-[var(--success)]" />
                          <span>{perk}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>

                <Button
                  variant="primary"
                  fullWidth
                  disabled={table.remaining_slots <= 0}
                  onClick={() => handleRequestVip(table)}
                >
                  <span>{table.remaining_slots > 0 ? 'Request VIP Table' : 'Booked out'}</span>
                  <ArrowRight aria-hidden="true" className="size-4" />
                </Button>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Past Events & Reviews */}
      <div className="mt-14 grid gap-10 border-t border-[var(--border)] pt-10 lg:grid-cols-2">
        <section className="space-y-4">
          <h2 className="font-display text-xl font-bold text-[var(--fg)]">
            Recent nights ({pastEvents.length})
          </h2>
          {pastEvents.length > 0 ? (
            <div className="divide-y divide-[var(--border)] rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--bg-elevated)]">
              {pastEvents.map((evt) => (
                <Link
                  key={evt.id}
                  href={`/events/${evt.slug}`}
                  className="flex items-center justify-between gap-4 p-4 transition-colors hover:bg-[var(--bg-raised)]"
                >
                  <div className="min-w-0">
                    <p className="truncate font-display text-sm font-semibold text-[var(--fg)]">
                      {evt.title}
                    </p>
                    <p className="num font-mono text-xs text-[var(--fg-muted)]">
                      {formatISTDate(evt.starts_at, { short: true })}
                    </p>
                  </div>
                  <Badge variant="outline">Completed</Badge>
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[var(--fg-muted)]">No past events recorded yet.</p>
          )}
        </section>

        <section className="space-y-4">
          <h2 className="font-display text-xl font-bold text-[var(--fg)]">
            Venue reviews ({reviews.length})
          </h2>
          {reviews.length > 0 ? (
            <div className="grid gap-3">
              {reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Avatar
                        src={rev.reviewer_avatar}
                        name={rev.reviewer_name || 'Guest'}
                        size="sm"
                      />
                      <span className="text-sm font-medium text-[var(--fg)]">
                        {rev.reviewer_name || 'Guest'}
                      </span>
                    </div>
                    <span className="num inline-flex items-center gap-1 font-mono text-xs text-[var(--warning)]">
                      <Star aria-hidden="true" className="size-3.5 fill-[var(--warning)]" />
                      {rev.rating}.0
                    </span>
                  </div>
                  {rev.comment ? (
                    <p className="mt-2 text-sm text-[var(--fg-muted)]">{rev.comment}</p>
                  ) : null}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[var(--fg-muted)]">No reviews yet for this venue.</p>
          )}
        </section>
      </div>

      {/* Direct VIP Reservation Dialog (for tables not tied to a single event) */}
      <Dialog open={Boolean(vipDialogTable)} onOpenChange={(o) => !o && setVipDialogTable(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reserve {vipDialogTable?.name}</DialogTitle>
            <DialogDescription>
              Deposit{' '}
              {vipDialogTable
                ? moneyAlways(vipDialogTable.deposit_paise || vipDialogTable.min_spend_paise)
                : ''}{' '}
              for up to {vipDialogTable?.max_guests} guests at {club.name}.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <Input
              label="Primary guest name"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              required
            />
            <Input
              label="Mobile number"
              value={guestPhone}
              onChange={(e) => setGuestPhone(e.target.value)}
              placeholder="+91 98200 00000"
            />
            <Checkbox
              label="I confirm all guests are 21+ with valid ID"
              checked={ageAccepted}
              onChange={(e) => setAgeAccepted(e.target.checked)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setVipDialogTable(null)}>
              Cancel
            </Button>
            <Button variant="primary" loading={vipBusy} disabled={!demoMode && Boolean(vipDialogTable?.deposit_paise || vipDialogTable?.min_spend_paise)} onClick={handleDirectVipBooking}>
              {demoMode ? 'Reserve & Pay (demo)' : vipDialogTable?.deposit_paise || vipDialogTable?.min_spend_paise ? 'Paid checkout unavailable' : 'Reserve VIP table'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  )
}
