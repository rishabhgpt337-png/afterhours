'use client'

import { useState, type MouseEvent } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowUpRight, Heart, Lock, MapPin, Users } from 'lucide-react'
import { cn } from '@/lib/utils'
import { triggerHaptic } from '@/lib/haptics'
import { EVENT_CATEGORY_LABELS, money, type EventCategory } from '@/lib/types'
import { getPhotoFallback, StickerBadge, TapeStrip } from './FlyerPrimitives'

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
  tilt?: 'a' | 'b' | 'none'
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
  return { dateStr: dateStr.toUpperCase(), timeStr: timeStr.toUpperCase() }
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
  tilt = 'none',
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
    triggerHaptic('tap')
    const next = !favorited
    setFavorited(next)
    try {
      await onToggleFavorite?.(event.id, next)
    } catch {
      setFavorited(!next)
    }
  }

  const resolvedSrc = !imgError && event.cover ? event.cover : getPhotoFallback(event.id || event.title)

  return (
    <article
      className={cn(
        'flyer-card group relative flex h-full flex-col overflow-visible p-2.5',
        tilt === 'a' && 'flyer-tilt-a',
        tilt === 'b' && 'flyer-tilt-b',
        className
      )}
    >
      {/* Masking tape strip holding the flyer */}
      <TapeStrip
        tilt={tilt === 'b' ? '2.5deg' : '-2.5deg'}
        className="absolute -top-2.5 left-1/2 z-20 -translate-x-1/2"
      />

      {/* Cover media framed in black risograph ink border */}
      <Link
        href={targetHref}
        onClick={() => triggerHaptic('tap')}
        className="relative block aspect-[16/10] w-full overflow-hidden rounded-[4px] border-2 border-[var(--ink)] bg-[var(--ink)]"
      >
        <Image
          src={resolvedSrc}
          alt={event.title}
          fill
          sizes="(max-width: 640px) 92vw, (max-width: 1024px) 46vw, 32vw"
          unoptimized={!isOptimizableSrc(resolvedSrc)}
          onError={() => setImgError(true)}
          className="object-cover transition-transform duration-200 group-hover:scale-[1.03]"
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/30"
        />

        {/* Top-left sticker */}
        <div className="absolute top-2.5 left-2.5 flex flex-wrap items-center gap-1.5">
          <StickerBadge tone="acid" tilt="-2deg">
            {genreLabel}
          </StickerBadge>
          {event.is_private ? (
            <StickerBadge tone="pink" tilt="1.5deg">
              <Lock aria-hidden="true" className="size-3" />
              Invite
            </StickerBadge>
          ) : null}
        </div>

        {/* Bottom-left date stamp */}
        <div className="num absolute bottom-2 left-2.5 rounded-[4px] border border-white/25 bg-black/85 px-2 py-0.5 text-[11px] font-bold tracking-wider text-[var(--fg)]">
          {dateStr} · {timeStr}
        </div>
      </Link>

      {/* Favorite button (>=44px touch target) */}
      {onToggleFavorite ? (
        <button
          type="button"
          onClick={handleFavoriteClick}
          aria-label={favorited ? `Remove ${event.title} from saved` : `Save ${event.title}`}
          aria-pressed={favorited}
          className={cn(
            'absolute top-4 right-4 z-10 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border-2 border-[var(--ink)] transition-colors',
            favorited
              ? 'bg-[var(--pink)] text-white shadow-[2px_2px_0_#0A0A0B]'
              : 'bg-[var(--paper)]/92 text-[var(--ink)] hover:bg-[var(--acid)]'
          )}
        >
          <Heart aria-hidden="true" className={cn('size-4', favorited && 'fill-current')} />
        </button>
      ) : null}

      {/* Poster Flyer Body */}
      <div className="flex flex-1 flex-col justify-between gap-2.5 pt-3 pb-1 px-1">
        <div className="space-y-1.5">
          <Link href={targetHref} className="block">
            <h3 className="font-poster line-clamp-2 text-[22px] text-[var(--ink)] transition-colors group-hover:text-[var(--orange)]">
              {event.title}
            </h3>
          </Link>

          <p className="flex items-center gap-1.5 text-sm font-semibold text-[var(--ink)]/75">
            <MapPin aria-hidden="true" className="size-3.5 shrink-0 text-[var(--orange)]" />
            <span className="line-clamp-1">{locationText}</span>
          </p>
        </div>

        {/* Bottom tear strip: Price & CTA */}
        <div className="mt-1 flex items-center justify-between gap-2 border-t-2 border-dashed border-[var(--paper-line)] pt-2.5">
          <div className="flex items-baseline gap-2">
            <span className="num text-lg font-extrabold text-[var(--ink)]">
              {pricePaise === 0 ? 'FREE' : money(pricePaise)}
            </span>
            {remaining !== null ? (
              <span
                className={cn(
                  'num inline-flex items-center gap-1 text-[11px] font-bold uppercase',
                  isSoldOut
                    ? 'text-[#B91C1C]'
                    : isLowStock
                      ? 'text-[var(--orange)]'
                      : 'text-[var(--ink)]/65'
                )}
              >
                <Users aria-hidden="true" className="size-3" />
                {isSoldOut ? 'Sold out' : isLowStock ? `${remaining} left` : `${remaining} spots`}
              </span>
            ) : null}
          </div>

          <Link
            href={targetHref}
            onClick={() => triggerHaptic('tap')}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-[var(--radius-card)] border-2 border-[var(--ink)] bg-[var(--orange)] px-3 text-xs font-extrabold tracking-wide text-[var(--ink)] uppercase shadow-[2px_2px_0_#0A0A0B] transition-transform active:translate-y-[1px]"
          >
            <span>{event.approval_required ? 'RSVP' : 'Book'}</span>
            <ArrowUpRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
      </div>
    </article>
  )
}
