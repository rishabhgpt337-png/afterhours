'use client'

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Armchair,
  ArrowRight,
  BadgeCheck,
  Calendar,
  Check,
  Clock,
  Copy,
  Flag,
  Heart,
  KeyRound,
  Lock,
  MapPin,
  Minus,
  Plus,
  Share2,
  ShieldCheck,
  Star,
  Ticket,
  Unlock,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react'
import {
  EVENT_CATEGORY_LABELS,
  formatISTDate,
  money,
  type EventCardData,
  type EventDetail,
  type Order,
  type Review,
  type UnlockedAddress,
} from '@/lib/types'
import { cn } from '@/lib/utils'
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
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/toast'
import { EventCard } from '@/components/shared/EventCard'

interface EventDetailClientProps {
  event: EventDetail
  unlockedAddress: UnlockedAddress | null
  organizer: {
    id: string
    display_name: string
    avatar: string | null
    bio: string
    instagram: string
    is_verified: boolean
  } | null
  reviews: Review[]
  relatedEvents: EventCardData[]
  initialFavorited: boolean
  initialFollowingHost: boolean
  initialFavoriteIds: string[]
  viewerOrder: Order | null
  canReview: boolean
  isSignedIn: boolean
}

function formatRefundSummary(bps: number, deadlineHours: number): string {
  if (bps <= 0) return 'Non-refundable once confirmed.'
  const pct = Math.round(bps / 100)
  return `${pct}% refund available up to ${deadlineHours}h before doors open.`
}

export function EventDetailClient({
  event,
  unlockedAddress,
  organizer,
  reviews: initialReviews,
  relatedEvents,
  initialFavorited,
  initialFollowingHost,
  initialFavoriteIds,
  viewerOrder,
  canReview,
  isSignedIn,
}: EventDetailClientProps) {
  const router = useRouter()
  const { toast } = useToast()

  const galleryImages = [event.cover, ...event.gallery.filter((g) => g && g !== event.cover)]
  const [activeImage, setActiveImage] = useState(galleryImages[0])

  const defaultTier =
    event.tiers.find((t) => t.remaining > 0) ?? event.tiers[0] ?? null
  const [selectedTierId, setSelectedTierId] = useState<string>(defaultTier?.id || '')
  const selectedTier = event.tiers.find((t) => t.id === selectedTierId) ?? defaultTier

  const [quantity, setQuantity] = useState(1)
  const [inviteCode, setInviteCode] = useState('')
  const [favorited, setFavorited] = useState(initialFavorited)
  const [followingHost, setFollowingHost] = useState(initialFollowingHost)
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(() => new Set(initialFavoriteIds))

  // Report modal state
  const [reportOpen, setReportOpen] = useState(false)
  const [reportReason, setReportReason] = useState('Misleading venue or lineup')
  const [reportDetails, setReportDetails] = useState('')
  const [reportSubmitting, setReportSubmitting] = useState(false)

  // Review state
  const [reviews, setReviews] = useState<Review[]>(initialReviews)
  const [rating, setRating] = useState(5)
  const [reviewComment, setReviewComment] = useState('')
  const [reviewSubmitting, setReviewSubmitting] = useState(false)

  const maxOrderQty = selectedTier
    ? Math.max(1, Math.min(selectedTier.max_per_order, selectedTier.remaining))
    : 1

  function handleTierSelect(tierId: string) {
    setSelectedTierId(tierId)
    const nextTier = event.tiers.find((t) => t.id === tierId)
    if (nextTier) {
      const nextMax = Math.max(1, Math.min(nextTier.max_per_order, nextTier.remaining))
      setQuantity((q) => Math.min(q, nextMax))
    }
  }

  async function handleShare() {
    const url = typeof window !== 'undefined' ? window.location.href : ''
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({
          title: event.title,
          text: `${event.title} · ${formatISTDate(event.starts_at)} in ${event.area}, Mumbai`,
          url,
        })
        return
      }
      await navigator.clipboard.writeText(url)
      toast({ title: 'Event link copied to clipboard', variant: 'success' })
    } catch {
      if (url && typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(url).catch(() => {})
        toast({ title: 'Event link copied', variant: 'success' })
      }
    }
  }

  async function handleToggleFavorite(targetId = event.id, nextVal = !favorited) {
    if (!isSignedIn) {
      router.push(`/auth?next=${encodeURIComponent(`/events/${event.slug}`)}`)
      return
    }
    if (targetId === event.id) setFavorited(nextVal)
    else {
      setFavoriteIds((prev) => {
        const next = new Set(prev)
        if (nextVal) next.add(targetId)
        else next.delete(targetId)
        return next
      })
    }

    try {
      const res = await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'toggle-favorite', eventId: targetId, enabled: nextVal }),
      })
      if (!res.ok) throw new Error('Favorite failed')
      toast({
        title: nextVal ? 'Saved to shortlist' : 'Removed from shortlist',
        variant: 'success',
      })
    } catch {
      if (targetId === event.id) setFavorited(!nextVal)
      toast({ title: 'Could not update saved state', variant: 'destructive' })
    }
  }

  async function handleToggleFollow() {
    if (!isSignedIn) {
      router.push(`/auth?next=${encodeURIComponent(`/events/${event.slug}`)}`)
      return
    }
    const next = !followingHost
    setFollowingHost(next)
    try {
      const payload = event.club_id
        ? { action: 'toggle-follow', clubId: event.club_id, enabled: next }
        : { action: 'toggle-follow', targetProfileId: event.organizer_id, enabled: next }

      const res = await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error('Follow failed')
      toast({
        title: next
          ? `Following ${event.club_name || organizer?.display_name || 'host'}`
          : 'Unfollowed',
        variant: 'success',
      })
    } catch {
      setFollowingHost(!next)
      toast({ title: 'Could not update follow', variant: 'destructive' })
    }
  }

  async function handleCopyAddress(addr: string) {
    try {
      await navigator.clipboard.writeText(addr)
      toast({ title: 'Address copied to clipboard', variant: 'success' })
    } catch {
      toast({ title: 'Unable to copy address', variant: 'warning' })
    }
  }

  async function handleSubmitReport() {
    if (!isSignedIn) {
      router.push(`/auth?next=${encodeURIComponent(`/events/${event.slug}`)}`)
      return
    }
    if (reportDetails.trim().length < 5) {
      toast({
        title: 'Add a short explanation',
        description: 'Please provide at least 5 characters for our Trust & Safety team.',
        variant: 'warning',
      })
      return
    }
    setReportSubmitting(true)
    try {
      const res = await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'submit-report',
          eventId: event.id,
          reason: reportReason,
          details: reportDetails.trim(),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not submit report')
      setReportOpen(false)
      setReportDetails('')
      toast({
        title: 'Report submitted',
        description: 'Afterhours Trust & Safety will review this listing.',
        variant: 'success',
      })
    } catch (error) {
      toast({
        title: 'Report failed',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      })
    } finally {
      setReportSubmitting(false)
    }
  }

  async function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault()
    if (!isSignedIn) return
    setReviewSubmitting(true)
    try {
      const res = await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'submit-review',
          eventId: event.id,
          rating,
          comment: reviewComment.trim(),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Unable to save review')
      if (data.review) {
        setReviews((prev) => [data.review, ...prev.filter((r) => r.id !== data.review.id)])
      } else {
        router.refresh()
      }
      setReviewComment('')
      toast({ title: 'Review published', variant: 'success' })
    } catch (error) {
      toast({
        title: 'Could not submit review',
        description: error instanceof Error ? error.message : 'Try again later.',
        variant: 'destructive',
      })
    } finally {
      setReviewSubmitting(false)
    }
  }

  function handleProceedToCheckout() {
    if (!selectedTier) return
    const qs = new URLSearchParams({
      tier: selectedTier.id,
      qty: String(quantity),
    })
    if (inviteCode.trim()) qs.set('invite', inviteCode.trim().toUpperCase())
    router.push(`/events/${event.slug}/checkout?${qs.toString()}`)
  }

  const isEventPast =
    event.status === 'completed' ||
    new Date(event.ends_at || new Date(new Date(event.starts_at).getTime() + 4 * 3600 * 1000)) <=
      new Date()

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-2 text-xs text-[var(--fg-muted)]">
        <Link href="/events" className="hover:text-[var(--fg)]">
          Mumbai Events
        </Link>
        <span>/</span>
        <Link href={`/events?area=${encodeURIComponent(event.area)}`} className="hover:text-[var(--fg)]">
          {event.area}
        </Link>
        <span>/</span>
        <span className="truncate text-[var(--fg)]">{event.title}</span>
      </nav>

      <div className="grid gap-10 lg:grid-cols-[1fr_400px]">
        {/* Left column: Gallery + Editorial Details + VIP Tables + Reviews */}
        <div className="space-y-10">
          {/* Gallery */}
          <div className="space-y-3">
            <div className="relative aspect-[16/9] w-full overflow-hidden rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--bg-elevated)]">
              <Image
                src={activeImage}
                alt={event.title}
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 65vw"
                className="object-cover"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[oklch(0.08_0_0/0.6)] via-transparent to-transparent"
              />
              <div className="absolute bottom-4 left-4 flex flex-wrap items-center gap-2">
                <Badge variant="accent" className="bg-[oklch(0.10_0_0/0.88)]">
                  {EVENT_CATEGORY_LABELS[event.category]}
                </Badge>
                {event.is_private ? (
                  <Badge
                    variant="outline"
                    className="border-[oklch(1_0_0/0.25)] bg-[oklch(0.10_0_0/0.88)] text-[var(--fg)]"
                  >
                    <Lock aria-hidden="true" className="size-3" />
                    Private invite
                  </Badge>
                ) : null}
                {event.age_restriction > 0 ? (
                  <Badge
                    variant="outline"
                    className="border-[oklch(1_0_0/0.25)] bg-[oklch(0.10_0_0/0.88)] text-[var(--fg)]"
                  >
                    {event.age_restriction}+ Entry
                  </Badge>
                ) : null}
              </div>
            </div>

            {galleryImages.length > 1 ? (
              <div className="flex gap-3 overflow-x-auto pb-1">
                {galleryImages.map((img, idx) => (
                  <button
                    key={`${img}-${idx}`}
                    type="button"
                    onClick={() => setActiveImage(img)}
                    aria-label={`View photo ${idx + 1}`}
                    className={cn(
                      'relative h-20 w-32 shrink-0 overflow-hidden rounded-[var(--radius-md)] border transition-colors',
                      activeImage === img
                        ? 'border-[var(--accent)]'
                        : 'border-[var(--border)] opacity-70 hover:opacity-100'
                    )}
                  >
                    <Image
                      src={img}
                      alt={`${event.title} photo ${idx + 1}`}
                      fill
                      sizes="128px"
                      className="object-cover"
                    />
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {/* Header & Actions */}
          <div className="space-y-5 border-b border-[var(--border)] pb-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-2">
                <p className="num font-mono text-sm font-medium text-[var(--accent-glow)]">
                  {formatISTDate(event.starts_at)}
                  {event.ends_at ? ` – ${formatISTDate(event.ends_at, { timeOnly: true })}` : ''}
                </p>
                <h1 className="font-display text-3xl font-bold leading-tight text-[var(--fg)] sm:text-4xl">
                  {event.title}
                </h1>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleToggleFavorite(event.id, !favorited)}
                  aria-pressed={favorited}
                >
                  <Heart
                    aria-hidden="true"
                    className={cn(
                      'size-4',
                      favorited && 'fill-[var(--accent)] text-[var(--accent)]'
                    )}
                  />
                  <span>{favorited ? 'Saved' : 'Save'}</span>
                </Button>

                <Button variant="outline" size="sm" onClick={handleShare}>
                  <Share2 aria-hidden="true" className="size-4" />
                  <span>Share</span>
                </Button>

                <Dialog open={reportOpen} onOpenChange={setReportOpen}>
                  <DialogTrigger asChild>
                    <Button variant="ghost" size="sm" aria-label="Report event">
                      <Flag aria-hidden="true" className="size-4" />
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Report listing</DialogTitle>
                      <DialogDescription>
                        Flag inaccurate capacity, safety concerns, or unofficial ticket reselling.
                      </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4">
                      <Select
                        label="Reason"
                        value={reportReason}
                        onChange={(e) => setReportReason(e.target.value)}
                        options={[
                          { value: 'Misleading venue or lineup', label: 'Misleading venue or lineup' },
                          { value: 'Safety or capacity concern', label: 'Safety or capacity concern' },
                          { value: 'Unofficial reseller or scam', label: 'Unofficial reseller or scam' },
                          { value: 'Unverified private host', label: 'Unverified private host' },
                        ]}
                      />
                      <Textarea
                        label="Details"
                        placeholder="Describe what looks wrong..."
                        value={reportDetails}
                        onChange={(e) => setReportDetails(e.target.value)}
                      />
                    </div>
                    <DialogFooter>
                      <Button variant="outline" onClick={() => setReportOpen(false)}>
                        Cancel
                      </Button>
                      <Button
                        variant="destructive"
                        loading={reportSubmitting}
                        onClick={handleSubmitReport}
                      >
                        Submit report
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>
            </div>

            {/* Music genres & tags */}
            <div className="flex flex-wrap gap-2">
              {event.music_genres.map((genre) => (
                <Link key={genre} href={`/events?genre=${encodeURIComponent(genre)}`}>
                  <Badge variant="default" className="hover:border-[var(--accent)]">
                    {genre}
                  </Badge>
                </Link>
              ))}
              {event.tags.map((tag) => (
                <Badge key={tag} variant="outline">
                  {tag}
                </Badge>
              ))}
            </div>

            {/* Key info strip */}
            <div className="grid gap-4 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--bg-elevated)] p-5 sm:grid-cols-2">
              <div className="flex items-start gap-3">
                <Calendar aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-[var(--accent-glow)]" />
                <div>
                  <p className="text-xs font-medium text-[var(--fg-muted)]">Date &amp; time (IST)</p>
                  <p className="num mt-0.5 text-sm font-medium text-[var(--fg)]">
                    {formatISTDate(event.starts_at)}
                  </p>
                  {event.ends_at ? (
                    <p className="num text-xs text-[var(--fg-muted)]">
                      Ends {formatISTDate(event.ends_at)}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="flex items-start gap-3">
                {event.is_private && !unlockedAddress ? (
                  <Lock aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-[var(--warning)]" />
                ) : (
                  <MapPin aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-[var(--accent-glow)]" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-[var(--fg-muted)]">Venue &amp; location</p>
                  <p className="mt-0.5 text-sm font-medium text-[var(--fg)]">
                    {event.is_private && !unlockedAddress
                      ? `${event.area}, ${event.city}`
                      : `${event.venue_name} · ${event.area}`}
                  </p>

                  {event.is_private ? (
                    unlockedAddress ? (
                      <div className="mt-2 space-y-1.5 rounded-[var(--radius-sm)] border border-[color-mix(in_oklch,var(--success)_40%,transparent)] bg-[color-mix(in_oklch,var(--success)_10%,transparent)] p-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-[oklch(0.84_0.16_145)]">
                            <Unlock aria-hidden="true" className="size-3.5" />
                            Exact address unlocked
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyAddress(unlockedAddress.venue_address)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--fg)] hover:underline"
                          >
                            <Copy aria-hidden="true" className="size-3" />
                            Copy
                          </button>
                        </div>
                        <p className="text-xs text-[var(--fg)]">{unlockedAddress.venue_address}</p>
                      </div>
                    ) : (
                      <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-[var(--warning)]">
                        Exact address unlocked after host approval &amp; payment
                      </p>
                    )
                  ) : event.venue_address ? (
                    <p className="mt-0.5 text-xs text-[var(--fg-muted)]">{event.venue_address}</p>
                  ) : null}
                </div>
              </div>
            </div>
          </div>

          {/* About + Rules + Refund Policy */}
          <section className="space-y-6">
            <div className="space-y-3">
              <h2 className="font-display text-xl font-bold text-[var(--fg)]">About the night</h2>
              <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--fg-muted)] sm:text-base">
                {event.description}
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--bg-elevated)] p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--fg)]">
                  <ShieldCheck aria-hidden="true" className="size-4 text-[var(--accent-glow)]" />
                  <span>Door &amp; age policy</span>
                </div>
                <ul className="mt-2.5 space-y-1.5 text-xs text-[var(--fg-muted)]">
                  <li>
                    Minimum age:{' '}
                    <span className="text-[var(--fg)]">
                      {event.age_restriction > 0 ? `${event.age_restriction}+ valid government ID required` : 'All ages'}
                    </span>
                  </li>
                  <li>
                    Entry format:{' '}
                    <span className="text-[var(--fg)]">
                      {event.approval_required ? 'Host guestlist approval + QR pass' : 'Instant signed QR pass'}
                    </span>
                  </li>
                  <li>Smart nightlife attire recommended at the door.</li>
                </ul>
              </div>

              <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--bg-elevated)] p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--fg)]">
                  <Clock aria-hidden="true" className="size-4 text-[var(--accent-glow)]" />
                  <span>Refund policy</span>
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-[var(--fg-muted)]">
                  {formatRefundSummary(event.refund_policy_bps, event.refund_deadline_hours)}
                </p>
                <p className="mt-1.5 text-xs text-[var(--fg-subtle)]">
                  Checked-in passes cannot be refunded. Full refund is issued automatically if the
                  event is cancelled.
                </p>
              </div>
            </div>
          </section>

          {/* Host / Club Card */}
          <section className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3.5">
                <Avatar
                  src={organizer?.avatar || event.organizer_avatar}
                  name={event.club_name || organizer?.display_name || event.organizer_name}
                  size="lg"
                />
                <div>
                  <p className="text-xs text-[var(--fg-muted)]">
                    {event.club_id ? 'Hosted at verified venue' : 'Hosted by'}
                  </p>
                  <div className="flex items-center gap-1.5">
                    {event.club_slug ? (
                      <Link
                        href={`/clubs/${event.club_slug}`}
                        className="font-display text-lg font-semibold text-[var(--fg)] hover:text-[var(--accent-glow)]"
                      >
                        {event.club_name}
                      </Link>
                    ) : (
                      <span className="font-display text-lg font-semibold text-[var(--fg)]">
                        {organizer?.display_name || event.organizer_name}
                      </span>
                    )}
                    {event.organizer_verified ? (
                      <BadgeCheck aria-label="Verified" className="size-4 text-[var(--info)]" />
                    ) : null}
                  </div>
                  {event.organizer_rating ? (
                    <p className="num mt-0.5 inline-flex items-center gap-1 text-xs text-[var(--fg-muted)]">
                      <Star aria-hidden="true" className="size-3.5 fill-[var(--warning)] text-[var(--warning)]" />
                      <span>{event.organizer_rating.toFixed(1)} organizer rating</span>
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {event.club_slug ? (
                  <Link
                    href={`/clubs/${event.club_slug}`}
                    className="inline-flex min-h-[44px] items-center rounded-[var(--radius-sm)] border border-[var(--border-bright)] px-4 text-xs font-medium text-[var(--fg)] hover:bg-[var(--bg-raised)]"
                  >
                    View club
                  </Link>
                ) : null}
                <Button
                  size="sm"
                  variant={followingHost ? 'outline' : 'inverted'}
                  onClick={handleToggleFollow}
                >
                  {followingHost ? (
                    <>
                      <UserCheck aria-hidden="true" className="size-3.5" />
                      <span>Following</span>
                    </>
                  ) : (
                    <>
                      <UserPlus aria-hidden="true" className="size-3.5" />
                      <span>Follow</span>
                    </>
                  )}
                </Button>
              </div>
            </div>
            {organizer?.bio ? (
              <p className="mt-3 border-t border-[var(--border)] pt-3 text-xs leading-relaxed text-[var(--fg-muted)]">
                {organizer.bio}
              </p>
            ) : null}
          </section>

          {/* VIP Tables Section */}
          {event.vip_tables.length > 0 ? (
            <section className="space-y-4">
              <div className="flex items-center gap-2">
                <Armchair aria-hidden="true" className="size-5 text-[var(--accent-glow)]" />
                <h2 className="font-display text-xl font-bold text-[var(--fg)]">
                  VIP tables &amp; bottle service
                </h2>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {event.vip_tables.map((table) => (
                  <div
                    key={table.id}
                    className="flex flex-col justify-between gap-4 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--bg-elevated)] p-5"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display text-lg font-semibold text-[var(--fg)]">
                          {table.name}
                        </h3>
                        <Badge variant={table.remaining_slots > 0 ? 'accent' : 'destructive'}>
                          {table.remaining_slots > 0
                            ? `${table.remaining_slots} left`
                            : 'Booked out'}
                        </Badge>
                      </div>

                      <div className="grid grid-cols-2 gap-2 rounded-[var(--radius-sm)] bg-[var(--bg)] p-3 text-xs">
                        <div>
                          <span className="text-[var(--fg-muted)]">Deposit now</span>
                          <p className="num font-mono text-sm font-semibold text-[var(--fg)]">
                            {money(table.deposit_paise || table.min_spend_paise)}
                          </p>
                        </div>
                        <div>
                          <span className="text-[var(--fg-muted)]">Min spend</span>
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
                        <ul className="space-y-1 pt-1 text-xs text-[var(--fg-muted)]">
                          {table.perks.map((perk) => (
                            <li key={perk} className="flex items-center gap-1.5">
                              <Check aria-hidden="true" className="size-3.5 text-[var(--success)]" />
                              <span>{perk}</span>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>

                    <Link
                      href={`/events/${event.slug}/checkout?vipTable=${encodeURIComponent(table.id)}`}
                      aria-disabled={table.remaining_slots <= 0 || isEventPast}
                      className={cn(
                        'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-sm)] px-4 text-sm font-medium transition-colors',
                        table.remaining_slots <= 0 || isEventPast
                          ? 'pointer-events-none border border-[var(--border)] bg-[var(--bg-raised)] text-[var(--fg-subtle)]'
                          : 'bg-[var(--fg)] text-[var(--bg)] hover:bg-[oklch(0.90_0_0)]'
                      )}
                    >
                      <span>{table.remaining_slots > 0 ? 'Reserve VIP table' : 'Sold out'}</span>
                      <ArrowRight aria-hidden="true" className="size-4" />
                    </Link>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {/* Reviews Section */}
          <section className="space-y-5 border-t border-[var(--border)] pt-8">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-[var(--fg)]">
                Guest reviews ({reviews.length})
              </h2>
            </div>

            {canReview ? (
              <form
                onSubmit={handleSubmitReview}
                className="space-y-3 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--bg-elevated)] p-5"
              >
                <p className="text-sm font-semibold text-[var(--fg)]">
                  Leave a verified attendee review
                </p>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      aria-label={`Rate ${star} out of 5`}
                      className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)]"
                    >
                      <Star
                        aria-hidden="true"
                        className={cn(
                          'size-4',
                          star <= rating
                            ? 'fill-[var(--warning)] text-[var(--warning)]'
                            : 'text-[var(--fg-subtle)]'
                        )}
                      />
                    </button>
                  ))}
                </div>
                <Textarea
                  label="Your experience"
                  placeholder="How was the sound, crowd, and door check-in?"
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  required
                />
                <Button type="submit" variant="primary" loading={reviewSubmitting}>
                  Post review
                </Button>
              </form>
            ) : null}

            {reviews.length > 0 ? (
              <div className="grid gap-3">
                {reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)] p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <Avatar
                          src={rev.reviewer_avatar}
                          name={rev.reviewer_name || 'Guest'}
                          size="sm"
                        />
                        <span className="text-sm font-medium text-[var(--fg)]">
                          {rev.reviewer_name || 'Verified Attendee'}
                        </span>
                      </div>
                      <span className="num inline-flex items-center gap-1 font-mono text-xs text-[var(--warning)]">
                        <Star aria-hidden="true" className="size-3.5 fill-[var(--warning)]" />
                        {rev.rating}.0
                      </span>
                    </div>
                    {rev.comment ? (
                      <p className="mt-2.5 text-sm text-[var(--fg-muted)]">{rev.comment}</p>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[var(--fg-muted)]">
                Reviews unlock for checked-in attendees once the event is underway.
              </p>
            )}
          </section>
        </div>

        {/* Right column: Sticky Ticket Selector */}
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="space-y-5 rounded-[var(--radius-xl)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] p-6">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-4">
              <div>
                <h2 className="font-display text-xl font-bold text-[var(--fg)]">Select passes</h2>
                <p className="num font-mono text-xs text-[var(--fg-muted)]">
                  {event.remaining_spots} total spots open
                </p>
              </div>
              <Ticket aria-hidden="true" className="size-5 text-[var(--accent-glow)]" />
            </div>

            {/* Existing approval/booking banner */}
            {viewerOrder ? (
              <div className="rounded-[var(--radius-md)] border border-[var(--border-bright)] bg-[var(--bg)] p-3.5 text-xs">
                {viewerOrder.status === 'confirmed' ? (
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[oklch(0.84_0.16_145)]">
                      You have confirmed passes
                    </span>
                    <Link
                      href="/account/tickets"
                      className="font-medium text-[var(--accent-glow)] hover:underline"
                    >
                      Open QR ticket
                    </Link>
                  </div>
                ) : viewerOrder.status === 'approved' ? (
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[oklch(0.84_0.16_145)]">
                      Guestlist approved!
                    </span>
                    <Link
                      href={`/events/${event.slug}/checkout?orderId=${encodeURIComponent(viewerOrder.id)}`}
                      className="font-medium text-[var(--accent-glow)] hover:underline"
                    >
                      Complete payment
                    </Link>
                  </div>
                ) : viewerOrder.status === 'requested' ? (
                  <p className="text-[var(--warning)]">
                    Your guestlist request is awaiting host approval.
                  </p>
                ) : null}
              </div>
            ) : null}

            {/* Tier list */}
            <div className="space-y-2.5">
              {event.tiers.map((tier) => {
                const selected = selectedTier?.id === tier.id
                const soldOut = tier.remaining <= 0
                return (
                  <button
                    key={tier.id}
                    type="button"
                    disabled={soldOut}
                    onClick={() => handleTierSelect(tier.id)}
                    className={cn(
                      'w-full rounded-[var(--radius-md)] border p-4 text-left transition-colors disabled:opacity-45',
                      selected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-bright)]'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-display text-sm font-semibold text-[var(--fg)]">
                          {tier.name}
                        </span>
                        {tier.is_vip ? <Badge variant="accent">VIP</Badge> : null}
                      </div>
                      <span className="num font-mono text-sm font-semibold text-[var(--fg)]">
                        {money(tier.price_paise)}
                      </span>
                    </div>

                    {tier.perks.length > 0 ? (
                      <p className="mt-1.5 text-xs text-[var(--fg-muted)]">
                        {tier.perks.join(' · ')}
                      </p>
                    ) : null}

                    <p className="num mt-2 font-mono text-[11px] text-[var(--fg-muted)]">
                      {soldOut ? 'Sold out' : `${tier.remaining} remaining · Max ${tier.max_per_order}/order`}
                    </p>
                  </button>
                )
              })}
            </div>

            {/* Quantity Stepper */}
            {selectedTier && selectedTier.remaining > 0 && !isEventPast ? (
              <div className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-4 py-2.5">
                <span className="text-sm font-medium text-[var(--fg)]">Quantity</span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    disabled={quantity <= 1}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="inline-flex size-9 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-bright)] text-[var(--fg)] disabled:opacity-40"
                  >
                    <Minus aria-hidden="true" className="size-4" />
                  </button>
                  <span className="num w-6 text-center font-mono text-sm font-semibold text-[var(--fg)]">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    disabled={quantity >= maxOrderQty}
                    onClick={() => setQuantity((q) => Math.min(maxOrderQty, q + 1))}
                    className="inline-flex size-9 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-bright)] text-[var(--fg)] disabled:opacity-40"
                  >
                    <Plus aria-hidden="true" className="size-4" />
                  </button>
                </div>
              </div>
            ) : null}

            {/* Private invite code field */}
            {event.is_private && !isEventPast ? (
              <Input
                label="Private invite code (optional if requesting)"
                placeholder="e.g. PALI2026"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                leadingIcon={<KeyRound className="size-4" />}
              />
            ) : null}

            {/* Price subtotal + CTA */}
            {selectedTier ? (
              <div className="space-y-3 border-t border-[var(--border)] pt-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-[var(--fg-muted)]">Pass subtotal</span>
                  <span className="num font-mono text-base font-bold text-[var(--fg)]">
                    {money(selectedTier.price_paise * quantity)}
                  </span>
                </div>

                <Button
                  variant="primary"
                  size="lg"
                  fullWidth
                  disabled={isEventPast || selectedTier.remaining <= 0}
                  onClick={handleProceedToCheckout}
                >
                  <span>
                    {isEventPast
                      ? 'Event ended'
                      : selectedTier.remaining <= 0
                        ? 'Sold out'
                        : event.approval_required && viewerOrder?.status !== 'approved'
                          ? 'Request approval & continue'
                          : selectedTier.price_paise === 0
                            ? 'Confirm free RSVP'
                            : 'Continue to checkout'}
                  </span>
                  {!isEventPast && selectedTier.remaining > 0 ? (
                    <ArrowRight aria-hidden="true" className="size-4" />
                  ) : null}
                </Button>
              </div>
            ) : null}
          </div>
        </aside>
      </div>

      {/* Related Mumbai events */}
      {relatedEvents.length > 0 ? (
        <section className="mt-16 border-t border-[var(--border)] pt-12">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold text-[var(--fg)]">
              More nights in Mumbai
            </h2>
            <Link
              href={`/events?area=${encodeURIComponent(event.area)}`}
              className="text-sm font-medium text-[var(--accent-glow)] hover:underline"
            >
              More in {event.area}
            </Link>
          </div>
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {relatedEvents.map((rel) => (
              <EventCard
                key={rel.id}
                event={rel}
                href={`/events/${rel.slug}`}
                isFavorited={favoriteIds.has(rel.id)}
                onToggleFavorite={(id, next) => handleToggleFavorite(id, next)}
              />
            ))}
          </div>
        </section>
      ) : null}
    </main>
  )
}
