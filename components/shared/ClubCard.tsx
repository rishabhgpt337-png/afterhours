'use client'

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Armchair, ArrowUpRight, BadgeCheck, Calendar, MapPin, Star } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getPhotoFallback, StickerBadge, TapeStrip } from './FlyerPrimitives'

export interface ClubCardData {
  id: string
  slug?: string | null
  name: string
  area: string
  city?: string | null
  cover?: string | null
  logo?: string | null
  description?: string | null
  verification_status?: string | null
  is_verified?: boolean | null
  subscription_tier?: string | null
  avg_rating?: number | null
  rating?: number | null
  upcoming_events_count?: number | null
  vip_tables_count?: number | null
  has_vip_tables?: boolean | null
}

export interface ClubCardProps {
  club: ClubCardData
  href?: string
  className?: string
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

export function ClubCard({ club, href, className }: ClubCardProps) {
  const [coverError, setCoverError] = useState(false)
  const targetHref = href || `/clubs/${club.slug || club.id}`
  const isVerified =
    club.is_verified === true ||
    club.verification_status === 'verified' ||
    club.verification_status === 'approved'
  const hasVip = Boolean(club.has_vip_tables) || (club.vip_tables_count ?? 0) > 0
  const upcomingCount = club.upcoming_events_count ?? 0
  const displayRating = club.avg_rating ?? club.rating ?? null

  const resolvedSrc = !coverError && club.cover ? club.cover : getPhotoFallback(club.id || club.name)

  return (
    <article
      className={cn(
        'flyer-card group relative flex h-full flex-col overflow-visible p-2.5',
        className
      )}
    >
      <TapeStrip tilt="1.8deg" className="absolute -top-2.5 left-1/2 z-20 -translate-x-1/2" />

      <Link
        href={targetHref}
        className="relative block aspect-[16/10] w-full overflow-hidden rounded-[4px] border-2 border-[var(--ink)] bg-[var(--ink)]"
      >
        <Image
          src={resolvedSrc}
          alt={club.name}
          fill
          sizes="(max-width: 640px) 90vw, (max-width: 1024px) 46vw, 32vw"
          unoptimized={!isOptimizableSrc(resolvedSrc)}
          onError={() => setCoverError(true)}
          className="object-cover transition-transform duration-200 group-hover:scale-[1.03]"
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/30"
        />

        <div className="absolute top-2.5 left-2.5 flex flex-wrap items-center gap-1.5">
          {isVerified ? (
            <StickerBadge tone="acid" tilt="-2deg">
              <BadgeCheck aria-hidden="true" className="size-3" />
              Verified
            </StickerBadge>
          ) : null}
          {hasVip ? (
            <StickerBadge tone="orange" tilt="1.5deg">
              <Armchair aria-hidden="true" className="size-3" />
              VIP Tables
            </StickerBadge>
          ) : null}
        </div>

        {typeof displayRating === 'number' && displayRating > 0 ? (
          <div className="num absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-[4px] border-2 border-[var(--ink)] bg-[var(--paper)] px-2 py-0.5 text-xs font-bold text-[var(--ink)]">
            <Star aria-hidden="true" className="size-3.5 fill-[var(--orange)] text-[var(--orange)]" />
            <span>{displayRating.toFixed(1)}</span>
          </div>
        ) : null}
      </Link>

      <div className="flex flex-1 flex-col justify-between gap-2.5 pt-3 pb-1 px-1">
        <div className="space-y-1">
          <Link href={targetHref} className="block">
            <h3 className="font-poster line-clamp-1 text-2xl text-[var(--ink)] transition-colors group-hover:text-[var(--orange)]">
              {club.name}
            </h3>
          </Link>
          <p className="flex items-center gap-1.5 text-sm font-semibold text-[var(--ink)]/75">
            <MapPin aria-hidden="true" className="size-3.5 shrink-0 text-[var(--orange)]" />
            <span>
              {club.area}
              {club.city ? `, ${club.city}` : ''}
            </span>
          </p>
          {club.description ? (
            <p className="line-clamp-2 text-xs leading-relaxed text-[var(--ink)]/70">
              {club.description}
            </p>
          ) : null}
        </div>

        <div className="flex items-center justify-between gap-2 border-t-2 border-dashed border-[var(--paper-line)] pt-2.5">
          <span className="num inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink)]/80 uppercase">
            <Calendar aria-hidden="true" className="size-3.5 text-[var(--orange)]" />
            {upcomingCount} {upcomingCount === 1 ? 'night' : 'nights'}
          </span>

          <Link
            href={targetHref}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-[var(--radius-card)] border-2 border-[var(--ink)] bg-[var(--ink)] px-3 text-xs font-bold tracking-wide text-[var(--paper)] uppercase transition-colors hover:bg-[var(--orange)] hover:text-[var(--ink)]"
          >
            <span>Open Venue</span>
            <ArrowUpRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
      </div>
    </article>
  )
}
