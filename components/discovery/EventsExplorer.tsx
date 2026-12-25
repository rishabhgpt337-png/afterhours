'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Calendar, Search, SlidersHorizontal, Sparkles, X } from 'lucide-react'
import { triggerHaptic } from '@/lib/haptics'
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
import { StickerBadge } from '@/components/shared/FlyerPrimitives'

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
  { value: 'weekend', label: 'Weekend' },
  { value: 'week', label: 'Next 7d' },
  { value: 'custom', label: 'Custom' },
] as const

const PRICE_OPTIONS = [
  { value: 'all', label: 'Any price' },
  { value: 'free', label: 'Free' },
  { value: 'under_1000', label: 'Under ₹1k' },
  { value: '1000_2500', label: '₹1k–₹2.5k' },
  { value: '2500_plus', label: '₹2.5k+' },
] as const

const SORT_OPTIONS = [
  { value: 'soonest', label: 'Soonest first' },
  { value: 'popular', label: 'Most popular' },
  { value: 'price_asc', label: 'Price: Low → High' },
  { value: 'price_desc', label: 'Price: High → Low' },
] as const

const AGE_OPTIONS = [
  { value: 'all', label: 'All ages' },
  { value: '18', label: '18+' },
  { value: '21', label: '21+' },
] as const

function buildQueryString(f: Omit<ExplorerFiltersState, 'page'>): string {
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
  const sentinelRef = useRef<HTMLDivElement | null>(null)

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
      page: 1,
    })
  }, [searchParams])

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchInput === filters.q) return
      const next: ExplorerFiltersState = { ...filters, q: searchInput, page: 1 }
      setFilters(next)
      const qs = buildQueryString(next)
      router.replace(qs ? `/events?${qs}` : '/events', { scroll: false })
    }, 280)
    return () => clearTimeout(timer)
  }, [searchInput, filters, router])

  function applyFilters(patch: Partial<ExplorerFiltersState>) {
    triggerHaptic('tap')
    const next: ExplorerFiltersState = {
      ...filters,
      ...patch,
      page: 1,
    }
    setFilters(next)
    const qs = buildQueryString(next)
    router.replace(qs ? `/events?${qs}` : '/events', { scroll: false })
  }

  function resetAllFilters() {
    triggerHaptic('tap')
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

  const {
    data,
    isLoading,
    isError,
    refetch,
    isFetching,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
  } = useInfiniteQuery({
    queryKey: ['discover-events-infinite', queryKeyString],
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      const qs = new URLSearchParams(queryKeyString)
      qs.set('limit', String(initialData.pageSize))
      qs.set('page', String(pageParam))
      const res = await fetch(`/api/events?${qs.toString()}`)
      if (!res.ok) throw new Error('Failed to load events')
      return (await res.json()) as {
        events: EventCardData[]
        total: number
        page: number
        pageSize: number
      }
    },
    getNextPageParam: (lastPage) => {
      const loaded = lastPage.page * lastPage.pageSize
      return loaded < lastPage.total ? lastPage.page + 1 : undefined
    },
    initialData:
      queryKeyString === initialKeyString
        ? {
            pages: [initialData],
            pageParams: [1],
          }
        : undefined,
  })

  const events = useMemo(
    () => data?.pages.flatMap((p) => p.events) ?? [],
    [data]
  )
  const total = data?.pages[0]?.total ?? 0

  // Infinite scroll IntersectionObserver
  useEffect(() => {
    const node = sentinelRef.current
    if (!node || !hasNextPage || isFetchingNextPage) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void fetchNextPage()
        }
      },
      { rootMargin: '260px' }
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage])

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
        title: nextValue ? 'Saved to favorites' : 'Removed from saved',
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

  const activeChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onRemove: () => void }> = []
    if (filters.q.trim()) {
      chips.push({
        key: 'q',
        label: `"${filters.q.trim()}"`,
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
          ? `${filters.from || '...'} → ${filters.to || '...'}`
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
    if (filters.sort !== 'soonest') {
      const found = SORT_OPTIONS.find((s) => s.value === filters.sort)
      chips.push({
        key: 'sort',
        label: found?.label || filters.sort,
        onRemove: () => applyFilters({ sort: 'soonest' }),
      })
    }
    return chips
  }, [filters])

  const hasFilters = activeChips.some(chip => chip.key !== 'sort')

  return (
    <main className="mx-auto max-w-7xl pb-12">
      {/* Header Poster Block */}
      <div className="px-4 pt-5 pb-3 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between gap-3">
          <div>
            <StickerBadge tone="acid" tilt="-1deg" className="mb-1.5">
              Mumbai
            </StickerBadge>
            <h1 className="font-poster text-4xl text-[var(--fg)] sm:text-5xl">
              Explore events
            </h1>
          </div>
        </div>

        {/* Search + Quick Date Rail */}
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[var(--fg-muted)]"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search events, venues or neighbourhoods"
              aria-label="Search Mumbai events"
              className="min-h-[48px] w-full rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] pr-10 pl-10 text-base text-[var(--fg)] placeholder:text-[var(--fg-muted)]/60 focus:border-[var(--orange)]"
            />
            {searchInput ? (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('')
                  applyFilters({ q: '' })
                }}
                aria-label="Clear search"
                className="absolute top-1/2 right-1 inline-flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center text-[var(--fg-muted)] hover:text-[var(--fg)]"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            ) : null}
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {(['all', 'today', 'tomorrow', 'weekend'] as const).map((d) => {
              const label =
                d === 'all' ? 'All' : d === 'today' ? 'Tonight' : d === 'tomorrow' ? 'Tomorrow' : 'Weekend'
              const active = filters.date === d
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => applyFilters({ date: d, from: '', to: '' })}
                  className={cn(
                    'min-h-[44px] shrink-0 rounded-[var(--radius-card)] border px-3.5 font-sans text-xs font-bold transition-colors',
                    active
                      ? 'border-[var(--ink)] bg-[var(--orange)] text-[var(--ink)]'
                      : 'border-[var(--border-bright)] bg-[var(--bg-elevated)] text-[var(--fg-muted)] hover:text-[var(--fg)]'
                  )}
                >
                  {label}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Sticky Count + Filter Bottom Sheet Trigger + Dismissible Active Chips */}
      <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-30 border-y border-[var(--line)] bg-[#0A0A0B]/95 backdrop-blur-md sm:top-[calc(4rem+env(safe-area-inset-top))]">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-2.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <span className="num rounded-[4px] bg-[var(--acid)] px-2 py-0.5 text-xs font-extrabold text-[var(--ink)]">
              {total}
            </span>
            <span className="font-sans text-xs font-bold tracking-wide text-[var(--fg)]">
              {total === 1 ? 'Event' : 'Events'}
            </span>
            {isFetching && !isFetchingNextPage ? (
              <span className="font-sans text-[11px] text-[var(--orange)]">
                Updating...
              </span>
            ) : null}
          </div>

          <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
            <SheetTrigger asChild>
              <button
                type="button"
                onClick={() => triggerHaptic('tap')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-card)] border border-[var(--ink)] bg-[var(--paper)] px-3.5 font-sans text-xs font-extrabold text-[var(--ink)]"
              >
                <SlidersHorizontal aria-hidden="true" className="size-4" />
                <span>Filter</span>
                {activeChips.length > 0 ? (
                  <span className="num inline-flex size-5 items-center justify-center rounded-full bg-[var(--orange)] text-[11px] text-[var(--ink)]">
                    {activeChips.length}
                  </span>
                ) : null}
              </button>
            </SheetTrigger>

            <SheetContent side="bottom">
              <SheetHeader>
                <SheetTitle>Filter Events</SheetTitle>
                <SheetDescription>
                  Dial in hood, day, budget, genre, and room type.
                </SheetDescription>
              </SheetHeader>

              <div className="grid max-h-[60dvh] gap-5 overflow-y-auto pr-1">
                {/* Area */}
                <div className="space-y-2">
                  <p className="font-sans text-xs font-bold text-[var(--fg-muted)]">
                    Mumbai Hood
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {['all', ...MUMBAI_AREAS].map((area) => {
                      const active = filters.area === area
                      return (
                        <button
                          key={area}
                          type="button"
                          onClick={() => applyFilters({ area })}
                          className={cn(
                            'min-h-[44px] rounded-[var(--radius-card)] border px-3 text-sm font-semibold',
                            active
                              ? 'border-[var(--ink)] bg-[var(--acid)] text-[var(--ink)]'
                              : 'border-[var(--border-bright)] bg-[var(--bg)] text-[var(--fg)]'
                          )}
                        >
                          {area === 'all' ? 'All Mumbai' : area}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Day */}
                <div className="space-y-2">
                  <p className="font-sans text-xs font-bold text-[var(--fg-muted)]">
                    When
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {DATE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => applyFilters({ date: opt.value })}
                        className={cn(
                          'min-h-[44px] rounded-[var(--radius-card)] border px-2 text-xs font-bold',
                          filters.date === opt.value
                            ? 'border-[var(--ink)] bg-[var(--orange)] text-[var(--ink)]'
                            : 'border-[var(--border-bright)] bg-[var(--bg)] text-[var(--fg)]'
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  {filters.date === 'custom' ? (
                    <div className="grid grid-cols-2 gap-2 pt-2">
                      <Input
                        type="date"
                        label="From"
                        value={filters.from}
                        onChange={(e) => applyFilters({ from: e.target.value })}
                      />
                      <Input
                        type="date"
                        label="To"
                        value={filters.to}
                        onChange={(e) => applyFilters({ to: e.target.value })}
                      />
                    </div>
                  ) : null}
                </div>

                {/* Price */}
                <div className="space-y-2">
                  <p className="font-sans text-xs font-bold text-[var(--fg-muted)]">
                    Budget
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {PRICE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => applyFilters({ price: opt.value })}
                        className={cn(
                          'min-h-[44px] rounded-[var(--radius-card)] border px-3 text-sm font-semibold',
                          filters.price === opt.value
                            ? 'border-[var(--ink)] bg-[var(--acid)] text-[var(--ink)]'
                            : 'border-[var(--border-bright)] bg-[var(--bg)] text-[var(--fg)]'
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Genre */}
                <div className="space-y-2">
                  <p className="font-sans text-xs font-bold text-[var(--fg-muted)]">
                    Sound / Genre
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {['all', ...MUSIC_GENRES].map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => applyFilters({ genre: g })}
                        className={cn(
                          'min-h-[44px] rounded-[var(--radius-card)] border px-3 text-sm font-semibold',
                          filters.genre === g
                            ? 'border-[var(--ink)] bg-[var(--orange)] text-[var(--ink)]'
                            : 'border-[var(--border-bright)] bg-[var(--bg)] text-[var(--fg)]'
                        )}
                      >
                        {g === 'all' ? 'All sounds' : g}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Category */}
                <div className="space-y-2">
                  <p className="font-sans text-xs font-bold text-[var(--fg-muted)]">
                    Format
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => applyFilters({ category: 'all' })}
                      className={cn(
                        'min-h-[44px] rounded-[var(--radius-card)] border px-3 text-sm font-semibold',
                        filters.category === 'all'
                          ? 'border-[var(--ink)] bg-[var(--acid)] text-[var(--ink)]'
                          : 'border-[var(--border-bright)] bg-[var(--bg)] text-[var(--fg)]'
                      )}
                    >
                      All formats
                    </button>
                    {EVENT_CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => applyFilters({ category: cat })}
                        className={cn(
                          'min-h-[44px] rounded-[var(--radius-card)] border px-3 text-sm font-semibold',
                          filters.category === cat
                            ? 'border-[var(--ink)] bg-[var(--acid)] text-[var(--ink)]'
                            : 'border-[var(--border-bright)] bg-[var(--bg)] text-[var(--fg)]'
                        )}
                      >
                        {EVENT_CATEGORY_LABELS[cat]}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Age + Sort */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <p className="font-sans text-xs font-bold text-[var(--fg-muted)]">
                      Age Gate
                    </p>
                    <div className="flex gap-2">
                      {AGE_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => applyFilters({ age: opt.value })}
                          className={cn(
                            'min-h-[44px] flex-1 rounded-[var(--radius-card)] border px-2 text-xs font-bold',
                            filters.age === opt.value
                              ? 'border-[var(--ink)] bg-[var(--orange)] text-[var(--ink)]'
                              : 'border-[var(--border-bright)] bg-[var(--bg)] text-[var(--fg)]'
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="font-sans text-xs font-bold text-[var(--fg-muted)]">
                      Sort By
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {SORT_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => applyFilters({ sort: opt.value })}
                          className={cn(
                            'min-h-[44px] rounded-[var(--radius-card)] border px-2 text-xs font-bold',
                            filters.sort === opt.value
                              ? 'border-[var(--ink)] bg-[var(--acid)] text-[var(--ink)]'
                              : 'border-[var(--border-bright)] bg-[var(--bg)] text-[var(--fg)]'
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex gap-2 border-t border-[var(--line)] pt-3">
                <Button variant="outline" onClick={resetAllFilters} className="min-w-[100px]">
                  Clear all
                </Button>
                <Button
                  variant="primary"
                  fullWidth
                  onClick={() => {
                    triggerHaptic('tap')
                    setSheetOpen(false)
                  }}
                >
                  Show {total} {total === 1 ? 'Event' : 'Events'}
                </Button>
              </div>
            </SheetContent>
          </Sheet>
        </div>

        {/* Dismissible Active Filter Chips */}
        {activeChips.length > 0 ? (
          <div className="mx-auto flex max-w-7xl items-center gap-2 overflow-x-auto px-4 pb-2.5 sm:px-6 lg:px-8">
            {activeChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.onRemove}
                aria-label={`Remove ${chip.label} filter`}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--acid)] bg-[var(--acid)]/15 px-3 font-sans text-xs font-bold text-[var(--acid)]"
              >
                <span>{chip.label}</span>
                <X aria-hidden="true" className="size-3.5" />
              </button>
            ))}
            <button
              type="button"
              onClick={resetAllFilters}
              className="min-h-[36px] shrink-0 px-2 font-sans text-xs font-bold text-[var(--fg-muted)] underline"
            >
              Reset
            </button>
          </div>
        ) : null}
      </div>

      {/* Results Grid */}
      <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
        {isLoading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-[340px] w-full" />
            ))}
          </div>
        ) : events.length > 0 ? (
          <>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {events.map((event, idx) => (
                <EventCard
                  key={event.id}
                  event={event}
                  tilt={idx % 2 === 0 ? 'a' : 'b'}
                  isFavorited={favoriteIds.has(event.id)}
                  onToggleFavorite={handleToggleFavorite}
                />
              ))}
            </div>

            {/* Infinite scroll sentinel & manual load more */}
            <div ref={sentinelRef} className="mt-8 flex flex-col items-center gap-3">
              {isFetchingNextPage ? (
                <div className="grid w-full gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  <Skeleton className="h-[320px] w-full" />
                  <Skeleton className="h-[320px] w-full hidden sm:block" />
                </div>
              ) : hasNextPage ? (
                <Button
                  variant="inverted"
                  size="lg"
                  onClick={() => void fetchNextPage()}
                  className="w-full max-w-xs"
                >
                  <Sparkles aria-hidden="true" className="size-4" />
                  <span>Load More Events ({total - events.length} left)</span>
                </Button>
              ) : (
                <p className="font-sans text-xs text-[var(--fg-muted)]">
                  {events.length} {events.length === 1 ? 'event' : 'events'} shown
                </p>
              )}
            </div>
          </>
        ) : isError ? (
          <EmptyState icon={<Calendar className="size-5" />} title="Couldn’t load events"
            description="Check your connection and try again."
            action={<Button onClick={() => void refetch()}>Try again</Button>} />
        ) : !hasFilters ? (
          <EmptyState icon={<Calendar className="size-5" />} title="No upcoming events yet"
            description="New Mumbai events will appear here when hosts publish them."
            action={<Link href="/host" className="inline-flex min-h-11 items-center rounded-full bg-[var(--accent)] px-5 text-sm font-semibold text-black">Host an event</Link>} />
        ) : (
          <EmptyState
            icon={<Calendar className="size-5" />}
            title="No events match these filters"
            description="Clear one of your active tags or switch back to All Mumbai."
            action={
              <Button variant="primary" onClick={resetAllFilters}>
                Reset All Filters
              </Button>
            }
          />
        )}
      </div>
    </main>
  )
}
