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
import { getPhotoFallback, StickerBadge } from '@/components/shared/FlyerPrimitives'
import { MarqueeTicker } from '@/components/shared/MarqueeTicker'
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

  const heroLead = initialFeatured[0] ?? weekendPicks[0] ?? null
  const heroBg = heroLead?.cover || getPhotoFallback(heroLead?.id || 'mumbai')

  const visibleFlyers = useMemo(() => {
    const merged = [...initialFeatured, ...weekendPicks]
    const seen = new Set<string>()
    const unique = merged.filter((ev) => {
      if (seen.has(ev.id)) return false
      seen.add(ev.id)
      return true
    })
    if (selectedHood === 'All Mumbai') return unique
    const filtered = unique.filter((ev) => ev.area === selectedHood)
    return filtered.length > 0 ? filtered : unique
  }, [initialFeatured, weekendPicks, selectedHood])

  const tonightCount = initialFeatured.length

  async function handleToggleFavorite(eventId: string, nextValue: boolean) {
    if (!isSignedIn) {
      toast({
        title: 'Sign in to save flyers',
        description: 'Takes 5 seconds with one-tap demo or OTP.',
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
      toast({ title: 'Could not update saved flyer', variant: 'destructive' })
    }
  }

  async function handleToggleFollow(hostId: string) {
    triggerHaptic('tap')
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

  return (
    <main className="overflow-x-clip">
      {/* 1. Full-Bleed Risograph Glitch Hero (390px first!) */}
      <section className="relative overflow-hidden border-b-2 border-[var(--border-bright)] bg-[var(--bg)]">
        {/* Background full-bleed club photo with halftone contrast */}
        <div aria-hidden="true" className="absolute inset-0">
          <Image
            src={heroBg}
            alt=""
            fill
            priority
            sizes="100vw"
            unoptimized={!heroBg.startsWith('/') && !heroBg.includes('images.unsplash.com')}
            className="object-cover opacity-35 grayscale contrast-125"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#0A0A0B]/70 via-[#0A0A0B]/80 to-[#0A0A0B]" />
        </div>

        <div className="relative mx-auto flex max-w-7xl flex-col gap-5 px-4 pt-5 pb-7 sm:px-6 sm:pt-8 sm:pb-10 lg:px-8">
          {/* Top signal row: "N events tonight" pill + Location chip -> bottom sheet */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link
              href="/events?date=today"
              onClick={() => triggerHaptic('tap')}
              className="sticker-badge bg-[var(--acid)] px-3 py-1.5 text-xs text-[var(--ink)] -rotate-1"
            >
              <span className="size-2 rounded-full bg-[var(--orange)]" />
              <span>{tonightCount} EVENTS TONIGHT</span>
            </Link>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap')
                setHoodSheetOpen(true)
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-pill)] border-2 border-[var(--border-bright)] bg-[#0A0A0B]/90 px-3.5 font-mono text-xs font-bold tracking-wide text-[var(--fg)] uppercase hover:border-[var(--orange)]"
            >
              <MapPin aria-hidden="true" className="size-3.5 text-[var(--orange)]" />
              <span>{selectedHood}</span>
              <ChevronRight aria-hidden="true" className="size-3.5 text-[var(--fg-muted)]" />
            </button>
          </div>

          {/* Oversized Condensed Poster + Hero Title */}
          <div className="space-y-3">
            <p className="inline-flex items-center gap-1.5 font-sans text-2xl font-bold tracking-[-0.04em] text-[#F7F5F0] lowercase sm:text-3xl">
              <span>dwn2night</span>
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                fill="currentColor"
                className="-mt-2 -ml-1 size-3.5 text-[#F7F5F0]"
              >
                <path d="M8 0.5L9.4 6.6L15.5 8L9.4 9.4L8 15.5L6.6 9.4L0.5 8L6.6 6.6L8 0.5Z" />
              </svg>
              <span className="font-mono text-lg font-semibold tracking-normal text-[var(--orange)] sm:text-xl">
                // bom
              </span>
            </p>
            <h1
              style={{ fontSize: 'clamp(2.6rem, 11vw, 5rem)' }}
              className="font-poster text-[var(--fg)]"
            >
              MUMBAI AFTER DARK.
              <span className="block text-[var(--acid)]">NO COVER DRAMA.</span>
            </h1>
            <p className="max-w-xl text-base leading-snug text-[var(--fg-muted)]">
              Warehouse techno, Bandra rooftop sundowners, VIP bottle tables &amp; vetted Pali Hill
              house parties. Instant QR passes in IST.
            </p>
          </div>

          {/* Thumb-zone Primary Actions */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <Link
              href="/events"
              onClick={() => triggerHaptic('tap')}
              className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[var(--radius-card)] border-2 border-[var(--ink)] bg-[var(--orange)] px-5 text-base font-extrabold tracking-wide text-[var(--ink)] uppercase shadow-[5px_5px_0_#000] transition-transform active:translate-y-[1px]"
            >
              <Ticket aria-hidden="true" className="size-5" />
              <span>Browse Tonight&apos;s Flyers</span>
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>

            <Link
              href="/events?category=house_party"
              onClick={() => triggerHaptic('tap')}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[var(--radius-card)] border-2 border-[var(--border-bright)] bg-[var(--bg-elevated)] px-5 text-sm font-bold tracking-wide text-[var(--fg)] uppercase hover:border-[var(--acid)]"
            >
              <Lock aria-hidden="true" className="size-4 text-[var(--acid)]" />
              <span>Vetted House Parties</span>
            </Link>
          </div>
        </div>
      </section>

      {/* 2. Marquee Ticker */}
      <MarqueeTicker tone="acid" />

      {/* 3. Swipeable "Tonight Near You" Card Stack */}
      <section className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
        <div className="mb-5 flex items-end justify-between gap-3">
          <div>
            <StickerBadge tone="orange" tilt="-1.5deg" className="mb-2">
              SWIPE STACK
            </StickerBadge>
            <h2 className="font-poster text-3xl text-[var(--fg)] sm:text-4xl">
              TONIGHT NEAR YOU
            </h2>
          </div>
          <Link
            href="/events?date=today"
            className="inline-flex min-h-[44px] items-center gap-1 font-mono text-xs font-bold text-[var(--acid)] uppercase hover:underline"
          >
            <span>All</span>
            <ChevronRight aria-hidden="true" className="size-4" />
          </Link>
        </div>

        <TonightSwipeStack
          events={visibleFlyers.slice(0, 6)}
          favoriteIds={favoriteIds}
          onToggleFavorite={handleToggleFavorite}
        />
      </section>

      {/* 4. Snap Rail: Weekend Picks */}
      <section className="border-t border-[var(--line)] py-7">
        <div className="mx-auto mb-4 flex max-w-7xl items-end justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div>
            <p className="font-mono text-xs font-bold tracking-widest text-[var(--orange)] uppercase">
              FRI – SUN // IST
            </p>
            <h2 className="font-poster text-3xl text-[var(--fg)]">WEEKEND DROP</h2>
          </div>
          <Link
            href="/events?date=weekend"
            className="inline-flex min-h-[44px] items-center gap-1 font-mono text-xs font-bold text-[var(--fg-muted)] uppercase hover:text-[var(--acid)]"
          >
            <span>See all</span>
            <ChevronRight aria-hidden="true" className="size-4" />
          </Link>
        </div>

        <div className="rail-fade-wrap mx-auto max-w-7xl">
          <div className="snap-rail">
            {weekendPicks.map((event, idx) => (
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

      {/* 5. Snap Rail: Genre Stamps */}
      <section className="border-t border-[var(--line)] py-6">
        <div className="mx-auto mb-3 flex max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <h2 className="font-poster text-2xl text-[var(--fg)] sm:text-3xl">PICK YOUR SOUND</h2>
          <span className="font-mono text-xs text-[var(--fg-muted)] uppercase">Swipe →</span>
        </div>

        <div className="rail-fade-wrap mx-auto max-w-7xl">
          <div className="snap-rail">
            {MUSIC_GENRES.map((genre, i) => {
              const count = genreCounts[genre] ?? 0
              return (
                <Link
                  key={genre}
                  href={`/events?genre=${encodeURIComponent(genre)}`}
                  onClick={() => triggerHaptic('tap')}
                  className={cn(
                    'snap-rail-item flex min-h-[68px] min-w-[144px] flex-col justify-between rounded-[var(--radius-card)] border-2 border-[var(--ink)] p-3 shadow-[4px_4px_0_#000] transition-transform active:translate-y-[1px]',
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

      {/* 6. Marquee Divider */}
      <MarqueeTicker
        tone="orange"
        items={[
          'VERIFIED MUMBAI ROOMS',
          'VIP BOTTLE TABLES',
          'PRIVATE ADDRESS LOCKED',
          'ZERO SCALPERS',
          'INSTANT QR DOOR PASS',
        ]}
      />

      {/* 7. Snap Rail: Mumbai Clubs */}
      <section className="py-7">
        <div className="mx-auto mb-4 flex max-w-7xl items-end justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div>
            <p className="font-mono text-xs font-bold tracking-widest text-[var(--acid)] uppercase">
              CLUBS &amp; TABLES
            </p>
            <h2 className="font-poster text-3xl text-[var(--fg)]">VERIFIED ROOMS</h2>
          </div>
          <Link
            href="/clubs"
            className="inline-flex min-h-[44px] items-center gap-1 font-mono text-xs font-bold text-[var(--fg-muted)] uppercase hover:text-[var(--orange)]"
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

      {/* 8. Snap Rail: Vetted House Parties (Private Address Masked) */}
      <section className="border-t border-[var(--line)] bg-[var(--bg-elevated)]/40 py-7">
        <div className="mx-auto mb-4 flex max-w-7xl items-end justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div>
            <StickerBadge tone="acid" tilt="-1deg" className="mb-1.5">
              <Lock aria-hidden="true" className="size-3" />
              ADDRESS SEALED UNTIL APPROVED
            </StickerBadge>
            <h2 className="font-poster text-3xl text-[var(--fg)]">HOUSE PARTIES</h2>
          </div>
          <Link
            href="/events?category=house_party"
            className="inline-flex min-h-[44px] items-center gap-1 font-mono text-xs font-bold text-[var(--acid)] uppercase hover:underline"
          >
            <span>View all</span>
            <ChevronRight aria-hidden="true" className="size-4" />
          </Link>
        </div>

        <div className="rail-fade-wrap mx-auto max-w-7xl">
          <div className="snap-rail">
            {houseParties.map((event, idx) => (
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

      {/* 9. Curators & Hosts Snap Rail */}
      {hosts.length > 0 ? (
        <section className="border-t border-[var(--line)] py-7">
          <div className="mx-auto mb-4 flex max-w-7xl items-end justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div>
              <p className="font-mono text-xs font-bold tracking-widest text-[var(--orange)] uppercase">
                FOLLOW FOR DROPS
              </p>
              <h2 className="font-poster text-3xl text-[var(--fg)]">MUMBAI HOSTS</h2>
            </div>
          </div>

          <div className="rail-fade-wrap mx-auto max-w-7xl">
            <div className="snap-rail">
              {hosts.map((host) => (
                <div
                  key={host.id}
                  className="snap-rail-item flex w-[256px] flex-col justify-between gap-3 rounded-[var(--radius-card)] border-2 border-[var(--border-bright)] bg-[var(--bg-elevated)] p-4 shadow-[5px_5px_0_#000]"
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
                    {host.bio || 'Curated late-night sessions across Mumbai.'}
                  </p>
                  <button
                    type="button"
                    disabled={followBusy === host.id}
                    onClick={() => handleToggleFollow(host.id)}
                    className={cn(
                      'inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[var(--radius-card)] border-2 text-xs font-bold uppercase transition-colors',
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

      {/* 10. All Flyer Cards Grid */}
      <section className="mx-auto max-w-7xl border-t border-[var(--line)] px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-xs font-bold tracking-widest text-[var(--acid)] uppercase">
              WALL POSTERS // {selectedHood.toUpperCase()}
            </p>
            <h2 className="font-poster text-3xl text-[var(--fg)] sm:text-4xl">ALL FLYERS</h2>
          </div>

          <Link
            href="/events"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-card)] border-2 border-[var(--border-bright)] bg-[var(--bg-elevated)] px-4 font-mono text-xs font-bold text-[var(--fg)] uppercase hover:border-[var(--orange)]"
          >
            <SlidersHorizontal aria-hidden="true" className="size-4 text-[var(--orange)]" />
            <span>Filter Full Calendar</span>
          </Link>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {visibleFlyers.map((event, idx) => (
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
            className="inline-flex min-h-[50px] w-full max-w-sm items-center justify-center gap-2 rounded-[var(--radius-card)] border-2 border-[var(--ink)] bg-[var(--acid)] px-6 text-base font-extrabold text-[var(--ink)] uppercase shadow-[5px_5px_0_#000]"
          >
            <Sparkles aria-hidden="true" className="size-4" />
            <span>Open Full Discover Feed</span>
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
      </section>

      {/* Hood Picker Bottom Sheet */}
      <Sheet open={hoodSheetOpen} onOpenChange={setHoodSheetOpen}>
        <SheetContent side="bottom">
          <SheetHeader>
            <SheetTitle>Filter Home by Hood</SheetTitle>
            <SheetDescription>
              Tap a Mumbai neighbourhood to filter Tonight&apos;s Stack and Wall Posters.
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
                      ? 'border-[var(--ink)] bg-[var(--orange)] text-[var(--ink)] shadow-[3px_3px_0_#000]'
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
