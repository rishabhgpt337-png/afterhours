'use client'

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Calendar,
  Compass,
  Disc3,
  Lock,
  MapPin,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react'
import type { FeaturedHostCard } from '@/lib/discovery'
import {
  EVENT_CATEGORY_LABELS,
  MUMBAI_AREAS,
  MUSIC_GENRES,
  formatISTDate,
  money,
  type ClubCardData,
  type EventCardData,
} from '@/lib/types'
import { cn } from '@/lib/utils'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { EventCard } from '@/components/shared/EventCard'
import { ClubCard } from '@/components/shared/ClubCard'

interface HomeClientProps {
  initialFeatured: EventCardData[]
  houseParties: EventCardData[]
  weekendPicks: EventCardData[]
  clubs: ClubCardData[]
  hosts: FeaturedHostCard[]
  genreCounts: Record<string, number>
  initialFavoriteIds: string[]
  isSignedIn: boolean
}

const QUICK_WINDOWS = [
  { key: 'all', label: 'Upcoming' },
  { key: 'today', label: 'Tonight' },
  { key: 'weekend', label: 'This Weekend' },
] as const

export function HomeClient({
  initialFeatured,
  houseParties,
  weekendPicks,
  clubs,
  hosts: initialHosts,
  genreCounts,
  initialFavoriteIds,
  isSignedIn,
}: HomeClientProps) {
  const router = useRouter()
  const { toast } = useToast()

  const [heroArea, setHeroArea] = useState<string>('All Mumbai')
  const [activeWindow, setActiveWindow] = useState<'all' | 'today' | 'weekend'>('all')
  const [activeAreaChip, setActiveAreaChip] = useState<string>('all')
  const [railEvents, setRailEvents] = useState<EventCardData[]>(initialFeatured)
  const [loadingRail, setLoadingRail] = useState(false)
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(() => new Set(initialFavoriteIds))
  const [hosts, setHosts] = useState<FeaturedHostCard[]>(initialHosts)
  const [followBusy, setFollowBusy] = useState<string | null>(null)

  const heroSpotlight = initialFeatured[0] ?? weekendPicks[0] ?? null
  const totalOpenSpots = railEvents.reduce((sum, e) => sum + (e.remaining_spots || 0), 0)

  async function applyQuickFilter(nextWindow: 'all' | 'today' | 'weekend', nextArea: string) {
    setActiveWindow(nextWindow)
    setActiveAreaChip(nextArea)
    setLoadingRail(true)
    try {
      const qs = new URLSearchParams({ limit: '8', sort: 'soonest', includePrivate: 'false' })
      if (nextWindow !== 'all') qs.set('date', nextWindow)
      if (nextArea !== 'all') qs.set('area', nextArea)
      const res = await fetch(`/api/events?${qs.toString()}`)
      if (res.ok) {
        const data = (await res.json()) as { events: EventCardData[] }
        setRailEvents(data.events)
      }
    } catch {
      toast({
        title: 'Could not refresh tonight’s lineup',
        description: 'Showing cached Mumbai schedule.',
        variant: 'warning',
      })
    } finally {
      setLoadingRail(false)
    }
  }

  async function handleToggleFavorite(eventId: string, nextValue: boolean) {
    if (!isSignedIn) {
      toast({
        title: 'Sign in to save events',
        description: 'Redirecting to sign in.',
        variant: 'info',
      })
      router.push('/auth?next=/')
      return
    }

    setFavoriteIds((prev) => {
      const next = new Set(prev)
      if (nextValue) next.add(eventId)
      else next.delete(eventId)
      return next
    })

    try {
      const res = await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'toggle-favorite', eventId, enabled: nextValue }),
      })
      if (!res.ok) throw new Error('Favorite request failed')
      toast({
        title: nextValue ? 'Saved to your shortlist' : 'Removed from saved events',
        variant: 'success',
      })
    } catch {
      setFavoriteIds((prev) => {
        const next = new Set(prev)
        if (nextValue) next.delete(eventId)
        else next.add(eventId)
        return next
      })
      toast({ title: 'Could not update saved event', variant: 'destructive' })
    }
  }

  async function handleToggleFollow(hostId: string) {
    if (!isSignedIn) {
      router.push('/auth?next=/')
      return
    }
    const target = hosts.find((h) => h.id === hostId)
    if (!target) return
    const nextFollowing = !target.is_following

    setFollowBusy(hostId)
    setHosts((prev) =>
      prev.map((h) =>
        h.id === hostId
          ? {
              ...h,
              is_following: nextFollowing,
              followers_count: Math.max(0, h.followers_count + (nextFollowing ? 1 : -1)),
            }
          : h
      )
    )

    try {
      const res = await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'toggle-follow',
          targetProfileId: hostId,
          enabled: nextFollowing,
        }),
      })
      if (!res.ok) throw new Error('Follow failed')
      toast({
        title: nextFollowing ? `Following ${target.display_name}` : `Unfollowed ${target.display_name}`,
        variant: 'success',
      })
    } catch {
      setHosts((prev) =>
        prev.map((h) =>
          h.id === hostId
            ? {
                ...h,
                is_following: target.is_following,
                followers_count: target.followers_count,
              }
            : h
        )
      )
      toast({ title: 'Could not update follow status', variant: 'destructive' })
    } finally {
      setFollowBusy(null)
    }
  }

  function handleHeroExplore() {
    const params = new URLSearchParams()
    if (heroArea && heroArea !== 'All Mumbai') params.set('area', heroArea)
    const qs = params.toString()
    router.push(qs ? `/events?${qs}` : '/events')
  }

  const primarySpotlight = railEvents[0] ?? heroSpotlight
  const secondaryRail = railEvents.slice(1, 5)

  return (
    <main className="overflow-x-hidden">
      {/* 1. Full-bleed Hero */}
      <section className="relative min-h-[78vh] border-b border-[var(--border)] bg-[var(--bg)]">
        <div className="absolute inset-0 overflow-hidden">
          <Image
            src={
              heroSpotlight?.cover ||
              'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1400&q=80'
            }
            alt={heroSpotlight?.title || 'Mumbai late-night club floor'}
            fill
            priority
            sizes="100vw"
            className="object-cover object-center opacity-50"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[var(--bg)] via-[oklch(0.08_0_0/0.72)] to-[oklch(0.08_0_0/0.42)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 right-0 h-[420px] w-[520px] rounded-full bg-[radial-gradient(circle,oklch(0.62_0.28_295/0.22)_0%,transparent_70%)]"
          />
        </div>

        <div className="relative mx-auto flex min-h-[78vh] max-w-7xl flex-col justify-end px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <div className="max-w-3xl space-y-6 ah-enter">
            <h1 className="font-display text-4xl font-bold leading-[0.98] tracking-[-0.03em] text-[var(--fg)] sm:text-6xl lg:text-7xl">
              Mumbai after midnight.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-[var(--fg-muted)] sm:text-lg">
              Every party, every VIP table, every vetted house room — one verified QR pass across
              Bandra, Worli, Juhu, and Lower Parel.
            </p>

            {/* Hero Area Selector + CTAs */}
            <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center">
              <div className="relative flex min-h-[48px] items-center rounded-[var(--radius-md)] border border-[var(--border-bright)] bg-[oklch(0.12_0_0/0.92)] px-3.5 sm:w-56">
                <MapPin aria-hidden="true" className="mr-2 size-4 shrink-0 text-[var(--accent-glow)]" />
                <select
                  aria-label="Choose Mumbai area"
                  value={heroArea}
                  onChange={(e) => setHeroArea(e.target.value)}
                  className="w-full appearance-none bg-transparent py-2 pr-4 text-sm font-medium text-[var(--fg)] focus:outline-none"
                >
                  <option value="All Mumbai">All Mumbai</option>
                  {MUMBAI_AREAS.map((area) => (
                    <option key={area} value={area}>
                      {area}
                    </option>
                  ))}
                </select>
              </div>

              <Button
                variant="primary"
                size="lg"
                onClick={handleHeroExplore}
                className="shadow-[var(--glow-sm)]"
              >
                <span>Explore tonight</span>
                <ArrowRight aria-hidden="true" className="size-4" />
              </Button>

              <Link
                href="/host"
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-bright)] bg-[oklch(0.12_0_0/0.82)] px-5 text-sm font-medium text-[var(--fg)] transition-colors hover:border-[var(--fg-muted)] hover:bg-[var(--bg-raised)]"
              >
                List your event
              </Link>
            </div>
          </div>

          {/* Live Mumbai capacity ticker strip */}
          {heroSpotlight ? (
            <div className="mt-10 grid gap-4 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[oklch(0.12_0_0/0.9)] p-4 sm:grid-cols-[1fr_auto] sm:items-center sm:p-5">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                <div className="flex items-center gap-2 text-xs font-medium text-[var(--fg-muted)]">
                  <Sparkles aria-hidden="true" className="size-4 text-[var(--accent-glow)]" />
                  <span>Next flagship room</span>
                </div>
                <Link
                  href={`/events/${heroSpotlight.slug}`}
                  className="font-display text-base font-semibold text-[var(--fg)] hover:text-[var(--accent-glow)]"
                >
                  {heroSpotlight.title}
                </Link>
                <span className="num font-mono text-xs text-[var(--fg-muted)]">
                  {formatISTDate(heroSpotlight.starts_at)} · {heroSpotlight.area}
                </span>
              </div>
              <div className="flex items-center gap-4">
                <span className="num font-mono text-xs text-[var(--fg)]">
                  {totalOpenSpots.toLocaleString('en-IN')} live spots open
                </span>
                <Link
                  href={`/events/${heroSpotlight.slug}`}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--bg-raised)] px-3.5 text-xs font-medium text-[var(--fg)] transition-colors hover:bg-[var(--accent)]"
                >
                  <span>View pass</span>
                  <ArrowUpRight aria-hidden="true" className="size-3.5" />
                </Link>
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {/* 2. Featured Events Spotlight + Interactive Quick-Filter Bar */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-5 border-b border-[var(--border)] pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-1.5">
            <h2 className="font-display text-2xl font-bold text-[var(--fg)] sm:text-3xl">
              On the calendar
            </h2>
            <p className="text-sm text-[var(--fg-muted)]">
              Filter tonight, the weekend, or a specific Mumbai neighbourhood in real time.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {QUICK_WINDOWS.map((win) => {
              const selected = activeWindow === win.key
              return (
                <button
                  key={win.key}
                  type="button"
                  onClick={() => applyQuickFilter(win.key, activeAreaChip)}
                  aria-pressed={selected}
                  className={cn(
                    'min-h-[44px] rounded-[var(--radius-full)] border px-4 text-xs font-medium transition-colors',
                    selected
                      ? 'border-[var(--accent)] bg-[oklch(0.50_0.27_295)] text-[var(--fg)]'
                      : 'border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--fg-muted)] hover:border-[var(--border-bright)] hover:text-[var(--fg)]'
                  )}
                >
                  {win.label}
                </button>
              )
            })}

            <select
              aria-label="Filter spotlight by area"
              value={activeAreaChip}
              onChange={(e) => applyQuickFilter(activeWindow, e.target.value)}
              className="min-h-[44px] rounded-[var(--radius-full)] border border-[var(--border)] bg-[var(--bg-elevated)] px-4 text-xs font-medium text-[var(--fg)] hover:border-[var(--border-bright)]"
            >
              <option value="all">All neighbourhoods</option>
              {MUMBAI_AREAS.map((area) => (
                <option key={area} value={area}>
                  {area}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loadingRail ? (
          <div className="mt-8 grid gap-6 lg:grid-cols-12">
            <div className="h-[420px] rounded-[var(--radius-lg)] bg-[var(--bg-elevated)] lg:col-span-6" />
            <div className="grid gap-4 lg:col-span-6">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-32 rounded-[var(--radius-lg)] bg-[var(--bg-elevated)]"
                />
              ))}
            </div>
          </div>
        ) : primarySpotlight ? (
          <div className="mt-8 grid gap-6 lg:grid-cols-12">
            {/* Large Asymmetric Spotlight */}
            <article className="group relative flex flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--bg-elevated)] lg:col-span-6">
              <Link
                href={`/events/${primarySpotlight.slug}`}
                className="relative block aspect-[16/10] w-full overflow-hidden bg-[var(--bg-raised)] lg:aspect-auto lg:min-h-[320px] lg:flex-1"
              >
                <Image
                  src={primarySpotlight.cover}
                  alt={primarySpotlight.title}
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[oklch(0.08_0_0/0.88)] via-transparent to-[oklch(0.08_0_0/0.3)]"
                />
                <div className="absolute top-4 left-4 flex flex-wrap gap-2">
                  <Badge variant="accent" className="bg-[oklch(0.10_0_0/0.88)]">
                    {EVENT_CATEGORY_LABELS[primarySpotlight.category] || 'Featured'}
                  </Badge>
                  {primarySpotlight.music_genres.slice(0, 2).map((genre) => (
                    <Badge
                      key={genre}
                      variant="outline"
                      className="border-[oklch(1_0_0/0.2)] bg-[oklch(0.10_0_0/0.85)] text-[var(--fg)]"
                    >
                      {genre}
                    </Badge>
                  ))}
                </div>
              </Link>

              <div className="flex flex-col gap-4 p-6">
                <div className="space-y-2">
                  <p className="num font-mono text-xs text-[var(--accent-glow)]">
                    {formatISTDate(primarySpotlight.starts_at)}
                  </p>
                  <Link href={`/events/${primarySpotlight.slug}`}>
                    <h3 className="font-display text-2xl font-bold leading-tight text-[var(--fg)] group-hover:text-[var(--accent-glow)]">
                      {primarySpotlight.title}
                    </h3>
                  </Link>
                  <p className="line-clamp-2 text-sm text-[var(--fg-muted)]">
                    {primarySpotlight.description}
                  </p>
                </div>

                <div className="mt-auto flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border)] pt-4">
                  <div className="space-y-0.5">
                    <p className="flex items-center gap-1.5 text-sm text-[var(--fg)]">
                      <MapPin aria-hidden="true" className="size-4 text-[var(--fg-muted)]" />
                      <span>
                        {primarySpotlight.venue_name} · {primarySpotlight.area}
                      </span>
                    </p>
                    <p className="num font-mono text-xs text-[var(--fg-muted)]">
                      {primarySpotlight.remaining_spots} spots left · Entry from{' '}
                      <span className="text-[var(--fg)]">
                        {money(primarySpotlight.min_price_paise)}
                      </span>
                    </p>
                  </div>

                  <Link
                    href={`/events/${primarySpotlight.slug}`}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-sm)] bg-[oklch(0.50_0.27_295)] px-5 text-sm font-medium text-[var(--fg)] transition-colors hover:bg-[var(--accent)]"
                  >
                    <span>Book pass</span>
                    <ArrowUpRight aria-hidden="true" className="size-4" />
                  </Link>
                </div>
              </div>
            </article>

            {/* Stacked Editorial Feed */}
            <div className="flex flex-col gap-4 lg:col-span-6">
              {secondaryRail.map((event) => (
                <article
                  key={event.id}
                  className="group flex flex-col gap-4 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--bg-elevated)] p-3.5 transition-colors hover:border-[var(--border-bright)] sm:flex-row sm:items-center"
                >
                  <Link
                    href={`/events/${event.slug}`}
                    className="relative aspect-[16/10] w-full shrink-0 overflow-hidden rounded-[var(--radius-md)] bg-[var(--bg-raised)] sm:aspect-[4/3] sm:w-44"
                  >
                    <Image
                      src={event.cover}
                      alt={event.title}
                      fill
                      sizes="(max-width: 640px) 100vw, 176px"
                      className="object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                    />
                  </Link>

                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="num font-mono text-xs text-[var(--accent-glow)]">
                        {formatISTDate(event.starts_at, { short: true })}
                      </span>
                      <Badge variant="default" className="text-[11px]">
                        {event.music_genres[0] || EVENT_CATEGORY_LABELS[event.category]}
                      </Badge>
                    </div>

                    <Link href={`/events/${event.slug}`}>
                      <h3 className="line-clamp-1 font-display text-lg font-semibold text-[var(--fg)] group-hover:text-[var(--accent-glow)]">
                        {event.title}
                      </h3>
                    </Link>

                    <p className="flex items-center gap-1.5 text-xs text-[var(--fg-muted)]">
                      <MapPin aria-hidden="true" className="size-3.5 shrink-0" />
                      <span className="truncate">
                        {event.is_private
                          ? `Private location · ${event.area}`
                          : `${event.venue_name} · ${event.area}`}
                      </span>
                    </p>

                    <div className="mt-1 flex items-center justify-between gap-2 pt-1">
                      <span className="num font-mono text-sm font-semibold text-[var(--fg)]">
                        {money(event.min_price_paise)}
                      </span>
                      <Link
                        href={`/events/${event.slug}`}
                        className="inline-flex min-h-[36px] items-center gap-1 text-xs font-medium text-[var(--fg)] hover:text-[var(--accent-glow)]"
                      >
                        <span>Tickets</span>
                        <ArrowRight aria-hidden="true" className="size-3.5" />
                      </Link>
                    </div>
                  </div>
                </article>
              ))}

              <Link
                href="/events"
                className="mt-auto inline-flex min-h-[48px] items-center justify-between rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)] px-5 text-sm font-medium text-[var(--fg)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--bg-raised)]"
              >
                <span>Browse all Mumbai events</span>
                <ArrowRight aria-hidden="true" className="size-4 text-[var(--accent-glow)]" />
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-8 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--bg-elevated)] p-10 text-center">
            <p className="font-display text-lg font-semibold text-[var(--fg)]">
              No public events match that filter tonight.
            </p>
            <p className="mt-1 text-sm text-[var(--fg-muted)]">
              Try switching back to Upcoming or All neighbourhoods.
            </p>
            <Button
              variant="outline"
              className="mt-4"
              onClick={() => applyQuickFilter('all', 'all')}
            >
              Reset quick filter
            </Button>
          </div>
        )}
      </section>

      {/* 3. Music Genres Quick-Jump Rail */}
      <section className="border-y border-[var(--border)] bg-[var(--bg-elevated)]">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <Disc3 aria-hidden="true" className="size-5 text-[var(--accent-glow)]" />
              <h2 className="font-display text-xl font-bold text-[var(--fg)] sm:text-2xl">
                Sound by genre
              </h2>
            </div>
            <Link
              href="/events"
              className="text-xs font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]"
            >
              Full calendar
            </Link>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            {MUSIC_GENRES.map((genre) => {
              const count = genreCounts[genre] ?? 0
              return (
                <Link
                  key={genre}
                  href={`/events?genre=${encodeURIComponent(genre)}`}
                  className="group flex min-h-[76px] flex-col justify-between rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] p-3.5 transition-colors hover:border-[var(--accent)] hover:bg-[var(--bg-raised)]"
                >
                  <span className="font-display text-sm font-semibold text-[var(--fg)] group-hover:text-[var(--accent-glow)]">
                    {genre}
                  </span>
                  <span className="num font-mono text-xs text-[var(--fg-muted)]">
                    {count} {count === 1 ? 'night' : 'nights'}
                  </span>
                </Link>
              )
            })}
          </div>
        </div>
      </section>

      {/* 4. Popular Mumbai Clubs */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h2 className="font-display text-2xl font-bold text-[var(--fg)] sm:text-3xl">
              Verified Mumbai clubs
            </h2>
            <p className="text-sm text-[var(--fg-muted)]">
              Direct door passes and VIP table deposits across Andheri, Worli, Juhu, Bandra, and
              Lower Parel.
            </p>
          </div>
          <Link
            href="/clubs"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-[var(--accent-glow)] hover:underline"
          >
            <span>All Mumbai clubs</span>
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </div>

        <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {clubs.slice(0, 6).map((club) => (
            <ClubCard key={club.id} club={club} href={`/clubs/${club.slug}`} />
          ))}
        </div>
      </section>

      {/* 5. House Parties & Private Invites (Area-only privacy guarantee) */}
      <section className="border-y border-[var(--border)] bg-[var(--bg-elevated)]">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
            <div className="space-y-2 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-[var(--radius-full)] border border-[var(--border-bright)] bg-[var(--bg)] px-3 py-1 text-xs font-medium text-[var(--fg)]">
                <Lock aria-hidden="true" className="size-3.5 text-[var(--accent-glow)]" />
                <span>Vetted rooms · Exact address withheld until approved</span>
              </div>
              <h2 className="font-display text-2xl font-bold text-[var(--fg)] sm:text-3xl">
                House parties &amp; private invites
              </h2>
              <p className="max-w-2xl text-sm text-[var(--fg-muted)]">
                Penthouse vinyl sessions in Pali Hill, Colaba art lofts, and Juhu garden villas.
                Public listings show neighbourhood only; street address unlocks in your QR pass
                after host approval.
              </p>
            </div>
            <div className="flex lg:col-span-5 lg:justify-end">
              <Link
                href="/events?category=house_party"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-bright)] bg-[var(--bg)] px-4 text-sm font-medium text-[var(--fg)] transition-colors hover:border-[var(--accent)]"
              >
                <span>See all house parties</span>
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </div>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {houseParties.slice(0, 3).map((event) => (
              <EventCard
                key={event.id}
                event={event}
                href={`/events/${event.slug}`}
                isFavorited={favoriteIds.has(event.id)}
                onToggleFavorite={handleToggleFavorite}
              />
            ))}
          </div>
        </div>
      </section>

      {/* 6. Weekend & Rooftop Picks (Compact table-like editorial list) */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-2xl font-bold text-[var(--fg)] sm:text-3xl">
              Weekend &amp; rooftop picks
            </h2>
            <p className="text-sm text-[var(--fg-muted)]">
              Fast-moving Fridays, sunset decks, and Sunday sessions across town.
            </p>
          </div>
          <Link
            href="/events?date=weekend"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-[var(--accent-glow)] hover:underline"
          >
            <span>Open weekend filter</span>
            <Compass aria-hidden="true" className="size-4" />
          </Link>
        </div>

        <div className="mt-6 divide-y divide-[var(--border)] overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--bg-elevated)]">
          {weekendPicks.slice(0, 5).map((event) => (
            <div
              key={event.id}
              className="grid gap-4 p-4 transition-colors hover:bg-[var(--bg-raised)] md:grid-cols-[180px_1fr_auto_auto] md:items-center"
            >
              <div className="flex items-center gap-2 font-mono text-xs text-[var(--accent-glow)]">
                <Calendar aria-hidden="true" className="size-3.5 shrink-0" />
                <span className="num">{formatISTDate(event.starts_at, { short: true })}</span>
              </div>

              <div className="min-w-0">
                <Link
                  href={`/events/${event.slug}`}
                  className="font-display text-base font-semibold text-[var(--fg)] hover:text-[var(--accent-glow)]"
                >
                  {event.title}
                </Link>
                <p className="mt-0.5 truncate text-xs text-[var(--fg-muted)]">
                  {event.is_private ? `Private · ${event.area}` : `${event.venue_name} · ${event.area}`}
                  {event.music_genres.length > 0 ? ` · ${event.music_genres.join(', ')}` : ''}
                </p>
              </div>

              <div className="flex items-center gap-3 md:justify-end">
                <span className="num flex items-center gap-1 text-xs text-[var(--fg-muted)]">
                  <Users aria-hidden="true" className="size-3.5" />
                  {event.remaining_spots} left
                </span>
                <span className="num font-mono text-sm font-semibold text-[var(--fg)]">
                  {money(event.min_price_paise)}
                </span>
              </div>

              <div className="flex md:justify-end">
                <Link
                  href={`/events/${event.slug}`}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-bright)] bg-[var(--bg)] px-4 text-xs font-medium text-[var(--fg)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent)]"
                >
                  <span>{event.approval_required ? 'Request' : 'Get pass'}</span>
                  <ArrowUpRight aria-hidden="true" className="size-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 7. Featured Organizers & Hosts */}
      <section className="border-t border-[var(--border)] bg-[var(--bg-elevated)]">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="space-y-1.5">
            <h2 className="font-display text-2xl font-bold text-[var(--fg)] sm:text-3xl">
              Curators &amp; verified hosts
            </h2>
            <p className="text-sm text-[var(--fg-muted)]">
              Follow Mumbai promoters, house hosts, and venue directors for early drops.
            </p>
          </div>

          <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {hosts.map((host) => (
              <div
                key={host.id}
                className="flex flex-col justify-between gap-4 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--bg)] p-5"
              >
                <div className="flex items-start gap-3.5">
                  <Avatar src={host.avatar} name={host.display_name} size="lg" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <h3 className="truncate font-display text-base font-semibold text-[var(--fg)]">
                        {host.display_name}
                      </h3>
                      {host.is_verified ? (
                        <BadgeCheck
                          aria-label="Verified host"
                          className="size-4 shrink-0 text-[var(--info)]"
                        />
                      ) : null}
                    </div>
                    {host.instagram ? (
                      <p className="font-mono text-xs text-[var(--fg-muted)]">{host.instagram}</p>
                    ) : null}
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[var(--fg-muted)]">
                      {host.bio || 'Curating verified Mumbai nights.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-[var(--border)] pt-3">
                  <div className="num font-mono text-xs text-[var(--fg-muted)]">
                    <span>{host.events_count} events</span>
                    <span className="mx-2">·</span>
                    <span>{host.followers_count} followers</span>
                  </div>

                  <Button
                    size="sm"
                    variant={host.is_following ? 'outline' : 'inverted'}
                    loading={followBusy === host.id}
                    onClick={() => handleToggleFollow(host.id)}
                  >
                    {host.is_following ? (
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
            ))}
          </div>
        </div>
      </section>

      {/* 8. Promoter & Venue Partner CTA Band */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-[var(--radius-xl)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] p-8 sm:p-12">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -right-20 h-72 w-72 rounded-full bg-[radial-gradient(circle,oklch(0.62_0.28_295/0.22)_0%,transparent_70%)]"
          />
          <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl space-y-3">
              <h2 className="font-display text-3xl font-bold leading-tight text-[var(--fg)] sm:text-4xl">
                Fill the room. Keep the door moving.
              </h2>
              <p className="text-sm leading-relaxed text-[var(--fg-muted)] sm:text-base">
                Launch ticket tiers, approve house-party guestlists, assign door scanners with
                offline QR check-in, and settle Razorpay Route payouts cleanly.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                href="/host"
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[oklch(0.50_0.27_295)] px-6 text-sm font-medium text-[var(--fg)] transition-colors hover:bg-[var(--accent)]"
              >
                <span>Host an event</span>
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
              <Link
                href="/club/onboarding"
                className="inline-flex min-h-[48px] items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-bright)] bg-[var(--bg)] px-6 text-sm font-medium text-[var(--fg)] transition-colors hover:border-[var(--fg-muted)]"
              >
                Onboard your club
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}
