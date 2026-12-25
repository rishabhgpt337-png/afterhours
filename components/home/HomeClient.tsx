'use client'

import { useMemo, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowRight,
  ChevronRight,
  Disc3,
  Lock,
  MapPin,
  SlidersHorizontal,
  Sparkles,
  Ticket,
  UserCheck,
  UserPlus,
} from 'lucide-react'
import type { FeaturedHostCard } from '@/lib/discovery'
import { triggerHaptic } from '@/lib/haptics'
import {
  MUMBAI_AREAS,
  MUSIC_GENRES,
  type ClubCardData,
  type EventCardData,
} from '@/lib/types'
import { cn } from '@/lib/utils'
import { Avatar } from '@/components/ui/avatar'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { useToast } from '@/components/ui/toast'
import { ClubCard } from '@/components/shared/ClubCard'
import { EventCard } from '@/components/shared/EventCard'
import { StickerBadge } from '@/components/shared/FlyerPrimitives'

import { TonightSwipeStack } from './TonightSwipeStack'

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

  const [selectedHood, setSelectedHood] = useState<string>('All Mumbai')
  const [hoodSheetOpen, setHoodSheetOpen] = useState(false)
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(() => new Set(initialFavoriteIds))
  const [hosts, setHosts] = useState<FeaturedHostCard[]>(initialHosts)
  const [followBusy, setFollowBusy] = useState<string | null>(null)

  const hasEvents = Boolean(initialFeatured.length || weekendPicks.length || houseParties.length)
  const nearby = (event: EventCardData) => selectedHood === 'All Mumbai' || event.area === selectedHood
  const weekend = weekendPicks.filter(nearby)
  const parties = houseParties.filter(nearby)
  const genres = MUSIC_GENRES.filter(genre => genreCounts[genre] > 0)

  const visibleEvents = useMemo(() => {
    const merged = [...initialFeatured, ...weekendPicks]
    const seen = new Set<string>()
    const unique = merged.filter((ev) => {
      if (seen.has(ev.id)) return false
      seen.add(ev.id)
      return true
    })
    if (selectedHood === 'All Mumbai') return unique
    return unique.filter((ev) => ev.area === selectedHood)
  }, [initialFeatured, weekendPicks, selectedHood])
  const heroBg = visibleEvents[0]?.cover

  async function handleToggleFavorite(eventId: string, nextValue: boolean) {
    if (!isSignedIn) {
      toast({
        title: 'Sign in to save events',
        variant: 'info',
      })
      router.push('/auth?next=/discover')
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
        title: nextValue ? 'Saved to your shortlist' : 'Removed from saved',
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
    triggerHaptic('tap')
    if (!isSignedIn) {
      router.push('/auth?next=/discover')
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

  return (
    <main className="overflow-x-clip">
      {/* 1. Discovery header */}
      <section className="relative overflow-hidden border-b-2 border-[var(--border-bright)] bg-[var(--bg)]">
        {/* Background full-bleed club photo */}
        {heroBg && <div aria-hidden="true" className="absolute inset-0">
          <Image
            src={heroBg}
            alt=""
            fill
            priority
            sizes="100vw"
            unoptimized={!heroBg.startsWith('/') && !heroBg.includes('images.unsplash.com')}
            className="object-cover opacity-65"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#0A0A0B]/70 via-[#0A0A0B]/80 to-[#0A0A0B]" />
        </div>}

        <div className="relative mx-auto flex max-w-7xl flex-col gap-5 px-4 pt-5 pb-7 sm:px-6 sm:pt-8 sm:pb-10 lg:px-8">
          {hasEvents && <div className="flex flex-wrap items-center justify-between gap-2">
            <Link
              href="/events?date=today"
              onClick={() => triggerHaptic('tap')}
              className="sticker-badge bg-[var(--acid)] px-3 py-1.5 text-xs text-[var(--ink)]"
            >
              <span>Tonight in Mumbai</span>
            </Link>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap')
                setHoodSheetOpen(true)
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-pill)] border-2 border-[var(--border-bright)] bg-[#0A0A0B]/90 px-3.5 font-sans text-xs font-bold tracking-wide text-[var(--fg)] hover:border-[var(--orange)]"
            >
              <MapPin aria-hidden="true" className="size-3.5 text-[var(--orange)]" />
              <span>{selectedHood}</span>
              <ChevronRight aria-hidden="true" className="size-3.5 text-[var(--fg-muted)]" />
            </button>
          </div>}

          <div className="space-y-3">
            <h1 className="font-poster text-5xl sm:text-7xl">
              Mumbai after dark<span className="text-[var(--pink)]">.</span>
            </h1>
            <p className="max-w-xl text-base text-[var(--fg-muted)]">
              {hasEvents ? 'Find club nights, rooftop sets and house parties across the city.'
                : 'No upcoming Mumbai events have been published yet. New listings will appear here.'}
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <Link
              href={hasEvents ? "/events" : "/host"}
              onClick={() => triggerHaptic('tap')}
              className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[var(--radius-card)] border-2 border-[var(--ink)] bg-[var(--orange)] px-5 text-base font-extrabold tracking-wide text-[var(--ink)] transition-transform active:translate-y-[1px]"
            >
              <Ticket aria-hidden="true" className="size-5" />
              <span>{hasEvents ? 'Explore events' : 'Host an event'}</span>
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>

            <Link
              href={hasEvents ? "/events?category=house_party" : "/"}
              onClick={() => triggerHaptic('tap')}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[var(--radius-card)] border-2 border-[var(--border-bright)] bg-[var(--bg-elevated)] px-5 text-sm font-bold tracking-wide text-[var(--fg)] hover:border-[var(--acid)]"
            >
              <span>{hasEvents ? 'House parties' : 'Browse Reels'}</span>
            </Link>
          </div>
        </div>
      </section>

      {hasEvents && !visibleEvents.length && !parties.length && (
        <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-semibold">No picks for {selectedHood}</h2>
          <button className="mt-3 min-h-11 text-[var(--accent)]" onClick={() => setSelectedHood('All Mumbai')}>Show all Mumbai</button>
        </section>
      )}

      {visibleEvents.length > 1 && (
        <section className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
          <h2 className="mb-5 text-3xl font-semibold">Coming up</h2>
          <TonightSwipeStack key={selectedHood} events={visibleEvents.slice(0, 6)}
            favoriteIds={favoriteIds} onToggleFavorite={handleToggleFavorite} />
        </section>
      )}

      {weekend.length > 0 && (
      <section className="border-t border-[var(--line)] py-7">
        <div className="mx-auto mb-4 flex max-w-7xl items-end justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div>
            <p className="font-sans text-xs font-bold tracking-widest text-[var(--orange)]">
              Mumbai
            </p>
            <h2 className="font-poster text-3xl text-[var(--fg)]">This weekend</h2>
          </div>
          <Link
            href="/events?date=weekend"
            className="inline-flex min-h-[44px] items-center gap-1 font-sans text-xs font-bold text-[var(--fg-muted)] hover:text-[var(--acid)]"
          >
            <span>See all</span>
            <ChevronRight aria-hidden="true" className="size-4" />
          </Link>
        </div>

        <div className="rail-fade-wrap mx-auto max-w-7xl">
          <div className="snap-rail">
            {weekend.map((event, idx) => (
              <div key={event.id} className="snap-rail-item w-[300px] sm:w-[330px]">
                <EventCard
                  event={event}
                  tilt={idx % 2 === 0 ? 'a' : 'b'}
                  isFavorited={favoriteIds.has(event.id)}
                  onToggleFavorite={handleToggleFavorite}
                />
              </div>
            ))}
          </div>
        </div>
      </section>
      )}

      {genres.length > 0 && (
      <section className="border-t border-[var(--line)] py-6">
        <div className="mx-auto mb-3 flex max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <h2 className="font-poster text-2xl text-[var(--fg)] sm:text-3xl">Browse by genre</h2>
          <span className="font-sans text-xs text-[var(--fg-muted)]">Swipe →</span>
        </div>

        <div className="rail-fade-wrap mx-auto max-w-7xl">
          <div className="snap-rail">
            {genres.map((genre, i) => {
              const count = genreCounts[genre] ?? 0
              return (
                <Link
                  key={genre}
                  href={`/events?genre=${encodeURIComponent(genre)}`}
                  onClick={() => triggerHaptic('tap')}
                  className={cn(
                    'snap-rail-item flex min-h-[68px] min-w-[144px] flex-col justify-between rounded-[var(--radius-card)] border-2 border-[var(--ink)] p-3 transition-transform active:translate-y-[1px]',
                    i % 2 === 0
                      ? 'bg-[var(--paper)] text-[var(--ink)]'
                      : 'bg-[var(--bg-elevated)] border-[var(--border-bright)] text-[var(--fg)]'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Disc3
                      aria-hidden="true"
                      className={cn(
                        'size-4',
                        i % 2 === 0 ? 'text-[var(--orange)]' : 'text-[var(--acid)]'
                      )}
                    />
                    <span className="num text-xs font-bold opacity-75">{count}</span>
                  </div>
                  <span className="font-poster text-xl tracking-normal">{genre}</span>
                </Link>
              )
            })}
          </div>
        </div>
      </section>
      )}

      {clubs.length > 0 && (
      <section className="py-7">
        <div className="mx-auto mb-4 flex max-w-7xl items-end justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div>
            <p className="font-sans text-xs font-bold tracking-widest text-[var(--acid)]">
              CLUBS &amp; TABLES
            </p>
            <h2 className="font-poster text-3xl text-[var(--fg)]">Verified clubs</h2>
          </div>
          <Link
            href="/clubs"
            className="inline-flex min-h-[44px] items-center gap-1 font-sans text-xs font-bold text-[var(--fg-muted)] hover:text-[var(--orange)]"
          >
            <span>All clubs</span>
            <ChevronRight aria-hidden="true" className="size-4" />
          </Link>
        </div>

        <div className="rail-fade-wrap mx-auto max-w-7xl">
          <div className="snap-rail">
            {clubs.map((club) => (
              <div key={club.id} className="snap-rail-item w-[300px] sm:w-[340px]">
                <ClubCard club={club} />
              </div>
            ))}
          </div>
        </div>
      </section>
      )}

      {parties.length > 0 && (
      <section className="border-t border-[var(--line)] bg-[var(--bg-elevated)]/40 py-7">
        <div className="mx-auto mb-4 flex max-w-7xl items-end justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div>
            <StickerBadge tone="acid" tilt="-1deg" className="mb-1.5">
              <Lock aria-hidden="true" className="size-3" />
              Private addresses stay hidden until booking is confirmed
            </StickerBadge>
            <h2 className="font-poster text-3xl text-[var(--fg)]">House parties</h2>
          </div>
          <Link
            href="/events?category=house_party"
            className="inline-flex min-h-[44px] items-center gap-1 font-sans text-xs font-bold text-[var(--acid)] hover:underline"
          >
            <span>View all</span>
            <ChevronRight aria-hidden="true" className="size-4" />
          </Link>
        </div>

        <div className="rail-fade-wrap mx-auto max-w-7xl">
          <div className="snap-rail">
            {parties.map((event, idx) => (
              <div key={event.id} className="snap-rail-item w-[300px] sm:w-[330px]">
                <EventCard
                  event={event}
                  tilt={idx % 2 === 0 ? 'b' : 'a'}
                  isFavorited={favoriteIds.has(event.id)}
                  onToggleFavorite={handleToggleFavorite}
                />
              </div>
            ))}
          </div>
        </div>
      </section>
      )}

      {/* 9. Curators & Hosts Snap Rail */}
      {hosts.length > 0 ? (
        <section className="border-t border-[var(--line)] py-7">
          <div className="mx-auto mb-4 flex max-w-7xl items-end justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div>
              <p className="font-sans text-xs font-bold tracking-widest text-[var(--orange)]">
                Organizers
              </p>
              <h2 className="font-poster text-3xl text-[var(--fg)]">Mumbai hosts</h2>
            </div>
          </div>

          <div className="rail-fade-wrap mx-auto max-w-7xl">
            <div className="snap-rail">
              {hosts.map((host) => (
                <div
                  key={host.id}
                  className="snap-rail-item flex w-[256px] flex-col justify-between gap-3 rounded-[var(--radius-card)] border-2 border-[var(--border-bright)] bg-[var(--bg-elevated)] p-4"
                >
                  <div className="flex items-center gap-3">
                    <Avatar src={host.avatar} name={host.display_name} size="md" />
                    <div className="min-w-0">
                      <p className="truncate font-bold text-[var(--fg)]">{host.display_name}</p>
                      <p className="num truncate text-xs text-[var(--fg-muted)]">
                        {host.followers_count} followers
                      </p>
                    </div>
                  </div>
                  <p className="line-clamp-2 text-xs leading-relaxed text-[var(--fg-muted)]">
                    {host.bio}
                  </p>
                  <button
                    type="button"
                    disabled={followBusy === host.id}
                    onClick={() => handleToggleFollow(host.id)}
                    className={cn(
                      'inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[var(--radius-card)] border-2 text-xs font-bold transition-colors',
                      host.is_following
                        ? 'border-[var(--acid)] bg-[var(--acid)]/15 text-[var(--acid)]'
                        : 'border-[var(--ink)] bg-[var(--paper)] text-[var(--ink)] hover:bg-[var(--acid)]'
                    )}
                  >
                    {host.is_following ? (
                      <>
                        <UserCheck aria-hidden="true" className="size-4" />
                        <span>Following</span>
                      </>
                    ) : (
                      <>
                        <UserPlus aria-hidden="true" className="size-4" />
                        <span>Follow Host</span>
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {visibleEvents.length > 0 && (
      <section className="mx-auto max-w-7xl border-t border-[var(--line)] px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-sans text-xs font-bold tracking-widest text-[var(--acid)]">
              {selectedHood}
            </p>
            <h2 className="font-poster text-3xl text-[var(--fg)] sm:text-4xl">Upcoming events</h2>
          </div>

          <Link
            href="/events"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-card)] border-2 border-[var(--border-bright)] bg-[var(--bg-elevated)] px-4 font-sans text-xs font-bold text-[var(--fg)] hover:border-[var(--orange)]"
          >
            <SlidersHorizontal aria-hidden="true" className="size-4 text-[var(--orange)]" />
            <span>Filter events</span>
          </Link>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {visibleEvents.map((event, idx) => (
            <EventCard
              key={event.id}
              event={event}
              tilt={idx % 2 === 0 ? 'a' : 'b'}
              isFavorited={favoriteIds.has(event.id)}
              onToggleFavorite={handleToggleFavorite}
            />
          ))}
        </div>

        <div className="mt-8 flex justify-center">
          <Link
            href="/events"
            onClick={() => triggerHaptic('tap')}
            className="inline-flex min-h-[50px] w-full max-w-sm items-center justify-center gap-2 rounded-[var(--radius-card)] border-2 border-[var(--ink)] bg-[var(--acid)] px-6 text-base font-extrabold text-[var(--ink)]"
          >
            <Sparkles aria-hidden="true" className="size-4" />
            <span>Explore all events</span>
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
      </section>
      )}

      {/* Hood Picker Bottom Sheet */}
      <Sheet open={hoodSheetOpen} onOpenChange={setHoodSheetOpen}>
        <SheetContent side="bottom">
          <SheetHeader>
            <SheetTitle>Choose an area</SheetTitle>
            <SheetDescription>
              Choose a neighbourhood to filter upcoming events and house parties.
            </SheetDescription>
          </SheetHeader>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {['All Mumbai', ...MUMBAI_AREAS].map((hood) => {
              const active = selectedHood === hood
              return (
                <button
                  key={hood}
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap')
                    setSelectedHood(hood)
                    setHoodSheetOpen(false)
                  }}
                  className={cn(
                    'flex min-h-[48px] items-center justify-between rounded-[var(--radius-card)] border px-3 text-left text-sm font-bold',
                    active
                      ? 'border-[var(--ink)] bg-[var(--orange)] text-[var(--ink)]'
                      : 'border-[var(--border-bright)] bg-[var(--bg)] text-[var(--fg)]'
                  )}
                >
                  <span className="truncate">{hood}</span>
                  {active ? <MapPin aria-hidden="true" className="size-4 shrink-0" /> : null}
                </button>
              )
            })}
          </div>
        </SheetContent>
      </Sheet>
    </main>
  )
}
