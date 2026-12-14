'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, MoreHorizontal, Search, ShieldOff, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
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
  const [activeClub, setActiveClub] = useState<AdminClubRow | null>(null)
  const [activeHost, setActiveHost] = useState<AdminHostRow | null>(null)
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

  async function runAction(key: string, payload: Record<string, unknown>, message: string) {
    setBusyId(key)
    try {
      await postAdminAction(payload)
      toast({ title: message, variant: 'success' })
      setActiveClub(null)
      setActiveHost(null)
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
            placeholder="Search club, host, or area"
            value={query}
            leadingIcon={<Search className="size-4" />}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <p className="num text-xs text-[var(--fg-muted)]">
          {clubs.length} clubs · {hosts.length} hosts
        </p>
      </div>

      <Tabs defaultValue="clubs">
        <TabsList variant="pill">
          <TabsTrigger value="clubs">Clubs ({filteredClubs.length})</TabsTrigger>
          <TabsTrigger value="hosts">Hosts ({filteredHosts.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="clubs">
          <div className="grid gap-3 md:grid-cols-2">
            {filteredClubs.map((c) => (
              <div
                key={c.id}
                className="flex flex-col justify-between gap-3 rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-poster text-xl text-[var(--fg)]">{c.name}</h3>
                      {clubBadge(c.verification_status)}
                    </div>
                    <p className="text-xs text-[var(--fg-muted)]">
                      {c.area} · Owner: {c.owner_name}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setActiveClub(c)}
                    aria-label={`Manage ${c.name}`}
                  >
                    <MoreHorizontal className="size-4" />
                  </Button>
                </div>

                <div className="flex items-center justify-between border-t border-[var(--line)] pt-2.5 text-xs">
                  <span className="capitalize text-[var(--fg-muted)]">
                    {c.subscription_tier} · {c.commission_bps} bps
                  </span>
                  <span className="num font-bold text-[var(--acid)]">
                    GMV {moneyAlways(c.gmv_paise)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="hosts">
          <div className="grid gap-3 md:grid-cols-2">
            {filteredHosts.map((h) => (
              <div
                key={h.id}
                className="flex flex-col justify-between gap-3 rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-poster text-xl text-[var(--fg)]">{h.display_name}</h3>
                      {hostBadge(h)}
                    </div>
                    <p className="truncate text-xs text-[var(--fg-muted)]">
                      {h.area} · {h.instagram || h.username || h.id}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setActiveHost(h)}
                    aria-label={`Manage ${h.display_name}`}
                  >
                    <MoreHorizontal className="size-4" />
                  </Button>
                </div>

                <div className="flex items-center justify-between border-t border-[var(--line)] pt-2.5 text-xs">
                  <span className="num text-[var(--fg-muted)]">
                    {h.events_count} events · {h.tickets_sold} sold
                  </span>
                  <span className="font-mono text-[var(--fg-muted)]">
                    {h.razorpay_account_id || 'No Route ID'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      {/* Club Action Bottom Sheet */}
      <Sheet open={Boolean(activeClub)} onOpenChange={(open) => !open && setActiveClub(null)}>
        <SheetContent side="bottom">
          {activeClub ? (
            <>
              <SheetHeader>
                <SheetTitle>{activeClub.name}</SheetTitle>
                <SheetDescription>
                  {activeClub.area} · Owner: {activeClub.owner_name}
                </SheetDescription>
              </SheetHeader>
              <div className="grid gap-4">
                <div className="flex items-end gap-2">
                  <Input
                    label="Commission (bps)"
                    type="number"
                    min={0}
                    max={5000}
                    step={50}
                    value={commissionEdits[activeClub.id] ?? String(activeClub.commission_bps)}
                    onChange={(e) =>
                      setCommissionEdits((prev) => ({ ...prev, [activeClub.id]: e.target.value }))
                    }
                    containerClassName="flex-1"
                  />
                  <Button
                    variant="inverted"
                    loading={busyId === activeClub.id}
                    onClick={() =>
                      void runAction(
                        activeClub.id,
                        {
                          action: 'club-action',
                          clubId: activeClub.id,
                          operation: 'update_commission',
                          commissionBps: Number(
                            commissionEdits[activeClub.id] ?? activeClub.commission_bps
                          ),
                        },
                        `Updated ${activeClub.name} commission`
                      )
                    }
                  >
                    Save bps
                  </Button>
                </div>

                <div className="grid gap-2 sm:grid-cols-3">
                  {activeClub.verification_status !== 'verified' ? (
                    <Button
                      variant="primary"
                      loading={busyId === activeClub.id}
                      onClick={() =>
                        void runAction(
                          activeClub.id,
                          { action: 'club-action', clubId: activeClub.id, operation: 'approve' },
                          `Verified ${activeClub.name}`
                        )
                      }
                    >
                      <Check className="size-4" /> Approve
                    </Button>
                  ) : null}
                  {activeClub.verification_status === 'pending' ? (
                    <Button
                      variant="outline"
                      loading={busyId === activeClub.id}
                      onClick={() =>
                        void runAction(
                          activeClub.id,
                          { action: 'club-action', clubId: activeClub.id, operation: 'reject' },
                          `Rejected ${activeClub.name}`
                        )
                      }
                    >
                      <X className="size-4" /> Reject
                    </Button>
                  ) : null}
                  {activeClub.verification_status !== 'suspended' ? (
                    <Button
                      variant="destructive"
                      loading={busyId === activeClub.id}
                      onClick={() =>
                        void runAction(
                          activeClub.id,
                          { action: 'club-action', clubId: activeClub.id, operation: 'suspend' },
                          `Suspended ${activeClub.name}`
                        )
                      }
                    >
                      <ShieldOff className="size-4" /> Suspend
                    </Button>
                  ) : null}
                </div>
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>

      {/* Host Action Bottom Sheet */}
      <Sheet open={Boolean(activeHost)} onOpenChange={(open) => !open && setActiveHost(null)}>
        <SheetContent side="bottom">
          {activeHost ? (
            <>
              <SheetHeader>
                <SheetTitle>{activeHost.display_name}</SheetTitle>
                <SheetDescription>
                  {activeHost.area} · {activeHost.instagram || activeHost.username || activeHost.id}
                </SheetDescription>
              </SheetHeader>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {activeHost.verification_status !== 'verified' ? (
                  <Button
                    variant="primary"
                    loading={busyId === activeHost.id}
                    onClick={() =>
                      void runAction(
                        activeHost.id,
                        { action: 'host-action', userId: activeHost.id, operation: 'approve' },
                        `Approved ${activeHost.display_name}`
                      )
                    }
                  >
                    Approve Host
                  </Button>
                ) : null}
                {activeHost.verification_status === 'pending' ? (
                  <Button
                    variant="outline"
                    loading={busyId === activeHost.id}
                    onClick={() =>
                      void runAction(
                        activeHost.id,
                        { action: 'host-action', userId: activeHost.id, operation: 'reject' },
                        `Rejected ${activeHost.display_name}`
                      )
                    }
                  >
                    Reject Host
                  </Button>
                ) : null}
                {activeHost.suspended ? (
                  <Button
                    variant="inverted"
                    loading={busyId === activeHost.id}
                    onClick={() =>
                      void runAction(
                        activeHost.id,
                        { action: 'host-action', userId: activeHost.id, operation: 'unsuspend' },
                        `Unsuspended ${activeHost.display_name}`
                      )
                    }
                  >
                    Reinstate
                  </Button>
                ) : (
                  <Button
                    variant="destructive"
                    loading={busyId === activeHost.id}
                    onClick={() =>
                      void runAction(
                        activeHost.id,
                        { action: 'host-action', userId: activeHost.id, operation: 'suspend' },
                        `Suspended ${activeHost.display_name}`
                      )
                    }
                  >
                    Suspend Host
                  </Button>
                )}
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  )
}
