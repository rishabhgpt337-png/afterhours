'use client'

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Armchair, ArrowUpRight, BadgeCheck, Calendar, MapPin, Star } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'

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
    club.is_verified === true || club.verification_status === 'verified' || club.verification_status === 'approved'
  const hasVip = Boolean(club.has_vip_tables) || (club.vip_tables_count ?? 0) > 0
  const upcomingCount = club.upcoming_events_count ?? 0
  const displayRating = club.avg_rating ?? club.rating ?? null
  const tierLabel = club.subscription_tier
    ? club.subscription_tier.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
    : null

  return (
    <Card
      interactive
      glowOnHover
      className={cn('group flex h-full flex-col overflow-hidden', className)}
    >
      <Link
        href={targetHref}
        className="relative block aspect-[16/10] w-full overflow-hidden bg-[var(--bg-raised)]"
      >
        {club.cover && !coverError ? (
          <Image
            src={club.cover}
            alt={club.name}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            unoptimized={!isOptimizableSrc(club.cover)}
            onError={() => setCoverError(true)}
            className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex size-full items-center justify-center bg-[var(--bg-raised)] text-xs font-medium text-[var(--fg-muted)]">
            {club.name}
          </div>
        )}

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[oklch(0.08_0_0/0.85)] via-transparent to-[oklch(0.08_0_0/0.35)]"
        />

        <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
          {isVerified ? (
            <Badge
              variant="info"
              className="border-[oklch(1_0_0/0.16)] bg-[oklch(0.10_0_0/0.85)] text-[oklch(0.86_0.12_250)]"
            >
              <BadgeCheck aria-hidden="true" className="size-3.5" />
              Verified venue
            </Badge>
          ) : null}
          {tierLabel && tierLabel.toLowerCase() !== 'free' ? (
            <Badge
              variant="accent"
              className="bg-[oklch(0.10_0_0/0.85)]"
            >
              {tierLabel}
            </Badge>
          ) : null}
        </div>

        {typeof displayRating === 'number' && displayRating > 0 ? (
          <div className="num absolute top-3 right-3 inline-flex items-center gap-1 rounded-[var(--radius-full)] border border-[oklch(1_0_0/0.16)] bg-[oklch(0.08_0_0/0.85)] px-2.5 py-1 text-xs font-medium text-[var(--fg)]">
            <Star aria-hidden="true" className="size-3.5 fill-[var(--warning)] text-[var(--warning)]" />
            <span>{displayRating.toFixed(1)}</span>
          </div>
        ) : null}
      </Link>

      <div className="flex flex-1 flex-col gap-2.5 p-4">
        <div className="space-y-1">
          <Link href={targetHref} className="block">
            <h3 className="line-clamp-1 font-display text-lg font-semibold text-[var(--fg)] transition-colors group-hover:text-[var(--accent-glow)]">
              {club.name}
            </h3>
          </Link>
          <p className="flex items-center gap-1.5 text-sm text-[var(--fg-muted)]">
            <MapPin aria-hidden="true" className="size-3.5 shrink-0" />
            <span className="truncate">
              {club.area}
              {club.city ? `, ${club.city}` : ', Mumbai'}
            </span>
          </p>
        </div>

        {club.description ? (
          <p className="line-clamp-2 text-xs leading-relaxed text-[var(--fg-muted)]">
            {club.description}
          </p>
        ) : null}

        <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
          <Badge variant="default" className="num">
            <Calendar aria-hidden="true" className="size-3" />
            {upcomingCount} {upcomingCount === 1 ? 'upcoming event' : 'upcoming events'}
          </Badge>
          {hasVip ? (
            <Badge variant="outline" className="text-[var(--fg)]">
              <Armchair aria-hidden="true" className="size-3 text-[var(--accent-glow)]" />
              VIP tables
            </Badge>
          ) : null}
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-[var(--border)] px-4 py-3">
        <span className="text-xs font-medium text-[var(--fg-muted)]">View calendar &amp; tables</span>
        <Link
          href={targetHref}
          aria-label={`Open ${club.name}`}
          className="inline-flex min-h-[44px] items-center gap-1 rounded-[var(--radius-sm)] px-3 text-sm font-medium text-[var(--fg)] transition-colors hover:bg-[var(--bg-raised)]"
        >
          <span>Explore</span>
          <ArrowUpRight aria-hidden="true" className="size-4 text-[var(--accent-glow)]" />
        </Link>
      </div>
    </Card>
  )
}
