'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Heart } from 'lucide-react'
import type { EventCardData } from '@/lib/types'
import { EmptyState } from '@/components/ui'
import { EventCard } from '@/components/shared/EventCard'
import { useToast } from '@/components/ui/toast'
import { AccountNav } from './AccountNav'

export function FavoritesClient({ initialEvents }: { initialEvents: EventCardData[] }) {
  const { toast } = useToast()
  const [events, setEvents] = useState<EventCardData[]>(initialEvents)

  async function handleToggleFavorite(eventId: string, nextValue: boolean) {
    const previous = events
    if (!nextValue) {
      setEvents((prev) => prev.filter((evt) => evt.id !== eventId))
    }

    try {
      const res = await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'toggle-favorite', eventId, enabled: nextValue }),
      })
      const data = (await res.json()) as { error?: string }
      if (!res.ok) throw new Error(data.error || 'Could not update saved events.')
      toast({
        title: nextValue ? 'Event saved' : 'Removed from saved events',
        variant: 'info',
        duration: 2500,
      })
    } catch (err) {
      setEvents(previous)
      toast({
        title: 'Action failed',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'destructive',
      })
      throw err
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <AccountNav />

      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[var(--fg)]">
            Saved Events
          </h1>
          <p className="mt-1 text-sm text-[var(--fg-muted)]">
            Bookmarked Mumbai nights, sundowners, and house parties on your radar.
          </p>
        </div>

        <Link
          href="/events"
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-bright)] px-4 text-sm font-medium text-[var(--fg)] transition-colors hover:bg-[var(--bg-elevated)]"
        >
          <span>Discover More</span>
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>

      {events.length > 0 ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((evt) => (
            <EventCard
              key={evt.id}
              event={evt}
              isFavorited
              onToggleFavorite={handleToggleFavorite}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<Heart className="size-5" />}
          title="No saved events yet"
          description="Tap the heart icon on any Mumbai club night, rooftop sundowner, or house party to keep it here."
          action={
            <Link
              href="/events"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--accent)] px-4 text-sm font-medium text-[var(--fg)] transition-colors hover:bg-[var(--accent-glow)]"
            >
              <span>Browse Mumbai Events</span>
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          }
        />
      )}
    </div>
  )
}
