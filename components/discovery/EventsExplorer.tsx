'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { Calendar, Search, SlidersHorizontal, X } from 'lucide-react'
import {
  EVENT_CATEGORIES,
  EVENT_CATEGORY_LABELS,
  MUMBAI_AREAS,
  MUSIC_GENRES,
  type EventCardData,
  type EventCategory,
} from '@/lib/types'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Input } from '@/components/ui/input'
import { Pagination } from '@/components/ui/pagination'
import { Select } from '@/components/ui/select'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/components/ui/toast'
import { EventCard } from '@/components/shared/EventCard'

export interface ExplorerFiltersState {
  q: string
  area: string
  date: 'all' | 'today' | 'tomorrow' | 'weekend' | 'week' | 'custom'
  from: string
  to: string
  price: 'all' | 'free' | 'under_1000' | '1000_2500' | '2500_plus'
  genre: string
  category: string
  age: 'all' | '18' | '21'
  sort: 'soonest' | 'popular' | 'price_asc' | 'price_desc'
  page: number
}

interface EventsExplorerProps {
  initialFilters: ExplorerFiltersState
  initialData: {
    events: EventCardData[]
    total: number
    page: number
    pageSize: number
  }
  initialFavoriteIds: string[]
  isSignedIn: boolean
}

const DATE_OPTIONS = [
  { value: 'all', label: 'Any date' },
  { value: 'today', label: 'Tonight' },
  { value: 'tomorrow', label: 'Tomorrow' },
  { value: 'weekend', label: 'This weekend' },
  { value: 'week', label: 'Next 7 days' },
  { value: 'custom', label: 'Custom range' },
]

const PRICE_OPTIONS = [
  { value: 'all', label: 'Any price' },
  { value: 'free', label: 'Free entry' },
  { value: 'under_1000', label: 'Under ₹1,000' },
  { value: '1000_2500', label: '₹1,000 – ₹2,500' },
  { value: '2500_plus', label: '₹2,500+' },
]

const SORT_OPTIONS = [
  { value: 'soonest', label: 'Soonest first' },
  { value: 'popular', label: 'Most popular' },
  { value: 'price_asc', label: 'Price: Low to high' },
  { value: 'price_desc', label: 'Price: High to low' },
]

const AGE_OPTIONS = [
  { value: 'all', label: 'All ages' },
  { value: '18', label: '18+' },
  { value: '21', label: '21+ only' },
]

function buildQueryString(f: ExplorerFiltersState): string {
  const qs = new URLSearchParams()
  if (f.q.trim()) qs.set('q', f.q.trim())
  if (f.area !== 'all') qs.set('area', f.area)
  if (f.date !== 'all') qs.set('date', f.date)
  if (f.date === 'custom') {
    if (f.from) qs.set('from', f.from)
    if (f.to) qs.set('to', f.to)
  }
  if (f.price !== 'all') qs.set('price', f.price)
  if (f.genre !== 'all') qs.set('genre', f.genre)
  if (f.category !== 'all') qs.set('category', f.category)
  if (f.age !== 'all') qs.set('age', f.age)
  if (f.sort !== 'soonest') qs.set('sort', f.sort)
  if (f.page > 1) qs.set('page', String(f.page))
  return qs.toString()
}

export function EventsExplorer({
  initialFilters,
  initialData,
  initialFavoriteIds,
  isSignedIn,
}: EventsExplorerProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { toast } = useToast()

  const [filters, setFilters] = useState<ExplorerFiltersState>(initialFilters)
  const [searchInput, setSearchInput] = useState(initialFilters.q)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(() => new Set(initialFavoriteIds))

  // Sync if user navigates via header search/area or genre link
  useEffect(() => {
    const spQ = searchParams.get('q') || ''
    const spArea = searchParams.get('area') || 'all'
    const spDate = (searchParams.get('date') || 'all') as ExplorerFiltersState['date']
    const spFrom = searchParams.get('from') || ''
    const spTo = searchParams.get('to') || ''
    const spPrice = (searchParams.get('price') || 'all') as ExplorerFiltersState['price']
    const spGenre = searchParams.get('genre') || 'all'
    const spCategory = searchParams.get('category') || 'all'
    const spAge = (searchParams.get('age') || 'all') as ExplorerFiltersState['age']
    const spSort = (searchParams.get('sort') || 'soonest') as ExplorerFiltersState['sort']
    const spPage = Math.max(1, Number(searchParams.get('page') || '1') || 1)

    setSearchInput(spQ)
    setFilters({
      q: spQ,
      area: spArea,
      date: spDate,
      from: spFrom,
      to: spTo,
      price: spPrice,
      genre: spGenre,
      category: spCategory,
      age: spAge,
      sort: spSort,
      page: spPage,
    })
  }, [searchParams])

  // Debounce text search into filters + URL
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchInput === filters.q) return
      const next: ExplorerFiltersState = { ...filters, q: searchInput, page: 1 }
      setFilters(next)
      const qs = buildQueryString(next)
      router.replace(qs ? `/events?${qs}` : '/events', { scroll: false })
    }, 300)
    return () => clearTimeout(timer)
  }, [searchInput, filters, router])

  function applyFilters(patch: Partial<ExplorerFiltersState>) {
    const next: ExplorerFiltersState = {
      ...filters,
      ...patch,
      page: patch.page ?? 1,
    }
    setFilters(next)
    const qs = buildQueryString(next)
    router.replace(qs ? `/events?${qs}` : '/events', { scroll: false })
  }

  function resetAllFilters() {
    setSearchInput('')
    const empty: ExplorerFiltersState = {
      q: '',
      area: 'all',
      date: 'all',
      from: '',
      to: '',
      price: 'all',
      genre: 'all',
      category: 'all',
      age: 'all',
      sort: 'soonest',
      page: 1,
    }
    setFilters(empty)
    router.replace('/events', { scroll: false })
  }

  const queryKeyString = useMemo(() => buildQueryString(filters), [filters])
  const initialKeyString = useMemo(() => buildQueryString(initialFilters), [initialFilters])

  const { data, isFetching } = useQuery({
    queryKey: ['discover-events', queryKeyString],
    queryFn: async () => {
      const qs = new URLSearchParams(queryKeyString)
      qs.set('limit', String(initialData.pageSize))
      const res = await fetch(`/api/events?${qs.toString()}`)
      if (!res.ok) throw new Error('Failed to load events')
      return (await res.json()) as {
        events: EventCardData[]
        total: number
        page: number
        pageSize: number
      }
    },
    initialData: queryKeyString === initialKeyString ? initialData : undefined,
    placeholderData: (prev) => prev,
  })

  const events = data?.events ?? []
  const total = data?.total ?? 0
  const pageSize = data?.pageSize ?? initialData.pageSize
  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  async function handleToggleFavorite(eventId: string, nextValue: boolean) {
    if (!isSignedIn) {
      router.push(`/auth?next=${encodeURIComponent(queryKeyString ? `/events?${queryKeyString}` : '/events')}`)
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
      if (!res.ok) throw new Error('Favorite failed')
      toast({
        title: nextValue ? 'Saved to favorites' : 'Removed from favorites',
        variant: 'success',
      })
    } catch {
      setFavoriteIds((prev) => {
        const next = new Set(prev)
        if (nextValue) next.delete(eventId)
        else next.add(eventId)
        return next
      })
      toast({ title: 'Could not update favorite', variant: 'destructive' })
    }
  }

  const activeChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onRemove: () => void }> = []
    if (filters.q.trim()) {
      chips.push({
        key: 'q',
        label: `Search: "${filters.q.trim()}"`,
        onRemove: () => {
          setSearchInput('')
          applyFilters({ q: '' })
        },
      })
    }
    if (filters.area !== 'all') {
      chips.push({
        key: 'area',
        label: filters.area,
        onRemove: () => applyFilters({ area: 'all' }),
      })
    }
    if (filters.date !== 'all') {
      const found = DATE_OPTIONS.find((d) => d.value === filters.date)
      const label =
        filters.date === 'custom'
          ? `Dates: ${filters.from || '...'} to ${filters.to || '...'}`
          : found?.label || filters.date
      chips.push({
        key: 'date',
        label,
        onRemove: () => applyFilters({ date: 'all', from: '', to: '' }),
      })
    }
    if (filters.price !== 'all') {
      const found = PRICE_OPTIONS.find((p) => p.value === filters.price)
      chips.push({
        key: 'price',
        label: found?.label || filters.price,
        onRemove: () => applyFilters({ price: 'all' }),
      })
    }
    if (filters.genre !== 'all') {
      chips.push({
        key: 'genre',
        label: filters.genre,
        onRemove: () => applyFilters({ genre: 'all' }),
      })
    }
    if (filters.category !== 'all') {
      chips.push({
        key: 'category',
        label: EVENT_CATEGORY_LABELS[filters.category as EventCategory] || filters.category,
        onRemove: () => applyFilters({ category: 'all' }),
      })
    }
    if (filters.age !== 'all') {
      chips.push({
        key: 'age',
        label: `${filters.age}+`,
        onRemove: () => applyFilters({ age: 'all' }),
      })
    }
    return chips
  }, [filters])

  const filterControls = (
    <div className="grid gap-4">
      <Select
        label="Mumbai neighbourhood"
        value={filters.area}
        onChange={(e) => applyFilters({ area: e.target.value })}
        options={[
          { value: 'all', label: 'All neighbourhoods' },
          ...MUMBAI_AREAS.map((a) => ({ value: a, label: a })),
        ]}
      />

      <Select
        label="When"
        value={filters.date}
        onChange={(e) =>
          applyFilters({ date: e.target.value as ExplorerFiltersState['date'] })
        }
        options={DATE_OPTIONS}
      />

      {filters.date === 'custom' ? (
        <div className="grid grid-cols-2 gap-2">
          <Input
            label="From"
            type="date"
            value={filters.from}
            onChange={(e) => applyFilters({ from: e.target.value })}
          />
          <Input
            label="To"
            type="date"
            value={filters.to}
            onChange={(e) => applyFilters({ to: e.target.value })}
          />
        </div>
      ) : null}

      <Select
        label="Category"
        value={filters.category}
        onChange={(e) => applyFilters({ category: e.target.value })}
        options={[
          { value: 'all', label: 'All categories' },
          ...EVENT_CATEGORIES.map((c) => ({
            value: c,
            label: EVENT_CATEGORY_LABELS[c],
          })),
        ]}
      />

      <Select
        label="Music genre"
        value={filters.genre}
        onChange={(e) => applyFilters({ genre: e.target.value })}
        options={[
          { value: 'all', label: 'All genres' },
          ...MUSIC_GENRES.map((g) => ({ value: g, label: g })),
        ]}
      />

      <Select
        label="Entry price"
        value={filters.price}
        onChange={(e) =>
          applyFilters({ price: e.target.value as ExplorerFiltersState['price'] })
        }
        options={PRICE_OPTIONS}
      />

      <Select
        label="Age requirement"
        value={filters.age}
        onChange={(e) => applyFilters({ age: e.target.value as ExplorerFiltersState['age'] })}
        options={AGE_OPTIONS}
      />
    </div>
  )

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Page header */}
      <div className="flex flex-col gap-4 border-b border-[var(--border)] pb-8 md:flex-row md:items-end md:justify-between">
        <div className="space-y-2">
          <h1 className="font-display text-3xl font-bold tracking-[-0.025em] text-[var(--fg)] sm:text-5xl">
            Mumbai events calendar
          </h1>
          <p className="max-w-2xl text-sm text-[var(--fg-muted)] sm:text-base">
            Club nights, rooftop sundowners, music festivals, and vetted house parties across the
            city. Private addresses remain hidden until host approval.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="w-48">
            <Select
              aria-label="Sort events"
              value={filters.sort}
              onChange={(e) =>
                applyFilters({ sort: e.target.value as ExplorerFiltersState['sort'] })
              }
              options={SORT_OPTIONS}
            />
          </div>

          <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" className="lg:hidden">
                <SlidersHorizontal aria-hidden="true" className="size-4" />
                <span>Filters</span>
                {activeChips.length > 0 ? (
                  <span className="num inline-flex size-5 items-center justify-center rounded-full bg-[var(--accent)] text-[11px] font-semibold text-[var(--fg)]">
                    {activeChips.length}
                  </span>
                ) : null}
              </Button>
            </SheetTrigger>
            <SheetContent side="right">
              <SheetHeader>
                <SheetTitle>Filter Mumbai events</SheetTitle>
                <SheetDescription>
                  Narrow by neighbourhood, night, genre, or ticket price.
                </SheetDescription>
              </SheetHeader>
              <div className="mt-2 flex-1 overflow-y-auto pb-6">{filterControls}</div>
              <div className="flex gap-2 border-t border-[var(--border)] pt-4">
                <Button variant="outline" fullWidth onClick={resetAllFilters}>
                  Reset
                </Button>
                <Button variant="primary" fullWidth onClick={() => setSheetOpen(false)}>
                  Show {total}
                </Button>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>

      {/* Top quick-genre & search bar */}
      <div className="mt-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 lg:max-w-md">
          <Input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search DJ, venue, Bandra, techno..."
            aria-label="Search events"
            leadingIcon={<Search className="size-4" />}
            trailingElement={
              searchInput ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('')
                    applyFilters({ q: '' })
                  }}
                  aria-label="Clear search"
                  className="inline-flex size-8 items-center justify-center rounded-[var(--radius-sm)] text-[var(--fg-muted)] hover:text-[var(--fg)]"
                >
                  <X aria-hidden="true" className="size-4" />
                </button>
              ) : null
            }
          />
        </div>

        {/* Genre quick pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => applyFilters({ genre: 'all' })}
            className={cn(
              'min-h-[38px] rounded-[var(--radius-full)] border px-3.5 text-xs font-medium transition-colors',
              filters.genre === 'all'
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--fg)]'
                : 'border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--fg-muted)] hover:text-[var(--fg)]'
            )}
          >
            All sounds
          </button>
          {MUSIC_GENRES.map((genre) => (
            <button
              key={genre}
              type="button"
              onClick={() => applyFilters({ genre: filters.genre === genre ? 'all' : genre })}
              className={cn(
                'min-h-[38px] rounded-[var(--radius-full)] border px-3.5 text-xs font-medium transition-colors',
                filters.genre === genre
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--fg)]'
                  : 'border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--fg-muted)] hover:border-[var(--border-bright)] hover:text-[var(--fg)]'
              )}
            >
              {genre}
            </button>
          ))}
        </div>
      </div>

      {/* Main layout: Desktop filter sidebar + results */}
      <div className="mt-8 grid gap-8 lg:grid-cols-[260px_1fr]">
        <aside className="hidden lg:block">
          <div className="sticky top-24 space-y-5 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
              <span className="font-display text-sm font-semibold text-[var(--fg)]">
                Refine schedule
              </span>
              {activeChips.length > 0 ? (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="text-xs font-medium text-[var(--accent-glow)] hover:underline"
                >
                  Reset all
                </button>
              ) : null}
            </div>
            {filterControls}
          </div>
        </aside>

        <div className="space-y-6">
          {/* Live result count + active filter chips */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p aria-live="polite" className="num text-sm text-[var(--fg-muted)]">
              {isFetching ? 'Updating Mumbai schedule...' : `Showing ${total} ${total === 1 ? 'event' : 'events'}`}
            </p>

            {activeChips.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2">
                {activeChips.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={chip.onRemove}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[var(--radius-full)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] px-3 text-xs font-medium text-[var(--fg)] transition-colors hover:border-[var(--accent)]"
                  >
                    <span>{chip.label}</span>
                    <X aria-hidden="true" className="size-3.5 text-[var(--fg-muted)]" />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="min-h-[34px] px-2 text-xs font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]"
                >
                  Clear all
                </button>
              </div>
            ) : null}
          </div>

          {isFetching && events.length === 0 ? (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className="h-[380px] rounded-[var(--radius-lg)]" />
              ))}
            </div>
          ) : events.length > 0 ? (
            <>
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {events.map((event) => (
                  <EventCard
                    key={event.id}
                    event={event}
                    href={`/events/${event.slug}`}
                    isFavorited={favoriteIds.has(event.id)}
                    onToggleFavorite={handleToggleFavorite}
                  />
                ))}
              </div>

              <Pagination
                page={filters.page}
                totalPages={totalPages}
                onPageChange={(nextPage) => applyFilters({ page: nextPage })}
                className="pt-4"
              />
            </>
          ) : (
            <EmptyState
              icon={<Calendar className="size-6" />}
              title="No Mumbai events match those filters"
              description="Try widening your neighbourhood, date preset, or entry budget."
              action={
                <Button variant="primary" onClick={resetAllFilters}>
                  Reset all filters
                </Button>
              }
            />
          )}
        </div>
      </div>
    </main>
  )
}
