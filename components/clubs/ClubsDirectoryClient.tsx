'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Building2, Search, ShieldCheck, X } from 'lucide-react'
import { MUMBAI_AREAS, type ClubCardData } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { EmptyState } from '@/components/ui/empty-state'
import { Input } from '@/components/ui/input'
import { ClubCard } from '@/components/shared/ClubCard'

interface ClubsDirectoryClientProps {
  initialClubs: ClubCardData[]
}

export function ClubsDirectoryClient({ initialClubs }: ClubsDirectoryClientProps) {
  const [query, setQuery] = useState('')
  const [area, setArea] = useState<string>('all')
  const [verifiedOnly, setVerifiedOnly] = useState(true)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return initialClubs.filter((club) => {
      if (verifiedOnly && club.verification_status !== 'verified') return false
      if (area !== 'all' && club.area !== area) return false
      if (q) {
        const hay = `${club.name} ${club.area} ${club.description}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [initialClubs, query, area, verifiedOnly])

  function resetFilters() {
    setQuery('')
    setArea('all')
    setVerifiedOnly(false)
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-5 border-b border-[var(--border)] pb-8 md:flex-row md:items-end md:justify-between">
        <div className="space-y-2">
          <h1 className="font-display text-3xl font-bold tracking-[-0.025em] text-[var(--fg)] sm:text-5xl">
            Mumbai nightlife clubs
          </h1>
          <p className="max-w-2xl text-sm text-[var(--fg-muted)] sm:text-base">
            Verified rooms, rooftop lounges, and underground warehouses across Mumbai. Browse
            upcoming calendars and reserve VIP tables directly.
          </p>
        </div>

        <Link
          href="/club/onboarding"
          className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] px-4 text-sm font-medium text-[var(--fg)] transition-colors hover:border-[var(--accent)]"
        >
          Partner your venue
        </Link>
      </div>

      {/* Filters bar */}
      <div className="mt-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
          <div className="w-full sm:max-w-xs">
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search club or neighbourhood..."
              aria-label="Search Mumbai clubs"
              leadingIcon={<Search className="size-4" />}
              trailingElement={
                query ? (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="inline-flex size-8 items-center justify-center text-[var(--fg-muted)] hover:text-[var(--fg)]"
                  >
                    <X aria-hidden="true" className="size-4" />
                  </button>
                ) : null
              }
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setArea('all')}
              className={cn(
                'min-h-[38px] rounded-[var(--radius-full)] border px-3.5 text-xs font-medium transition-colors',
                area === 'all'
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--fg)]'
                  : 'border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--fg-muted)] hover:text-[var(--fg)]'
              )}
            >
              All areas
            </button>
            {MUMBAI_AREAS.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setArea(area === item ? 'all' : item)}
                className={cn(
                  'min-h-[38px] rounded-[var(--radius-full)] border px-3.5 text-xs font-medium transition-colors',
                  area === item
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--fg)]'
                    : 'border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--fg-muted)] hover:border-[var(--border-bright)] hover:text-[var(--fg)]'
                )}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        <div className="shrink-0">
          <Checkbox
            label="Verified venues only"
            checked={verifiedOnly}
            onChange={(e) => setVerifiedOnly(e.target.checked)}
          />
        </div>
      </div>

      <p aria-live="polite" className="num mt-5 text-sm text-[var(--fg-muted)]">
        Showing {filtered.length} {filtered.length === 1 ? 'venue' : 'venues'}
      </p>

      {filtered.length > 0 ? (
        <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((club) => (
            <ClubCard key={club.id} club={club} href={`/clubs/${club.slug}`} />
          ))}
        </div>
      ) : (
        <EmptyState
          className="mt-6"
          icon={<Building2 className="size-6" />}
          title={initialClubs.length ? "No venues match your filters" : "No clubs listed yet"}
          description={initialClubs.length ? "Try a different area or clear your search." : "Mumbai venues will appear here once they’re listed."}
          action={initialClubs.length ? (
            <Button variant="primary" onClick={resetFilters}>
              <ShieldCheck aria-hidden="true" className="size-4" />
              <span>Show all clubs</span>
            </Button>
          ) : undefined}
        />
      )}
    </main>
  )
}
