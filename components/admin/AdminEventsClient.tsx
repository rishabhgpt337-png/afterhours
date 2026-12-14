'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ExternalLink, Globe, Lock, MoreHorizontal, Search, Star, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { useToast } from '@/components/ui/toast'
import { EVENT_CATEGORY_LABELS, formatISTDate, moneyAlways } from '@/lib/types'
import { postAdminAction } from './admin-client-api'
import type { AdminEventRow } from './admin-types'

function statusBadge(status: AdminEventRow['status']) {
  if (status === 'published') return <Badge variant="success">Published</Badge>
  if (status === 'completed') return <Badge variant="default">Completed</Badge>
  if (status === 'draft') return <Badge variant="warning">Draft</Badge>
  if (status === 'cancelled') return <Badge variant="warning">Cancelled</Badge>
  return <Badge variant="destructive">Removed</Badge>
}

export function AdminEventsClient({ events }: { events: AdminEventRow[] }) {
  const router = useRouter()
  const { toast } = useToast()
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [activeEvent, setActiveEvent] = useState<AdminEventRow | null>(null)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return events.filter((e) => {
      if (statusFilter !== 'all' && e.status !== statusFilter) return false
      if (!q) return true
      return (
        e.title.toLowerCase().includes(q) ||
        e.area.toLowerCase().includes(q) ||
        e.organizer_name.toLowerCase().includes(q) ||
        (e.club_name || '').toLowerCase().includes(q)
      )
    })
  }, [events, query, statusFilter])

  async function runEventAction(
    eventId: string,
    operation: 'publish' | 'feature' | 'unfeature' | 'remove',
    label: string
  ) {
    setBusyId(eventId)
    try {
      await postAdminAction({ action: 'event-action', eventId, operation })
      toast({ title: label, variant: 'success' })
      setActiveEvent(null)
      router.refresh()
    } catch (err) {
      toast({
        title: 'Event action failed',
        description: err instanceof Error ? err.message : 'Unable to update event.',
        variant: 'destructive',
      })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid flex-1 gap-2.5 sm:flex sm:items-center">
          <div className="w-full sm:w-72">
            <Input
              aria-label="Search events"
              placeholder="Search title, organizer, club, area"
              value={query}
              leadingIcon={<Search className="size-4" />}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="w-full sm:w-44">
            <Select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: 'all', label: 'All statuses' },
                { value: 'published', label: 'Published' },
                { value: 'draft', label: 'Draft' },
                { value: 'completed', label: 'Completed' },
                { value: 'cancelled', label: 'Cancelled' },
                { value: 'removed', label: 'Removed' },
              ]}
            />
          </div>
        </div>
        <p className="num text-xs text-[var(--fg-muted)]">
          Showing {filtered.length} of {events.length} events
        </p>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {filtered.map((evt) => {
          const isFeatured =
            Boolean(evt.featured_until) &&
            new Date(evt.featured_until as string).getTime() > Date.now()
          return (
            <div
              key={evt.id}
              className="flex flex-col justify-between gap-3 rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] p-4"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {statusBadge(evt.status)}
                  <Badge variant="default">
                    {evt.is_private ? (
                      <>
                        <Lock className="size-3" /> Private
                      </>
                    ) : (
                      <>
                        <Globe className="size-3" /> Public
                      </>
                    )}
                  </Badge>
                  {isFeatured ? <Badge variant="acid">Featured</Badge> : null}
                </div>

                <Link
                  href={`/events/${evt.slug}`}
                  className="inline-flex items-center gap-1.5 font-poster text-xl text-[var(--fg)] hover:text-[var(--orange)]"
                >
                  <span>{evt.title}</span>
                  <ExternalLink className="size-3.5 shrink-0" />
                </Link>

                <p className="text-xs text-[var(--fg-muted)]">
                  {EVENT_CATEGORY_LABELS[evt.category]} · {evt.area} ·{' '}
                  {evt.club_name || evt.organizer_name}
                </p>
              </div>

              <div className="flex items-center justify-between border-t border-[var(--line)] pt-3">
                <div className="flex gap-4 text-xs">
                  <span className="num font-bold text-[var(--fg)]">
                    {evt.sold_count}/{evt.max_capacity}
                  </span>
                  <span className="num font-bold text-[var(--acid)]">
                    {moneyAlways(evt.gmv_paise)}
                  </span>
                  <span className="num text-[var(--fg-muted)]">
                    {formatISTDate(evt.starts_at, { short: true })}
                  </span>
                </div>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setActiveEvent(evt)}
                  aria-label={`Manage ${evt.title}`}
                >
                  <MoreHorizontal className="size-4" />
                </Button>
              </div>
            </div>
          )
        })}
      </div>

      {/* Event Moderation Bottom Sheet */}
      <Sheet open={Boolean(activeEvent)} onOpenChange={(open) => !open && setActiveEvent(null)}>
        <SheetContent side="bottom">
          {activeEvent ? (
            <>
              <SheetHeader>
                <SheetTitle>{activeEvent.title}</SheetTitle>
                <SheetDescription>
                  {activeEvent.area} · {activeEvent.club_name || activeEvent.organizer_name}
                </SheetDescription>
              </SheetHeader>
              <div className="grid gap-2.5">
                {activeEvent.status !== 'published' && activeEvent.status !== 'completed' ? (
                  <Button
                    variant="primary"
                    fullWidth
                    loading={busyId === activeEvent.id}
                    onClick={() =>
                      void runEventAction(activeEvent.id, 'publish', `Published ${activeEvent.title}`)
                    }
                  >
                    Publish Event
                  </Button>
                ) : null}

                {Boolean(activeEvent.featured_until) &&
                new Date(activeEvent.featured_until as string).getTime() > Date.now() ? (
                  <Button
                    variant="outline"
                    fullWidth
                    loading={busyId === activeEvent.id}
                    onClick={() =>
                      void runEventAction(activeEvent.id, 'unfeature', `Unfeatured ${activeEvent.title}`)
                    }
                  >
                    Remove Featured Placement
                  </Button>
                ) : (
                  <Button
                    variant="inverted"
                    fullWidth
                    disabled={activeEvent.status === 'removed'}
                    loading={busyId === activeEvent.id}
                    onClick={() =>
                      void runEventAction(
                        activeEvent.id,
                        'feature',
                        `Featured ${activeEvent.title} for 7 days`
                      )
                    }
                  >
                    <Star className="size-4" />
                    Feature for 7 Days
                  </Button>
                )}

                {activeEvent.status !== 'removed' ? (
                  <Button
                    variant="destructive"
                    fullWidth
                    loading={busyId === activeEvent.id}
                    onClick={() =>
                      void runEventAction(activeEvent.id, 'remove', `Removed ${activeEvent.title}`)
                    }
                  >
                    <Trash2 className="size-4" />
                    Remove Event
                  </Button>
                ) : null}
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  )
}
