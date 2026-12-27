'use client'

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import {
  ArrowRight,
  BadgeCheck,
  Calendar,
  MapPin,
  UserMinus,
  Users,
} from 'lucide-react'
import { Avatar, Badge, Button, Card, CardContent, EmptyState } from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { AccountNav } from './AccountNav'

export interface FollowedHost {
  follow_id: string
  target_profile_id: string
  display_name: string
  username: string | null
  avatar: string | null
  bio: string
  instagram: string
  is_verified: boolean
  upcoming_events_count: number
  next_event_slug: string | null
  next_event_title: string | null
}

export interface FollowedClub {
  follow_id: string
  club_id: string
  name: string
  slug: string
  area: string
  city: string
  cover: string
  verification_status: string
  upcoming_events_count: number
  vip_tables_count: number
}

function isOptimizableSrc(src: string): boolean {
  if (src.startsWith('/')) return true
  try {
    return new URL(src).hostname === 'images.unsplash.com'
  } catch {
    return false
  }
}

export function FollowingClient({
  initialHosts,
  initialClubs,
}: {
  initialHosts: FollowedHost[]
  initialClubs: FollowedClub[]
}) {
  const { toast } = useToast()
  const [hosts, setHosts] = useState<FollowedHost[]>(initialHosts)
  const [clubs, setClubs] = useState<FollowedClub[]>(initialClubs)
  const [busyId, setBusyId] = useState<string | null>(null)

  async function unfollowHost(host: FollowedHost) {
    setBusyId(host.follow_id)
    const prev = hosts
    setHosts((items) => items.filter((item) => item.follow_id !== host.follow_id))
    try {
      const res = await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'toggle-follow',
          targetProfileId: host.target_profile_id,
          enabled: false,
        }),
      })
      const data = (await res.json()) as { error?: string }
      if (!res.ok) throw new Error(data.error || 'Could not unfollow host.')
      toast({ title: `Unfollowed ${host.display_name}`, variant: 'info', duration: 2500 })
    } catch (err) {
      setHosts(prev)
      toast({
        title: 'Action failed',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'destructive',
      })
    } finally {
      setBusyId(null)
    }
  }

  async function unfollowClub(club: FollowedClub) {
    setBusyId(club.follow_id)
    const prev = clubs
    setClubs((items) => items.filter((item) => item.follow_id !== club.follow_id))
    try {
      const res = await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'toggle-follow',
          clubId: club.club_id,
          enabled: false,
        }),
      })
      const data = (await res.json()) as { error?: string }
      if (!res.ok) throw new Error(data.error || 'Could not unfollow club.')
      toast({ title: `Unfollowed ${club.name}`, variant: 'info', duration: 2500 })
    } catch (err) {
      setClubs(prev)
      toast({
        title: 'Action failed',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'destructive',
      })
    } finally {
      setBusyId(null)
    }
  }

  const totalCount = hosts.length + clubs.length

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <AccountNav />

      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[var(--fg)]">
            Following
          </h1>
          <p className="mt-1 text-sm text-[var(--fg-muted)]">
            Mumbai hosts, collectives, and nightclubs you follow for early ticket drops.
          </p>
        </div>

        <Link
          href="/clubs"
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-bright)] px-4 text-sm font-medium text-[var(--fg)] transition-colors hover:bg-[var(--bg-elevated)]"
        >
          <span>Explore Clubs</span>
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>

      {totalCount === 0 ? (
        <EmptyState
          icon={<Users className="size-5" />}
          title="You are not following any hosts or clubs yet"
          description="Follow your favourite Mumbai clubs and house-party hosts to track their upcoming sets and VIP table drops."
          action={
            <div className="flex flex-wrap gap-2">
              <Link
                href="/clubs"
                className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--radius-sm)] bg-[var(--accent)] px-4 text-sm font-medium text-[var(--fg)]"
              >
                Browse Clubs
              </Link>
              <Link
                href="/events"
                className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-bright)] px-4 text-sm font-medium text-[var(--fg)]"
              >
                Browse Events
              </Link>
            </div>
          }
        />
      ) : (
        <div className="grid gap-8">
          {/* Followed Mumbai Clubs */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold text-[var(--fg)]">
                Mumbai Clubs ({clubs.length})
              </h2>
            </div>

            {clubs.length > 0 ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {clubs.map((club) => (
                  <Card key={club.follow_id} className="flex flex-col overflow-hidden">
                    <Link
                      href={`/clubs/${club.slug}`}
                      className="relative block aspect-[16/9] w-full bg-[var(--bg-raised)]"
                    >
                      <Image
                        src={club.cover}
                        alt={club.name}
                        fill
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                        unoptimized={!isOptimizableSrc(club.cover)}
                        className="object-cover"
                      />
                    </Link>
                    <CardContent className="flex flex-1 flex-col gap-3 p-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <Link href={`/clubs/${club.slug}`} className="hover:text-[var(--accent-glow)]">
                            <h3 className="font-display text-lg font-semibold text-[var(--fg)]">
                              {club.name}
                            </h3>
                          </Link>
                          {club.verification_status === 'verified' ? (
                            <BadgeCheck aria-label="Verified venue" className="size-4 text-[var(--info)]" />
                          ) : null}
                        </div>
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--fg-muted)]">
                          <MapPin aria-hidden="true" className="size-3.5" />
                          <span>
                            {club.area}, {club.city}
                          </span>
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <Badge variant="default" className="num">
                          <Calendar aria-hidden="true" className="size-3" />
                          {club.upcoming_events_count} upcoming
                        </Badge>
                        {club.vip_tables_count > 0 ? (
                          <Badge variant="outline" className="num">
                            {club.vip_tables_count} VIP tables
                          </Badge>
                        ) : null}
                      </div>

                      <div className="mt-auto flex items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
                        <Link
                          href={`/clubs/${club.slug}`}
                          className="inline-flex min-h-[44px] items-center gap-1 text-sm font-medium text-[var(--accent-glow)] hover:underline"
                        >
                          <span>Club Profile</span>
                          <ArrowRight aria-hidden="true" className="size-4" />
                        </Link>
                        <Button
                          size="sm"
                          variant="outline"
                          loading={busyId === club.follow_id}
                          onClick={() => unfollowClub(club)}
                        >
                          <UserMinus aria-hidden="true" className="size-3.5" />
                          Unfollow
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[var(--fg-muted)]">No clubs followed yet.</p>
            )}
          </section>

          {/* Followed Hosts */}
          <section className="space-y-4">
            <h2 className="font-display text-xl font-semibold text-[var(--fg)]">
              Hosts &amp; Organizers ({hosts.length})
            </h2>

            {hosts.length > 0 ? (
              <div className="grid gap-4 sm:grid-cols-2">
                {hosts.map((host) => (
                  <Card key={host.follow_id}>
                    <CardContent className="flex flex-col gap-4 p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <Avatar src={host.avatar} name={host.display_name} size="lg" />
                          <div>
                            <div className="flex items-center gap-1.5">
                              <h3 className="font-display text-base font-semibold text-[var(--fg)]">
                                {host.display_name}
                              </h3>
                              {host.is_verified ? (
                                <BadgeCheck aria-label="Verified host" className="size-4 text-[var(--accent-glow)]" />
                              ) : null}
                            </div>
                            {host.username ? (
                              <p className="font-mono text-xs text-[var(--fg-muted)]">@{host.username}</p>
                            ) : null}
                            {host.instagram ? (
                              <p className="mt-0.5 text-xs text-[var(--fg-subtle)]">{host.instagram}</p>
                            ) : null}
                          </div>
                        </div>

                        <Button
                          size="sm"
                          variant="outline"
                          loading={busyId === host.follow_id}
                          onClick={() => unfollowHost(host)}
                        >
                          <UserMinus aria-hidden="true" className="size-3.5" />
                          Unfollow
                        </Button>
                      </div>

                      {host.bio ? (
                        <p className="text-sm text-[var(--fg-muted)]">{host.bio}</p>
                      ) : null}

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3 text-xs">
                        <Badge variant="default" className="num">
                          <Calendar aria-hidden="true" className="size-3" />
                          {host.upcoming_events_count} upcoming{' '}
                          {host.upcoming_events_count === 1 ? 'event' : 'events'}
                        </Badge>

                        {host.next_event_slug ? (
                          <Link
                            href={`/events/${host.next_event_slug}`}
                            className="inline-flex min-h-[36px] items-center gap-1 font-medium text-[var(--accent-glow)] hover:underline"
                          >
                            <span className="max-w-[220px] truncate">{host.next_event_title}</span>
                            <ArrowRight aria-hidden="true" className="size-3.5 shrink-0" />
                          </Link>
                        ) : (
                          <Link
                            href="/events"
                            className="inline-flex min-h-[36px] items-center gap-1 font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]"
                          >
                            <span>Browse Events</span>
                            <ArrowRight aria-hidden="true" className="size-3.5" />
                          </Link>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[var(--fg-muted)]">No hosts followed yet.</p>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
