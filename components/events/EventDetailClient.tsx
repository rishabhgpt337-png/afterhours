'use client'

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { normalizeSource } from '@/lib/checkout-source'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  Armchair,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Calendar,
  Check,
  ChevronDown,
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
import { triggerHaptic } from '@/lib/haptics'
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/toast'
import { EventCard } from '@/components/shared/EventCard'
import { getPhotoFallback, StickerBadge } from '@/components/shared/FlyerPrimitives'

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

function isOptimizableSrc(src: string): boolean {
  if (src.startsWith('/')) return true
  try {
    return new URL(src).hostname === 'images.unsplash.com'
  } catch {
    return false
  }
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
  const source = normalizeSource(useSearchParams().get('source'))
  const attribution = source === 'unknown' ? '' : '&source=' + source
  const { toast } = useToast()

  const fallbackImg = getPhotoFallback(event.id || event.title)
  const galleryImages = [event.cover || fallbackImg, ...event.gallery.filter((g) => g && g !== event.cover)]
  const [activeImage, setActiveImage] = useState(galleryImages[0])
  const [imgError, setImgError] = useState(false)

  const defaultTier = event.tiers.find((t) => t.remaining > 0) ?? event.tiers[0] ?? null
  const [selectedTierId, setSelectedTierId] = useState<string>(defaultTier?.id || '')
  const selectedTier = event.tiers.find((t) => t.id === selectedTierId) ?? defaultTier

  const [quantity, setQuantity] = useState(1)
  const [inviteCode, setInviteCode] = useState('')
  const [tierSheetOpen, setTierSheetOpen] = useState(false)
  const [favorited, setFavorited] = useState(initialFavorited)
  const [followingHost, setFollowingHost] = useState(initialFollowingHost)
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(() => new Set(initialFavoriteIds))

  // Accordions for rules / age / refund
  const [openAccordion, setOpenAccordion] = useState<'rules' | 'refund' | null>('rules')

  // Report modal (auto-bottom sheet on mobile via DialogContent)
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
    triggerHaptic('tap')
    setSelectedTierId(tierId)
    const nextTier = event.tiers.find((t) => t.id === tierId)
    if (nextTier) {
      const nextMax = Math.max(1, Math.min(nextTier.max_per_order, nextTier.remaining))
      setQuantity((q) => Math.min(q, nextMax))
    }
  }

  async function handleShare() {
    triggerHaptic('tap')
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
      toast({ title: 'Flyer link copied', variant: 'success' })
    } catch {
      if (url && typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(url).catch(() => {})
        toast({ title: 'Flyer link copied', variant: 'success' })
      }
    }
  }

  async function handleToggleFavorite(targetId = event.id, nextVal = !favorited) {
    triggerHaptic('tap')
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
    triggerHaptic('tap')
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
    triggerHaptic('tap')
    try {
      await navigator.clipboard.writeText(addr)
      toast({ title: 'Address copied', variant: 'success' })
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
        description: 'Enter at least 5 characters for Trust & Safety.',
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
      toast({ title: 'Report submitted', variant: 'success' })
    } catch (error) {
      toast({
        title: 'Report failed',
        description: error instanceof Error ? error.message : 'Try again.',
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
    triggerHaptic('tap')
    setTierSheetOpen(false)
    const qs = new URLSearchParams({
      tier: selectedTier.id,
      qty: String(quantity),
    })
    if (inviteCode.trim()) qs.set('invite', inviteCode.trim().toUpperCase())
    if (source !== 'unknown') qs.set('source', source)
    router.push(`/events/${event.slug}/checkout?${qs.toString()}`)
  }

  const isEventPast =
    event.status === 'completed' ||
    new Date(event.ends_at || new Date(new Date(event.starts_at).getTime() + 4 * 3600 * 1000)) <=
      new Date()

  const heroSrc = imgError ? fallbackImg : activeImage
  const subtotalPaise = selectedTier ? selectedTier.price_paise * quantity : 0
  const stickyPriceLabel = selectedTier
    ? subtotalPaise === 0
      ? 'FREE'
      : money(subtotalPaise)
    : 'TBA'

  const ctaActionLabel = isEventPast
    ? 'Ended'
    : !selectedTier || selectedTier.remaining <= 0
      ? 'Sold Out'
      : event.approval_required && viewerOrder?.status !== 'approved'
        ? 'Request'
        : 'Book'

  return (
    <main className="mx-auto max-w-7xl pb-24 sm:px-6 sm:py-6 lg:px-8 lg:pb-12">
      {/* Desktop Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className="mb-4 hidden items-center gap-2 font-mono text-xs text-[var(--fg-muted)] sm:flex"
      >
        <Link href="/events" className="hover:text-[var(--fg)]">
          Discover
        </Link>
        <span>/</span>
        <Link href={`/events?area=${encodeURIComponent(event.area)}`} className="hover:text-[var(--fg)]">
          {event.area}
        </Link>
        <span>/</span>
        <span className="truncate text-[var(--fg)]">{event.title}</span>
      </nav>

      <div className="grid gap-8 lg:grid-cols-[1fr_400px]">
        {/* Left column: Full-bleed Cover + Details */}
        <div className="space-y-6">
          {/* Full-bleed Cover with floating top-right Share & Save */}
          <div className="space-y-3">
            <div className="relative aspect-[4/3] w-full overflow-hidden border-b-2 border-[var(--ink)] bg-[var(--ink)] sm:aspect-[16/9] sm:rounded-[var(--radius-card)] sm:border-2 sm:shadow-[var(--shadow-flyer)]">
              <Image
                src={heroSrc}
                alt={event.title}
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 65vw"
                unoptimized={!isOptimizableSrc(heroSrc)}
                onError={() => setImgError(true)}
                className="object-cover"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0A0A0B] via-transparent to-black/45"
              />

              {/* Top-left back link (mobile) */}
              <Link
                href="/events"
                aria-label="Back to flyers"
                className="absolute top-3 left-3 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border-2 border-[var(--ink)] bg-[var(--paper)]/95 text-[var(--ink)] shadow-[3px_3px_0_#000] sm:hidden"
              >
                <ArrowLeft aria-hidden="true" className="size-5" />
              </Link>

              {/* Top-right floating Share + Save */}
              <div className="absolute top-3 right-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleShare}
                  aria-label="Share flyer"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border-2 border-[var(--ink)] bg-[var(--paper)]/95 text-[var(--ink)] shadow-[3px_3px_0_#000] transition-transform active:translate-y-[1px]"
                >
                  <Share2 aria-hidden="true" className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleFavorite(event.id, !favorited)}
                  aria-label={favorited ? 'Remove from saved' : 'Save flyer'}
                  aria-pressed={favorited}
                  className={cn(
                    'inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border-2 border-[var(--ink)] shadow-[3px_3px_0_#000] transition-colors',
                    favorited
                      ? 'bg-[var(--pink)] text-white'
                      : 'bg-[var(--paper)]/95 text-[var(--ink)]'
                  )}
                >
                  <Heart aria-hidden="true" className={cn('size-4', favorited && 'fill-current')} />
                </button>
              </div>

              {/* Bottom sticker tags */}
              <div className="absolute bottom-3 left-3 flex flex-wrap items-center gap-1.5">
                <StickerBadge tone="acid" tilt="0deg">
                  {EVENT_CATEGORY_LABELS[event.category]}
                </StickerBadge>
                {event.is_private ? (
                  <StickerBadge tone="orange" tilt="0deg">
                    <Lock aria-hidden="true" className="size-3" />
                    Private Area Only
                  </StickerBadge>
                ) : null}
                {event.age_restriction > 0 ? (
                  <StickerBadge tone="paper" tilt="0deg">
                    {event.age_restriction}+ ID
                  </StickerBadge>
                ) : null}
              </div>
            </div>

            {galleryImages.length > 1 ? (
              <div className="flex gap-2.5 overflow-x-auto px-4 pb-1 sm:px-0">
                {galleryImages.map((img, idx) => (
                  <button
                    key={`${img}-${idx}`}
                    type="button"
                    onClick={() => {
                      setImgError(false)
                      setActiveImage(img)
                    }}
                    aria-label={`View photo ${idx + 1}`}
                    className={cn(
                      'relative h-16 w-24 shrink-0 overflow-hidden rounded-[4px] border-2 transition-opacity',
                      activeImage === img
                        ? 'border-[var(--orange)] opacity-100'
                        : 'border-[var(--border-bright)] opacity-65 hover:opacity-100'
                    )}
                  >
                    <Image
                      src={img}
                      alt={`${event.title} photo ${idx + 1}`}
                      fill
                      sizes="96px"
                      unoptimized={!isOptimizableSrc(img)}
                      className="object-cover"
                    />
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="space-y-6 px-4 sm:px-0">
            {/* Poster Title + Live Spots */}
            <div className="space-y-3 border-b border-[var(--line)] pb-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="num text-sm font-bold tracking-wider text-[var(--orange)] uppercase">
                  {formatISTDate(event.starts_at)}
                  {event.ends_at ? ` – ${formatISTDate(event.ends_at, { timeOnly: true })}` : ''}
                </p>
                <span className="num inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--acid)]/60 bg-[var(--acid)]/12 px-2.5 py-0.5 text-xs font-bold text-[var(--acid)]">
                  <Users aria-hidden="true" className="size-3.5" />
                  {event.remaining_spots} SPOTS LEFT
                </span>
              </div>

              <h1
                style={{ fontSize: 'clamp(2.2rem, 8.5vw, 3.6rem)' }}
                className="font-poster text-[var(--fg)]"
              >
                {event.title}
              </h1>

              {/* Genre tags */}
              <div className="flex flex-wrap gap-2 pt-1">
                {event.music_genres.map((genre) => (
                  <Link key={genre} href={`/events?genre=${encodeURIComponent(genre)}`}>
                    <Badge variant="default" className="hover:border-[var(--acid)]">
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
            </div>

            {/* Key info flyer card: Date + Venue / Private Area Lock */}
            <div className="flyer-card grid gap-4 p-4 sm:grid-cols-2">
              <div className="flex items-start gap-3">
                <Calendar aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-[var(--orange)]" />
                <div>
                  <p className="font-mono text-[11px] font-bold text-[var(--ink)]/65 uppercase">
                    Doors &amp; Set Time (IST)
                  </p>
                  <p className="num mt-0.5 text-sm font-bold text-[var(--ink)]">
                    {formatISTDate(event.starts_at)}
                  </p>
                  {event.ends_at ? (
                    <p className="num text-xs font-medium text-[var(--ink)]/70">
                      Ends {formatISTDate(event.ends_at)}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="flex items-start gap-3 border-t border-dashed border-[var(--paper-line)] pt-3 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-4">
                {event.is_private && !unlockedAddress ? (
                  <Lock aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-[var(--orange)]" />
                ) : (
                  <MapPin aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-[var(--orange)]" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-[11px] font-bold text-[var(--ink)]/65 uppercase">
                    Location
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-[var(--ink)]">
                    {event.is_private && !unlockedAddress
                      ? `${event.area}, ${event.city}`
                      : `${event.venue_name} · ${event.area}`}
                  </p>

                  {event.is_private ? (
                    unlockedAddress ? (
                      <div className="mt-2 space-y-1 rounded-[4px] border-2 border-[var(--ink)] bg-[var(--acid)] p-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[var(--ink)] uppercase">
                            <Unlock aria-hidden="true" className="size-3.5" />
                            Address Unlocked
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyAddress(unlockedAddress.venue_address)}
                            className="inline-flex min-h-[32px] items-center gap-1 font-mono text-xs font-bold text-[var(--ink)] underline"
                          >
                            <Copy aria-hidden="true" className="size-3" />
                            Copy
                          </button>
                        </div>
                        <p className="text-xs font-semibold text-[var(--ink)]">
                          {unlockedAddress.venue_address}
                        </p>
                      </div>
                    ) : (
                      <p className="mt-1 text-xs font-semibold text-[var(--ink)]/75">
                        Area only — exact street pin unlocks after host approval &amp; confirmation.
                      </p>
                    )
                  ) : event.venue_address ? (
                    <p className="mt-0.5 text-xs font-medium text-[var(--ink)]/75">
                      {event.venue_address}
                    </p>
                  ) : null}
                </div>
              </div>
            </div>

            {/* Mobile Quick Tier Preview Button (opens Tier Bottom Sheet) */}
            <div className="lg:hidden">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap')
                  setTierSheetOpen(true)
                }}
                className="flex min-h-[60px] w-full items-center justify-between gap-3 rounded-[var(--radius-card)] border-2 border-[var(--border-bright)] bg-[var(--bg-elevated)] px-4 py-3 text-left transition-colors hover:border-[var(--orange)]"
              >
                <div className="min-w-0">
                  <p className="font-mono text-[11px] font-bold text-[var(--acid)] uppercase">
                    Selected Pass ({quantity}×)
                  </p>
                  <p className="truncate font-bold text-[var(--fg)]">
                    {selectedTier ? selectedTier.name : 'Choose a pass tier'}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="num text-base font-bold text-[var(--fg)]">
                    {stickyPriceLabel}
                  </span>
                  <span className="rounded-[4px] border border-[var(--border-bright)] bg-[var(--bg)] px-2.5 py-1 font-mono text-xs font-bold text-[var(--orange)] uppercase">
                    Change
                  </span>
                </div>
              </button>
            </div>

            {/* About */}
            <section className="space-y-2.5">
              <h2 className="font-poster text-2xl text-[var(--fg)]">THE LINEUP &amp; VIBE</h2>
              <p className="whitespace-pre-line text-base leading-relaxed text-[var(--fg-muted)]">
                {event.description}
              </p>
            </section>

            {/* Accordions: Rules / Age & Refund Policy */}
            <section className="divide-y divide-[var(--line)] overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg-elevated)]">
              <div>
                <button
                  type="button"
                  aria-expanded={openAccordion === 'rules'}
                  onClick={() =>
                    setOpenAccordion((prev) => (prev === 'rules' ? null : 'rules'))
                  }
                  className="flex min-h-[54px] w-full items-center justify-between gap-3 px-4 text-left font-semibold text-[var(--fg)]"
                >
                  <span className="flex items-center gap-2.5">
                    <ShieldCheck aria-hidden="true" className="size-4 text-[var(--orange)]" />
                    <span>Door Rules &amp; Age Gate</span>
                  </span>
                  <ChevronDown
                    aria-hidden="true"
                    className={cn(
                      'size-4 text-[var(--fg-muted)] transition-transform duration-150',
                      openAccordion === 'rules' && 'rotate-180'
                    )}
                  />
                </button>
                {openAccordion === 'rules' ? (
                  <div className="space-y-1.5 border-t border-[var(--line)] px-4 py-3.5 text-sm text-[var(--fg-muted)]">
                    <p>
                      Age:{' '}
                      <strong className="text-[var(--fg)]">
                        {event.age_restriction > 0
                          ? `${event.age_restriction}+ valid govt ID mandatory`
                          : 'All ages welcome'}
                      </strong>
                    </p>
                    <p>
                      Entry:{' '}
                      <strong className="text-[var(--fg)]">
                        {event.approval_required
                          ? 'Host guestlist approval + signed QR pass'
                          : 'Instant signed QR pass'}
                      </strong>
                    </p>
                    <p>Smart nightlife dress code; venue reserves right of admission.</p>
                  </div>
                ) : null}
              </div>

              <div>
                <button
                  type="button"
                  aria-expanded={openAccordion === 'refund'}
                  onClick={() =>
                    setOpenAccordion((prev) => (prev === 'refund' ? null : 'refund'))
                  }
                  className="flex min-h-[54px] w-full items-center justify-between gap-3 px-4 text-left font-semibold text-[var(--fg)]"
                >
                  <span className="flex items-center gap-2.5">
                    <Clock aria-hidden="true" className="size-4 text-[var(--acid)]" />
                    <span>Refund &amp; Cancellation Policy</span>
                  </span>
                  <ChevronDown
                    aria-hidden="true"
                    className={cn(
                      'size-4 text-[var(--fg-muted)] transition-transform duration-150',
                      openAccordion === 'refund' && 'rotate-180'
                    )}
                  />
                </button>
                {openAccordion === 'refund' ? (
                  <div className="space-y-1.5 border-t border-[var(--line)] px-4 py-3.5 text-sm text-[var(--fg-muted)]">
                    <p className="font-semibold text-[var(--fg)]">
                      {formatRefundSummary(event.refund_policy_bps, event.refund_deadline_hours)}
                    </p>
                    <p>
                      Checked-in passes cannot be refunded. Full automatic refund if cancelled by the
                      organizer.
                    </p>
                  </div>
                ) : null}
              </div>
            </section>

            {/* Host / Club Card */}
            <section className="rounded-[var(--radius-card)] border-2 border-[var(--border-bright)] bg-[var(--bg-elevated)] p-4 shadow-[4px_4px_0_#000]">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <Avatar
                    src={organizer?.avatar || event.organizer_avatar}
                    name={event.club_name || organizer?.display_name || event.organizer_name}
                    size="lg"
                  />
                  <div>
                    <p className="font-mono text-[11px] text-[var(--fg-muted)] uppercase">
                      {event.club_id ? 'Verified Venue' : 'Curated Host'}
                    </p>
                    <div className="flex items-center gap-1.5">
                      {event.club_slug ? (
                        <Link
                          href={`/clubs/${event.club_slug}`}
                          className="font-poster text-xl text-[var(--fg)] hover:text-[var(--orange)]"
                        >
                          {event.club_name}
                        </Link>
                      ) : (
                        <span className="font-poster text-xl text-[var(--fg)]">
                          {organizer?.display_name || event.organizer_name}
                        </span>
                      )}
                      {event.organizer_verified ? (
                        <BadgeCheck aria-label="Verified" className="size-4 text-[var(--acid)]" />
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {event.club_slug ? (
                    <Link
                      href={`/clubs/${event.club_slug}`}
                      className="inline-flex min-h-[44px] items-center rounded-[var(--radius-card)] border border-[var(--border-bright)] px-3.5 text-xs font-bold text-[var(--fg)] uppercase hover:border-[var(--orange)]"
                    >
                      View Club
                    </Link>
                  ) : null}
                  <Button
                    size="sm"
                    variant={followingHost ? 'outline' : 'inverted'}
                    onClick={handleToggleFollow}
                  >
                    {followingHost ? (
                      <>
                        <UserCheck aria-hidden="true" className="size-4" />
                        <span>Following</span>
                      </>
                    ) : (
                      <>
                        <UserPlus aria-hidden="true" className="size-4" />
                        <span>Follow</span>
                      </>
                    )}
                  </Button>
                </div>
              </div>
              {organizer?.bio ? (
                <p className="mt-3 border-t border-[var(--line)] pt-3 text-sm text-[var(--fg-muted)]">
                  {organizer.bio}
                </p>
              ) : null}
            </section>

            {/* VIP Tables */}
            {event.vip_tables.length > 0 ? (
              <section className="space-y-4">
                <div className="flex items-center gap-2">
                  <Armchair aria-hidden="true" className="size-5 text-[var(--orange)]" />
                  <h2 className="font-poster text-2xl text-[var(--fg)]">VIP TABLES &amp; BOTTLES</h2>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  {event.vip_tables.map((table) => (
                    <div
                      key={table.id}
                      className="flex flex-col justify-between gap-4 rounded-[var(--radius-card)] border-2 border-[var(--border-bright)] bg-[var(--bg-elevated)] p-4 shadow-[4px_4px_0_#000]"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-poster text-xl text-[var(--fg)]">{table.name}</h3>
                          <Badge variant={table.remaining_slots > 0 ? 'acid' : 'destructive'}>
                            {table.remaining_slots > 0
                              ? `${table.remaining_slots} left`
                              : 'Booked out'}
                          </Badge>
                        </div>

                        <div className="grid grid-cols-2 gap-2 rounded-[4px] border border-[var(--line)] bg-[var(--bg)] p-2.5 text-xs">
                          <div>
                            <span className="text-[var(--fg-muted)]">Deposit</span>
                            <p className="num text-sm font-bold text-[var(--fg)]">
                              {money(table.deposit_paise || table.min_spend_paise)}
                            </p>
                          </div>
                          <div>
                            <span className="text-[var(--fg-muted)]">Min spend</span>
                            <p className="num text-sm font-bold text-[var(--fg)]">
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
                                <Check aria-hidden="true" className="size-3.5 text-[var(--acid)]" />
                                <span>{perk}</span>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </div>

                      <Link
                        href={`/events/${event.slug}/checkout?vipTable=${encodeURIComponent(table.id)}${attribution}`}
                        aria-disabled={table.remaining_slots <= 0 || isEventPast}
                        className={cn(
                          'inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[var(--radius-card)] border-2 border-[var(--ink)] px-4 text-sm font-extrabold uppercase transition-colors',
                          table.remaining_slots <= 0 || isEventPast
                            ? 'pointer-events-none bg-[var(--bg-raised)] text-[var(--fg-subtle)]'
                            : 'bg-[var(--paper)] text-[var(--ink)] shadow-[3px_3px_0_#FF5B1F] hover:bg-[var(--acid)]'
                        )}
                      >
                        <span>{table.remaining_slots > 0 ? 'Reserve VIP Table' : 'Sold Out'}</span>
                        <ArrowRight aria-hidden="true" className="size-4" />
                      </Link>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {/* Reviews + Report */}
            <section className="space-y-4 border-t border-[var(--line)] pt-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-poster text-2xl text-[var(--fg)]">
                  CROWD CHECKS ({reviews.length})
                </h2>

                <Dialog open={reportOpen} onOpenChange={setReportOpen}>
                  <DialogTrigger asChild>
                    <Button variant="ghost" size="sm" aria-label="Report listing">
                      <Flag aria-hidden="true" className="size-4" />
                      <span>Report</span>
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Report Flyer</DialogTitle>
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
                        Submit Report
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>

              {canReview ? (
                <form
                  onSubmit={handleSubmitReview}
                  className="space-y-3 rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] p-4"
                >
                  <p className="text-sm font-bold text-[var(--fg)]">Leave a checked-in review</p>
                  <div className="flex items-center gap-2">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating(star)}
                        aria-label={`Rate ${star} out of 5`}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg)]"
                      >
                        <Star
                          aria-hidden="true"
                          className={cn(
                            'size-4',
                            star <= rating
                              ? 'fill-[var(--acid)] text-[var(--acid)]'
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
                    Post Review
                  </Button>
                </form>
              ) : null}

              {reviews.length > 0 ? (
                <div className="grid gap-3">
                  {reviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg-elevated)] p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <Avatar
                            src={rev.reviewer_avatar}
                            name={rev.reviewer_name || 'Guest'}
                            size="sm"
                          />
                          <span className="text-sm font-semibold text-[var(--fg)]">
                            {rev.reviewer_name || 'Verified Attendee'}
                          </span>
                        </div>
                        <span className="num inline-flex items-center gap-1 text-xs font-bold text-[var(--acid)]">
                          <Star aria-hidden="true" className="size-3.5 fill-[var(--acid)]" />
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
                <p className="text-sm text-[var(--fg-muted)]">
                  Reviews unlock for checked-in attendees once doors open.
                </p>
              )}
            </section>
          </div>
        </div>

        {/* Desktop Sticky Tier Selector */}
        <aside className="hidden lg:sticky lg:top-24 lg:block lg:self-start">
          <div className="space-y-5 rounded-[var(--radius-card)] border-2 border-[var(--border-bright)] bg-[var(--bg-elevated)] p-5 shadow-[var(--shadow-flyer)]">
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-4">
              <div>
                <h2 className="font-poster text-2xl text-[var(--fg)]">SELECT PASSES</h2>
                <p className="num text-xs font-bold text-[var(--acid)]">
                  {event.remaining_spots} SPOTS OPEN
                </p>
              </div>
              <Ticket aria-hidden="true" className="size-5 text-[var(--orange)]" />
            </div>

            {viewerOrder ? (
              <div className="rounded-[4px] border border-[var(--acid)]/50 bg-[var(--acid)]/10 p-3 text-xs">
                {viewerOrder.status === 'confirmed' ? (
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[var(--acid)]">Pass confirmed</span>
                    <Link href="/account/tickets" className="font-bold text-[var(--fg)] underline">
                      Open QR
                    </Link>
                  </div>
                ) : viewerOrder.status === 'approved' ? (
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[var(--acid)]">Guestlist approved!</span>
                    <Link
                      href={`/events/${event.slug}/checkout?orderId=${encodeURIComponent(viewerOrder.id)}${attribution}`}
                      className="font-bold text-[var(--fg)] underline"
                    >
                      Pay now
                    </Link>
                  </div>
                ) : viewerOrder.status === 'requested' ? (
                  <p className="text-[var(--acid)]">Guestlist request awaiting host approval.</p>
                ) : null}
              </div>
            ) : null}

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
                      'w-full rounded-[var(--radius-card)] border-2 p-3.5 text-left transition-colors disabled:opacity-45',
                      selected
                        ? 'border-[var(--orange)] bg-[var(--orange)]/15'
                        : 'border-[var(--border-bright)] bg-[var(--bg)] hover:border-[var(--fg)]'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[var(--fg)]">{tier.name}</span>
                        {tier.is_vip ? <Badge variant="acid">VIP</Badge> : null}
                      </div>
                      <span className="num text-base font-extrabold text-[var(--fg)]">
                        {money(tier.price_paise)}
                      </span>
                    </div>
                    {tier.perks.length > 0 ? (
                      <p className="mt-1 text-xs text-[var(--fg-muted)]">{tier.perks.join(' · ')}</p>
                    ) : null}
                    <p className="num mt-2 text-[11px] font-bold text-[var(--acid)] uppercase">
                      {soldOut ? 'Sold out' : `${tier.remaining} left · Max ${tier.max_per_order}`}
                    </p>
                  </button>
                )
              })}
            </div>

            {selectedTier && selectedTier.remaining > 0 && !isEventPast ? (
              <div className="flex items-center justify-between rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg)] px-4 py-2">
                <span className="text-sm font-bold text-[var(--fg)]">Quantity</span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    disabled={quantity <= 1}
                    onClick={() => {
                      triggerHaptic('tap')
                      setQuantity((q) => Math.max(1, q - 1))
                    }}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-card)] border border-[var(--border-bright)] text-[var(--fg)] disabled:opacity-40"
                  >
                    <Minus aria-hidden="true" className="size-4" />
                  </button>
                  <span className="num w-6 text-center text-base font-bold text-[var(--fg)]">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    disabled={quantity >= maxOrderQty}
                    onClick={() => {
                      triggerHaptic('tap')
                      setQuantity((q) => Math.min(maxOrderQty, q + 1))
                    }}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-card)] border border-[var(--border-bright)] text-[var(--fg)] disabled:opacity-40"
                  >
                    <Plus aria-hidden="true" className="size-4" />
                  </button>
                </div>
              </div>
            ) : null}

            {event.is_private && !isEventPast ? (
              <Input
                label="Private invite code (optional)"
                placeholder="e.g. PALI2026"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                leadingIcon={<KeyRound className="size-4" />}
              />
            ) : null}

            {selectedTier ? (
              <div className="space-y-3 border-t border-[var(--line)] pt-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-[var(--fg-muted)]">Pass subtotal</span>
                  <span className="num text-xl font-extrabold text-[var(--fg)]">
                    {money(subtotalPaise)}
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
                      ? 'Event Ended'
                      : selectedTier.remaining <= 0
                        ? 'Sold Out'
                        : event.approval_required && viewerOrder?.status !== 'approved'
                          ? 'Request & Continue'
                          : `${money(subtotalPaise)} · Book`}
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

      {/* Related Mumbai Flyers */}
      {relatedEvents.length > 0 ? (
        <section className="mt-12 border-t border-[var(--line)] px-4 pt-8 sm:px-0">
          <div className="flex items-center justify-between">
            <h2 className="font-poster text-3xl text-[var(--fg)]">MORE IN {event.area}</h2>
            <Link
              href={`/events?area=${encodeURIComponent(event.area)}`}
              className="font-mono text-xs font-bold text-[var(--acid)] uppercase hover:underline"
            >
              See all →
            </Link>
          </div>
          <div className="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {relatedEvents.map((rel, idx) => (
              <EventCard
                key={rel.id}
                event={rel}
                href={`/events/${rel.slug}`}
                tilt={idx % 2 === 0 ? 'a' : 'b'}
                isFavorited={favoriteIds.has(rel.id)}
                onToggleFavorite={(id, next) => handleToggleFavorite(id, next)}
              />
            ))}
          </div>
        </section>
      ) : null}

      {/* Mobile Sticky Bottom CTA (`price · Book`) right above Bottom Tab Bar */}
      <div className="fixed inset-x-0 bottom-[calc(58px+env(safe-area-inset-bottom))] z-30 border-t-2 border-[var(--border-bright)] bg-[#0A0A0B]/95 px-4 py-2.5 backdrop-blur-md md:bottom-0 lg:hidden">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap')
              setTierSheetOpen(true)
            }}
            className="min-w-0 text-left"
          >
            <p className="truncate font-mono text-[11px] font-bold text-[var(--acid)] uppercase">
              {selectedTier ? `${selectedTier.name} · ${quantity}×` : 'Select pass'}
            </p>
            <p className="num text-lg font-extrabold text-[var(--fg)]">
              {stickyPriceLabel}{' '}
              <span className="font-sans text-xs font-medium text-[var(--fg-muted)]">
                · {event.remaining_spots} left
              </span>
            </p>
          </button>

          <Button
            variant="primary"
            size="lg"
            disabled={isEventPast || !selectedTier || selectedTier.remaining <= 0}
            onClick={() => {
              triggerHaptic('tap')
              if (event.tiers.length > 1) {
                setTierSheetOpen(true)
              } else {
                handleProceedToCheckout()
              }
            }}
            className="min-w-[146px] shrink-0"
          >
            <span>{`${stickyPriceLabel} · ${ctaActionLabel}`}</span>
          </Button>
        </div>
      </div>

      {/* Mobile Tier Selector Bottom Sheet */}
      <Sheet open={tierSheetOpen} onOpenChange={setTierSheetOpen}>
        <SheetContent side="bottom">
          <SheetHeader>
            <SheetTitle>Pick Pass &amp; Qty</SheetTitle>
            <SheetDescription>
              {event.remaining_spots} total spots open · Instant QR on confirmation.
            </SheetDescription>
          </SheetHeader>

          <div className="grid max-h-[55dvh] gap-2.5 overflow-y-auto pr-1">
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
                    'w-full rounded-[var(--radius-card)] border-2 p-3.5 text-left transition-colors disabled:opacity-45',
                    selected
                      ? 'border-[var(--orange)] bg-[var(--orange)]/15'
                      : 'border-[var(--border-bright)] bg-[var(--bg)]'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[var(--fg)]">{tier.name}</span>
                      {tier.is_vip ? <Badge variant="acid">VIP</Badge> : null}
                    </div>
                    <span className="num text-base font-extrabold text-[var(--fg)]">
                      {money(tier.price_paise)}
                    </span>
                  </div>
                  {tier.perks.length > 0 ? (
                    <p className="mt-1 text-xs text-[var(--fg-muted)]">{tier.perks.join(' · ')}</p>
                  ) : null}
                  <p className="num mt-1.5 text-[11px] font-bold text-[var(--acid)] uppercase">
                    {soldOut ? 'Sold out' : `${tier.remaining} left · Max ${tier.max_per_order}`}
                  </p>
                </button>
              )
            })}

            {selectedTier && selectedTier.remaining > 0 && !isEventPast ? (
              <div className="flex items-center justify-between rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg)] px-4 py-2">
                <span className="text-sm font-bold text-[var(--fg)]">Quantity</span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    disabled={quantity <= 1}
                    onClick={() => {
                      triggerHaptic('tap')
                      setQuantity((q) => Math.max(1, q - 1))
                    }}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-card)] border border-[var(--border-bright)] text-[var(--fg)] disabled:opacity-40"
                  >
                    <Minus aria-hidden="true" className="size-4" />
                  </button>
                  <span className="num w-6 text-center text-base font-bold text-[var(--fg)]">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    disabled={quantity >= maxOrderQty}
                    onClick={() => {
                      triggerHaptic('tap')
                      setQuantity((q) => Math.min(maxOrderQty, q + 1))
                    }}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-card)] border border-[var(--border-bright)] text-[var(--fg)] disabled:opacity-40"
                  >
                    <Plus aria-hidden="true" className="size-4" />
                  </button>
                </div>
              </div>
            ) : null}

            {event.is_private && !isEventPast ? (
              <Input
                label="Private invite code (optional)"
                placeholder="e.g. PALI2026"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                leadingIcon={<KeyRound className="size-4" />}
              />
            ) : null}
          </div>

          <Button
            variant="primary"
            size="lg"
            fullWidth
            disabled={isEventPast || !selectedTier || selectedTier.remaining <= 0}
            onClick={handleProceedToCheckout}
          >
            <span>
              {selectedTier
                ? `${money(subtotalPaise)} · Continue to Checkout`
                : 'Select a Tier'}
            </span>
            <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
        </SheetContent>
      </Sheet>
    </main>
  )
}
