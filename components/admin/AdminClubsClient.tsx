'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, Search, ShieldOff, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useToast } from '@/components/ui/toast'
import { moneyAlways } from '@/lib/types'
import { postAdminAction } from './admin-client-api'
import type { AdminClubRow, AdminHostRow } from './admin-types'

function clubBadge(status: AdminClubRow['verification_status']) {
  if (status === 'verified') return <Badge variant="success">Verified</Badge>
  if (status === 'pending') return <Badge variant="warning">Pending KYC</Badge>
  if (status === 'suspended') return <Badge variant="destructive">Suspended</Badge>
  return <Badge variant="default">Rejected</Badge>
}

function hostBadge(host: AdminHostRow) {
  if (host.suspended) return <Badge variant="destructive">Suspended</Badge>
  if (host.verification_status === 'verified') return <Badge variant="success">Verified</Badge>
  if (host.verification_status === 'pending') return <Badge variant="warning">Pending</Badge>
  if (host.verification_status === 'rejected') return <Badge variant="destructive">Rejected</Badge>
  return <Badge variant="default">Unverified</Badge>
}

export function AdminClubsClient({
  clubs,
  hosts,
}: {
  clubs: AdminClubRow[]
  hosts: AdminHostRow[]
}) {
  const router = useRouter()
  const { toast } = useToast()
  const [query, setQuery] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [commissionEdits, setCommissionEdits] = useState<Record<string, string>>(() =>
    Object.fromEntries(clubs.map((c) => [c.id, String(c.commission_bps)]))
  )

  const q = query.trim().toLowerCase()
  const filteredClubs = clubs.filter(
    (c) =>
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.area.toLowerCase().includes(q) ||
      c.owner_name.toLowerCase().includes(q)
  )
  const filteredHosts = hosts.filter(
    (h) =>
      !q ||
      h.display_name.toLowerCase().includes(q) ||
      (h.username || '').toLowerCase().includes(q) ||
      h.area.toLowerCase().includes(q)
  )

  const pendingClubsCount = clubs.filter((c) => c.verification_status === 'pending').length
  const pendingHostsCount = hosts.filter((h) => h.verification_status === 'pending').length

  async function runAction(key: string, payload: Record<string, unknown>, message: string) {
    setBusyId(key)
    try {
      await postAdminAction(payload)
      toast({ title: message, variant: 'success' })
      router.refresh()
    } catch (err) {
      toast({
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Unable to apply update.',
        variant: 'destructive',
      })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="w-full sm:w-80">
          <Input
            aria-label="Search clubs or hosts"
            placeholder="Search club, host, or Mumbai area"
            value={query}
            leadingIcon={<Search className="size-4" />}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <p className="num text-xs text-[var(--fg-muted)]">
          {clubs.length} clubs ({pendingClubsCount} pending) · {hosts.length} hosts ({pendingHostsCount} pending)
        </p>
      </div>

      <Tabs defaultValue="clubs">
        <TabsList variant="underline">
          <TabsTrigger value="clubs">
            Club verification queue
            <span className="num text-xs text-[var(--fg-muted)]">({filteredClubs.length})</span>
          </TabsTrigger>
          <TabsTrigger value="hosts">
            Host verification queue
            <span className="num text-xs text-[var(--fg-muted)]">({filteredHosts.length})</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="clubs">
          <Panel className="overflow-hidden p-0">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-xs text-[var(--fg-muted)]">
                    <th className="px-5 py-3 font-medium">Club &amp; Owner</th>
                    <th className="px-4 py-3 font-medium">Plan</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 text-right font-medium">GMV</th>
                    <th className="px-4 py-3 font-medium">Commission (bps)</th>
                    <th className="px-5 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {filteredClubs.map((c) => {
                    const busy = busyId === c.id
                    const draftBps = commissionEdits[c.id] ?? String(c.commission_bps)
                    const bpsChanged = Number(draftBps) !== c.commission_bps
                    return (
                      <tr key={c.id}>
                        <td className="px-5 py-3">
                          <p className="font-medium text-[var(--fg)]">{c.name}</p>
                          <p className="text-xs text-[var(--fg-muted)]">
                            {c.area} · Owner: {c.owner_name}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-xs font-medium capitalize text-[var(--fg)]">
                            {c.subscription_tier} ({c.subscription_status})
                          </p>
                          <p className="num font-mono text-xs text-[var(--fg-muted)]">
                            {moneyAlways(c.monthly_fee_paise)}/mo
                          </p>
                        </td>
                        <td className="px-4 py-3">{clubBadge(c.verification_status)}</td>
                        <td className="num px-4 py-3 text-right font-mono text-xs text-[var(--fg)]">
                          {moneyAlways(c.gmv_paise)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={0}
                              max={5000}
                              step={50}
                              aria-label={`Commission bps for ${c.name}`}
                              value={draftBps}
                              onChange={(e) =>
                                setCommissionEdits((prev) => ({
                                  ...prev,
                                  [c.id]: e.target.value,
                                }))
                              }
                              className="num h-8 w-20 rounded-[var(--radius-sm)] border border-[var(--border-bright)] bg-[var(--bg)] px-2 font-mono text-xs text-[var(--fg)]"
                            />
                            <Button
                              size="sm"
                              variant={bpsChanged ? 'inverted' : 'outline'}
                              className="min-h-[32px] px-2.5"
                              disabled={busy || !bpsChanged}
                              onClick={() =>
                                runAction(
                                  c.id,
                                  {
                                    action: 'club-action',
                                    clubId: c.id,
                                    operation: 'update_commission',
                                    commissionBps: Number(draftBps),
                                  },
                                  `Updated ${c.name} commission to ${draftBps} bps`
                                )
                              }
                            >
                              Save
                            </Button>
                          </div>
                        </td>
                        <td className="px-5 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {c.verification_status !== 'verified' ? (
                              <Button
                                size="sm"
                                variant="outline"
                                className="min-h-[34px] px-2.5"
                                disabled={busy}
                                onClick={() =>
                                  runAction(
                                    c.id,
                                    { action: 'club-action', clubId: c.id, operation: 'approve' },
                                    `Verified ${c.name}`
                                  )
                                }
                              >
                                <Check className="size-3.5" />
                                Approve
                              </Button>
                            ) : null}
                            {c.verification_status === 'pending' ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="min-h-[34px] px-2.5"
                                disabled={busy}
                                onClick={() =>
                                  runAction(
                                    c.id,
                                    { action: 'club-action', clubId: c.id, operation: 'reject' },
                                    `Rejected ${c.name}`
                                  )
                                }
                              >
                                <X className="size-3.5" />
                                Reject
                              </Button>
                            ) : null}
                            {c.verification_status !== 'suspended' ? (
                              <Button
                                size="sm"
                                variant="destructive"
                                className="min-h-[34px] px-2.5"
                                disabled={busy}
                                onClick={() =>
                                  runAction(
                                    c.id,
                                    { action: 'club-action', clubId: c.id, operation: 'suspend' },
                                    `Suspended ${c.name}`
                                  )
                                }
                              >
                                <ShieldOff className="size-3.5" />
                                Suspend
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
        </TabsContent>

        <TabsContent value="hosts">
          <Panel className="overflow-hidden p-0">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-xs text-[var(--fg-muted)]">
                    <th className="px-5 py-3 font-medium">Host</th>
                    <th className="px-4 py-3 font-medium">Razorpay Route ID</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 text-right font-medium">Events</th>
                    <th className="px-4 py-3 text-right font-medium">Tickets sold</th>
                    <th className="px-5 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {filteredHosts.map((h) => {
                    const busy = busyId === h.id
                    return (
                      <tr key={h.id}>
                        <td className="px-5 py-3">
                          <p className="font-medium text-[var(--fg)]">{h.display_name}</p>
                          <p className="text-xs text-[var(--fg-muted)]">
                            {h.area} · {h.instagram || h.username || h.id}
                          </p>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-[var(--fg-muted)]">
                          {h.razorpay_account_id || '—'}
                        </td>
                        <td className="px-4 py-3">{hostBadge(h)}</td>
                        <td className="num px-4 py-3 text-right font-mono text-xs text-[var(--fg)]">
                          {h.events_count}
                        </td>
                        <td className="num px-4 py-3 text-right font-mono text-xs text-[var(--fg)]">
                          {h.tickets_sold.toLocaleString('en-IN')}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {h.verification_status !== 'verified' ? (
                              <Button
                                size="sm"
                                variant="outline"
                                className="min-h-[34px] px-2.5"
                                disabled={busy}
                                onClick={() =>
                                  runAction(
                                    h.id,
                                    { action: 'host-action', userId: h.id, operation: 'approve' },
                                    `Approved host ${h.display_name}`
                                  )
                                }
                              >
                                Approve
                              </Button>
                            ) : null}
                            {h.verification_status === 'pending' ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="min-h-[34px] px-2.5"
                                disabled={busy}
                                onClick={() =>
                                  runAction(
                                    h.id,
                                    { action: 'host-action', userId: h.id, operation: 'reject' },
                                    `Rejected host ${h.display_name}`
                                  )
                                }
                              >
                                Reject
                              </Button>
                            ) : null}
                            {h.suspended ? (
                              <Button
                                size="sm"
                                variant="outline"
                                className="min-h-[34px] px-2.5"
                                disabled={busy}
                                onClick={() =>
                                  runAction(
                                    h.id,
                                    { action: 'host-action', userId: h.id, operation: 'unsuspend' },
                                    `Unsuspended ${h.display_name}`
                                  )
                                }
                              >
                                Reinstate
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="destructive"
                                className="min-h-[34px] px-2.5"
                                disabled={busy}
                                onClick={() =>
                                  runAction(
                                    h.id,
                                    { action: 'host-action', userId: h.id, operation: 'suspend' },
                                    `Suspended ${h.display_name}`
                                  )
                                }
                              >
                                Suspend
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Panel>
        </TabsContent>
      </Tabs>
    </div>
  )
}
