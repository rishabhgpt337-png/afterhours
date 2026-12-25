'use client'

import { useRef, useState, type PointerEvent } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowUpRight, Heart, Lock, MapPin, RotateCcw, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { triggerHaptic } from '@/lib/haptics'
import { money, type EventCardData } from '@/lib/types'
import { getPhotoFallback, StickerBadge, TapeStrip } from '@/components/shared/FlyerPrimitives'

interface TonightSwipeStackProps {
  events: EventCardData[]
  favoriteIds: Set<string>
  onToggleFavorite: (eventId: string, nextValue: boolean) => void | Promise<void>
}

function isOptimizableSrc(src: string): boolean {
  if (src.startsWith('/')) return true
  try {
    return new URL(src).hostname === 'images.unsplash.com'
  } catch {
    return false
  }
}

function formatShortIST(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'Date pending'
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
    .format(d)
    .toUpperCase()
}

export function TonightSwipeStack({
  events,
  favoriteIds,
  onToggleFavorite,
}: TonightSwipeStackProps) {
  const [index, setIndex] = useState(0)
  const [dragX, setDragX] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({})

  const startXRef = useRef<number | null>(null)
  const total = events.length

  if (total === 0) return null

  const activeIndex = index % total
  const current = events[activeIndex]
  const nextCard = events[(activeIndex + 1) % total]
  const isFav = favoriteIds.has(current.id)
  const pricePaise = current.min_price_paise ?? 0

  function advance(direction: 'left' | 'right') {
    triggerHaptic('swipe')
    if (direction === 'right' && !favoriteIds.has(current.id)) {
      void onToggleFavorite(current.id, true)
    }
    setDragX(0)
    setDragging(false)
    setIndex((prev) => prev + 1)
  }

  function handlePointerDown(e: PointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest('a, button')) return
    startXRef.current = e.clientX
    setDragging(true)
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }

  function handlePointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!dragging || startXRef.current === null) return
    setDragX(e.clientX - startXRef.current)
  }

  function handlePointerUp() {
    if (!dragging) return
    startXRef.current = null
    setDragging(false)
    if (dragX > 85) {
      advance('right')
      return
    }
    if (dragX < -85) {
      advance('left')
      return
    }
    setDragX(0)
  }

  const currentSrc =
    !imgErrors[current.id] && current.cover
      ? current.cover
      : getPhotoFallback(current.id || current.title)

  const nextSrc =
    !imgErrors[nextCard.id] && nextCard.cover
      ? nextCard.cover
      : getPhotoFallback(nextCard.id || nextCard.title)

  const swipeTilt = Math.max(-12, Math.min(12, dragX * 0.06))
  const swipeHint =
    dragX > 40 ? 'SAVE' : dragX < -40 ? 'NEXT' : null

  return (
    <div className="mx-auto w-full max-w-md select-none">
      {/* Stacked deck */}
      <div className="relative mx-auto h-[410px] w-full">
        {/* Back preview flyer */}
        {total > 1 ? (
          <div
            aria-hidden="true"
            className="flyer-card pointer-events-none absolute inset-x-3 top-3 bottom-0 rotate-[2.2deg] overflow-hidden p-2 opacity-80"
          >
            <div className="relative h-56 w-full overflow-hidden rounded-[4px] border-2 border-[var(--ink)] bg-[var(--ink)]">
              <Image
                src={nextSrc}
                alt=""
                fill
                sizes="360px"
                unoptimized={!isOptimizableSrc(nextSrc)}
                className="object-cover opacity-80"
              />
            </div>
          </div>
        ) : null}

        {/* Active interactive flyer */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{
            transform: `translate3d(${dragX}px, 0, 0) rotate(${swipeTilt}deg)`,
            transition: dragging ? 'none' : 'transform 200ms cubic-bezier(0.22, 1.15, 0.36, 1)',
          }}
          className="flyer-card relative z-10 flex h-full cursor-grab flex-col justify-between p-3 touch-pan-y active:cursor-grabbing"
        >
          <TapeStrip tilt="-2deg" className="absolute -top-2.5 left-1/2 z-20 -translate-x-1/2" />

          {/* Swipe status stamp */}
          {swipeHint ? (
            <div
              className={cn(
                'sticker-badge pointer-events-none absolute top-7 right-6 z-30 px-3 py-1 text-base',
                swipeHint === 'SAVE'
                  ? 'bg-[var(--acid)] text-[var(--ink)] rotate-[8deg]'
                  : 'bg-[var(--orange)] text-[var(--ink)] -rotate-[8deg]'
              )}
            >
              {swipeHint}
            </div>
          ) : null}

          <div className="relative h-56 w-full overflow-hidden rounded-[4px] border-2 border-[var(--ink)] bg-[var(--ink)]">
            <Image
              src={currentSrc}
              alt={current.title}
              fill
              sizes="(max-width: 640px) 92vw, 400px"
              unoptimized={!isOptimizableSrc(currentSrc)}
              onError={() => setImgErrors((prev) => ({ ...prev, [current.id]: true }))}
              className="pointer-events-none object-cover"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/25"
            />
            <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
              <StickerBadge tone="acid" tilt="-2deg">
                {activeIndex + 1}/{total}
              </StickerBadge>
              {current.is_private ? (
                <StickerBadge tone="orange" tilt="2deg">
                  <Lock aria-hidden="true" className="size-3" />
                  INVITE
                </StickerBadge>
              ) : null}
            </div>

            <div className="num absolute bottom-2.5 left-2.5 rounded-[4px] border border-white/25 bg-black/85 px-2 py-0.5 text-[11px] font-bold text-[var(--fg)]">
              {formatShortIST(current.starts_at)}
            </div>
          </div>

          <div className="flex flex-1 flex-col justify-between gap-2 pt-3 px-0.5">
            <div>
              <h3 className="font-poster line-clamp-2 text-[26px] text-[var(--ink)]">
                {current.title}
              </h3>
              <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-[var(--ink)]/75">
                <MapPin aria-hidden="true" className="size-4 shrink-0 text-[var(--orange)]" />
                <span className="truncate">
                  {current.is_private
                    ? `Private location · ${current.area}`
                    : current.venue_name
                      ? `${current.venue_name} · ${current.area}`
                      : current.area}
                </span>
              </p>
            </div>

            <div className="flex items-center justify-between border-t-2 border-dashed border-[var(--paper-line)] pt-2.5">
              <div>
                <span className="block font-mono text-[10px] font-bold tracking-wider text-[var(--ink)]/60 uppercase">
                  Entry from
                </span>
                <span className="num text-xl font-extrabold text-[var(--ink)]">
                  {pricePaise === 0 ? 'FREE' : money(pricePaise)}
                </span>
              </div>

              <Link
                href={`/events/${current.slug || current.id}?source=discovery`}
                onClick={() => triggerHaptic('tap')}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-card)] border-2 border-[var(--ink)] bg-[var(--orange)] px-4 text-sm font-extrabold text-[var(--ink)] uppercase shadow-[3px_3px_0_#0A0A0B]"
              >
                <span>Open Flyer</span>
                <ArrowUpRight aria-hidden="true" className="size-4" />
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Thumb-zone swipe action bar */}
      <div className="mt-4 flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => advance('left')}
          aria-label="Skip to next event"
          className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-[var(--radius-card)] border-2 border-[var(--border-bright)] bg-[var(--bg-elevated)] px-4 text-sm font-bold text-[var(--fg)] uppercase transition-colors hover:border-[var(--fg)]"
        >
          <X aria-hidden="true" className="size-4 text-[var(--orange)]" />
          <span>Skip</span>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHaptic('tap')
            setIndex((prev) => (prev - 1 + total) % total)
          }}
          aria-label="Previous event"
          className="inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-[var(--radius-card)] border-2 border-[var(--border-bright)] bg-[var(--bg-elevated)] text-[var(--fg-muted)] hover:border-[var(--fg)] hover:text-[var(--fg)]"
        >
          <RotateCcw aria-hidden="true" className="size-4" />
        </button>

        <button
          type="button"
          onClick={() => advance('right')}
          aria-label={isFav ? 'Saved — advance to next' : 'Save flyer & next'}
          className={cn(
            'inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-[var(--radius-card)] border-2 border-[var(--ink)] px-4 text-sm font-bold uppercase shadow-[3px_3px_0_#000]',
            isFav
              ? 'bg-[var(--acid)] text-[var(--ink)]'
              : 'bg-[var(--paper)] text-[var(--ink)] hover:bg-[var(--acid)]'
          )}
        >
          <Heart aria-hidden="true" className={cn('size-4', isFav && 'fill-current')} />
          <span>{isFav ? 'Saved' : 'Save'}</span>
        </button>
      </div>
    </div>
  )
}
