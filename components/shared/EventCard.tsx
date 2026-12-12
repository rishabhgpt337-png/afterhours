'use client'

import { useState, type MouseEvent } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowUpRight, Calendar, Heart, Lock, MapPin, Users } from 'lucide-react'
import { cn } from '@/lib/utils'
import { EVENT_CATEGORY_LABELS, money, type EventCategory } from '@/lib/types'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'

export interface EventCardData {
  id: string
  slug?: string | null
  title: string
  cover?: string | null
  starts_at: string
  ends_at?: string | null
  venue_name?: string | null
  area: string
  city?: string | null
  category?: string | null
  music_genres?: string[] | null
  tags?: string[] | null
  is_private?: boolean | null
  approval_required?: boolean | null
  min_price_paise?: number | null
  price_paise?: number | null
  price?: number | null
  remaining_spots?: number | null
  remaining?: number | null
  max_capacity?: number | null
  capacity?: number | null
  status?: string | null
}

export interface EventCardProps {
  event: EventCardData
  href?: string
  isFavorited?: boolean
  onToggleFavorite?: (eventId: string, nextValue: boolean) => void | Promise<void>
  className?: string
}

const IST_TZ = 'Asia/Kolkata'

function formatIstDateBadge(iso: string) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return { dateStr: 'TBA', timeStr: 'IST' }
  }
  const dateStr = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TZ,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(date)
  const timeStr = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TZ,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date)
  return { dateStr, timeStr }
}

function formatCategoryLabel(raw?: string | null): string {
  if (!raw) return 'Nightlife'
  if (raw in EVENT_CATEGORY_LABELS) {
    return EVENT_CATEGORY_LABELS[raw as EventCategory]
  }
  return raw
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
}

function isOptimizableSrc(src: string): boolean {
  if (src.startsWith('/')) return true
  try {
    const url = new URL(src)
    return url.hostname === 'images.unsplash.com'
  } catch {
    return false
  }
}

export function EventCard({
  event,
  href,
  isFavorited = false,
  onToggleFavorite,
  className,
}: EventCardProps) {
  const [favorited, setFavorited] = useState(isFavorited)
  const [imgError, setImgError] = useState(false)

  const targetHref = href || `/events/${event.slug || event.id}`
  const pricePaise = event.min_price_paise ?? event.price_paise ?? event.price ?? 0
  const remaining = event.remaining_spots ?? event.remaining ?? null
  const isSoldOut = remaining !== null && remaining <= 0
  const isLowStock = remaining !== null && remaining > 0 && remaining <= 12
  const { dateStr, timeStr } = formatIstDateBadge(event.starts_at)

  const genreLabel =
    event.music_genres && event.music_genres.length > 0
      ? event.music_genres[0]
      : formatCategoryLabel(event.category)

  // Never expose private street addresses in public cards
  const locationText = event.is_private
    ? `Private location · ${event.area}`
    : event.venue_name
      ? `${event.venue_name} · ${event.area}`
      : `${event.area}${event.city ? `, ${event.city}` : ''}`

  async function handleFavoriteClick(e: MouseEvent<HTMLButtonElement>) {
    e.preventDefault()
    e.stopPropagation()
    const next = !favorited
    setFavorited(next)
    try {
      await onToggleFavorite?.(event.id, next)
    } catch {
      setFavorited(!next)
    }
  }

  const hasCover = Boolean(event.cover) && !imgError

  return (
    <Card
      interactive
      glowOnHover
      className={cn('group relative flex h-full flex-col overflow-hidden', className)}
    >
      {/* Cover media */}
      <Link href={targetHref} className="relative block aspect-[16/10] w-full overflow-hidden bg-[var(--bg-raised)]">
        {hasCover ? (
          <Image
            src={event.cover!}
            alt={event.title}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            unoptimized={!isOptimizableSrc(event.cover!)}
            onError={() => setImgError(true)}
            className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex size-full items-center justify-center bg-[var(--bg-raised)] text-xs font-medium text-[var(--fg-muted)]">
            Afterhours Mumbai
          </div>
        )}

        {/* Scrim for top badges */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[oklch(0.08_0_0/0.85)] via-transparent to-[oklch(0.08_0_0/0.45)]"
        />

        {/* IST Date + Time badge */}
        <div className="absolute top-3 left-3 flex items-center gap-1.5 rounded-[var(--radius-full)] border border-[oklch(1_0_0/0.14)] bg-[oklch(0.08_0_0/0.85)] px-2.5 py-1 text-xs font-medium text-[var(--fg)]">
          <Calendar aria-hidden="true" className="size-3.5 text-[var(--accent-glow)]" />
          <span className="num">
            {dateStr} · {timeStr}
          </span>
        </div>

        {/* Genre & private pill */}
        <div className="absolute bottom-3 left-3 flex flex-wrap items-center gap-1.5">
          <Badge variant="accent" className="bg-[oklch(0.12_0_0/0.88)]">
            {genreLabel}
          </Badge>
          {event.is_private ? (
            <Badge variant="outline" className="border-[oklch(1_0_0/0.2)] bg-[oklch(0.12_0_0/0.88)] text-[var(--fg)]">
              <Lock aria-hidden="true" className="size-3" />
              Invite only
            </Badge>
          ) : null}
        </div>
      </Link>

      {/* Favorite heart toggle (outside Link so click never navigates) */}
      <button
        type="button"
        onClick={handleFavoriteClick}
        aria-pressed={favorited}
        aria-label={favorited ? `Remove ${event.title} from saved events` : `Save ${event.title}`}
        className="absolute top-2 right-2 z-10 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[oklch(1_0_0/0.14)] bg-[oklch(0.08_0_0/0.82)] text-[var(--fg)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent-glow)]"
      >
        <Heart
          aria-hidden="true"
          className={cn(
            'size-4 transition-colors',
            favorited && 'fill-[var(--accent)] text-[var(--accent)]'
          )}
        />
      </button>

      {/* Body */}
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="space-y-1.5">
          <Link href={targetHref} className="block">
            <h3 className="line-clamp-2 font-display text-lg font-semibold leading-snug text-[var(--fg)] transition-colors group-hover:text-[var(--accent-glow)]">
              {event.title}
            </h3>
          </Link>
          <p className="flex items-center gap-1.5 text-sm text-[var(--fg-muted)]">
            <MapPin aria-hidden="true" className="size-3.5 shrink-0 text-[var(--fg-muted)]" />
            <span className="truncate">{locationText}</span>
          </p>
        </div>

        {/* Live remaining spots */}
        <div className="mt-auto flex items-center justify-between gap-2 pt-1 text-xs">
          {isSoldOut ? (
            <Badge variant="destructive">Sold out</Badge>
          ) : isLowStock ? (
            <span className="num flex items-center gap-1.5 font-medium text-[var(--warning)]">
              <Users aria-hidden="true" className="size-3.5" />
              {remaining} spots left
            </span>
          ) : remaining !== null ? (
            <span className="num flex items-center gap-1.5 text-[var(--fg-muted)]">
              <Users aria-hidden="true" className="size-3.5" />
              {remaining} spots available
            </span>
          ) : (
            <span className="text-[var(--fg-muted)]">
              {event.approval_required ? 'Host approval' : 'Instant QR pass'}
            </span>
          )}
        </div>
      </div>

      {/* Footer: Price + Book CTA */}
      <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] px-4 py-3">
        <div className="flex flex-col">
          <span className="text-[11px] text-[var(--fg-muted)]">
            {pricePaise > 0 ? 'Entry from' : 'Entry'}
          </span>
          <span className="num font-display text-base font-semibold text-[var(--fg)]">
            {isSoldOut ? 'Waitlist' : money(pricePaise)}
          </span>
        </div>

        <Link
          href={targetHref}
          className={cn(
            'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-sm)] px-4 text-sm font-medium transition-colors',
            isSoldOut
              ? 'border border-[var(--border-bright)] bg-transparent text-[var(--fg-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--fg)]'
              : 'bg-[oklch(0.50_0.27_295)] text-[var(--fg)] hover:bg-[var(--accent)]'
          )}
        >
          <span>{isSoldOut ? 'View' : event.approval_required ? 'Request' : 'Book'}</span>
          <ArrowUpRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
    </Card>
  )
}
