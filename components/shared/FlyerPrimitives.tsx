import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

const LOCAL_PHOTO_FALLBACKS = [
  '/photos/music.jpg',
  '/photos/roof.jpg',
  '/photos/supper-feature.jpg',
  '/photos/dinner.jpg',
  '/photos/games.jpg',
  '/photos/coffee.jpg',
] as const

export function getPhotoFallback(seed?: string): string {
  if (!seed) return LOCAL_PHOTO_FALLBACKS[0]
  let hash = 0
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0
  }
  return LOCAL_PHOTO_FALLBACKS[hash % LOCAL_PHOTO_FALLBACKS.length]
}

export function TapeStrip({
  className,
  tilt = '-2deg',
}: {
  className?: string
  tilt?: string
}) {
  return (
    <span
      aria-hidden="true"
      style={{ transform: `rotate(${tilt})` }}
      className={cn(
        'tape-strip pointer-events-none inline-block h-5 w-20 rounded-[1px]',
        className
      )}
    />
  )
}

export function StickerBadge({
  children,
  tone = 'acid',
  tilt = '-2deg',
  className,
}: {
  children: ReactNode
  tone?: 'acid' | 'orange' | 'pink' | 'ink' | 'paper'
  tilt?: string
  className?: string
}) {
  const toneClasses = {
    acid: 'bg-[var(--acid)] text-[var(--ink)]',
    orange: 'bg-[var(--orange)] text-[var(--ink)]',
    pink: 'bg-[var(--pink)] text-white',
    ink: 'bg-[var(--ink)] text-[var(--fg)]',
    paper: 'bg-[var(--paper)] text-[var(--ink)]',
  }

  return (
    <span
      style={{ transform: `rotate(${tilt})` }}
      className={cn(
        'sticker-badge px-2 py-0.5 text-[11px] leading-4',
        toneClasses[tone],
        className
      )}
    >
      {children}
    </span>
  )
}
