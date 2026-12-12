'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ExternalLink, Globe, Lock, Search, Star, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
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
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="w-full sm:w-72">
            <Input
              aria-label="Search events"
              placeholder="Search title, organizer, club, area"
              value={query}
              leadingIcon={<Search className="size-4" />}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="w-44">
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

      <Panel className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] text-xs text-[var(--fg-muted)]">
                <th className="px-5 py-3 font-medium">Event</th>
                <th className="px-4 py-3 font-medium">Visibility</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 text-right font-medium">Sold / Cap</th>
                <th className="px-4 py-3 text-right font-medium">GMV</th>
                <th className="px-4 py-3 font-medium">Starts (IST)</th>
                <th className="px-5 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {filtered.map((evt) => {
                const isFeatured =
                  Boolean(evt.featured_until) &&
                  new Date(evt.featured_until as string).getTime() > Date.now()
                const busy = busyId === evt.id
                return (
                  <tr key={evt.id}>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/events/${evt.slug}`}
                          className="font-medium text-[var(--fg)] hover:underline"
                        >
                          {evt.title}
                        </Link>
                        <ExternalLink className="size-3 shrink-0 text-[var(--fg-muted)]" />
                      </div>
                      <p className="text-xs text-[var(--fg-muted)]">
                        {EVENT_CATEGORY_LABELS[evt.category]} · {evt.area} ·{' '}
                        {evt.club_name || evt.organizer_name}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="default">
                          {evt.is_private ? (
                            <>
                              <Lock className="size-3" />
                              Private
                            </>
                          ) : (
                            <>
                              <Globe className="size-3" />
                              Public
                            </>
                          )}
                        </Badge>
                        {evt.approval_required ? (
                          <Badge variant="outline">Approval</Badge>
                        ) : null}
                        {isFeatured ? <Badge variant="accent">Featured</Badge> : null}
                      </div>
                    </td>
                    <td className="px-4 py-3">{statusBadge(evt.status)}</td>
                    <td className="num px-4 py-3 text-right font-mono text-xs text-[var(--fg)]">
                      {evt.sold_count} / {evt.max_capacity}
                    </td>
                    <td className="num px-4 py-3 text-right font-mono text-xs text-[var(--fg)]">
                      {moneyAlways(evt.gmv_paise)}
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--fg-muted)] whitespace-nowrap">
                      {formatISTDate(evt.starts_at, { short: true })}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {evt.status !== 'published' && evt.status !== 'completed' ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="min-h-[34px] px-2.5"
                            disabled={busy}
                            onClick={() =>
                              runEventAction(evt.id, 'publish', `Published ${evt.title}`)
                            }
                          >
                            Publish
                          </Button>
                        ) : null}
                        {isFeatured ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="min-h-[34px] px-2.5"
                            disabled={busy}
                            onClick={() =>
                              runEventAction(evt.id, 'unfeature', `Unfeatured ${evt.title}`)
                            }
                          >
                            Unfeature
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            className="min-h-[34px] px-2.5"
                            disabled={busy || evt.status === 'removed'}
                            onClick={() =>
                              runEventAction(
                                evt.id,
                                'feature',
                                `Featured ${evt.title} for 7 days`
                              )
                            }
                          >
                            <Star className="size-3.5" />
                            Feature
                          </Button>
                        )}
                        {evt.status !== 'removed' ? (
                          <Button
                            size="sm"
                            variant="destructive"
                            className="min-h-[34px] px-2.5"
                            disabled={busy}
                            onClick={() =>
                              runEventAction(evt.id, 'remove', `Removed ${evt.title}`)
                            }
                          >
                            <Trash2 className="size-3.5" />
                            Remove
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  )
}
