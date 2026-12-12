'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, Search, ShieldAlert, Trash2, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useToast } from '@/components/ui/toast'
import { formatISTDate } from '@/lib/types'
import { postAdminAction } from './admin-client-api'
import type { AdminAuditRow, AdminReportRow } from './admin-types'

function reportBadge(status: AdminReportRow['status']) {
  if (status === 'open') return <Badge variant="destructive">Open</Badge>
  if (status === 'investigating') return <Badge variant="warning">Investigating</Badge>
  if (status === 'resolved') return <Badge variant="success">Resolved</Badge>
  return <Badge variant="default">Dismissed</Badge>
}

export function AdminReportsClient({
  reports,
  auditLogs,
  initialTab = 'reports',
}: {
  reports: AdminReportRow[]
  auditLogs: AdminAuditRow[]
  initialTab?: 'reports' | 'audit'
}) {
  const router = useRouter()
  const { toast } = useToast()
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [auditQuery, setAuditQuery] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  const filteredReports = useMemo(
    () => reports.filter((r) => statusFilter === 'all' || r.status === statusFilter),
    [reports, statusFilter]
  )

  const filteredAudits = useMemo(() => {
    const q = auditQuery.trim().toLowerCase()
    if (!q) return auditLogs
    return auditLogs.filter(
      (a) =>
        a.action.toLowerCase().includes(q) ||
        a.entity_type.toLowerCase().includes(q) ||
        a.entity_id.toLowerCase().includes(q) ||
        (a.actor_name || '').toLowerCase().includes(q)
    )
  }, [auditLogs, auditQuery])

  async function runReportAction(
    reportId: string,
    operation: 'investigate' | 'resolve' | 'dismiss' | 'remove_target_event',
    msg: string
  ) {
    setBusyId(reportId)
    try {
      await postAdminAction({ action: 'report-action', reportId, operation })
      toast({ title: msg, variant: 'success' })
      router.refresh()
    } catch (err) {
      toast({
        title: 'Moderation failed',
        description: err instanceof Error ? err.message : 'Unable to update report.',
        variant: 'destructive',
      })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <Tabs defaultValue={initialTab}>
      <TabsList variant="underline">
        <TabsTrigger value="reports">
          Safety reports
          <span className="num text-xs text-[var(--fg-muted)]">({reports.length})</span>
        </TabsTrigger>
        <TabsTrigger value="audit">
          Audit log
          <span className="num text-xs text-[var(--fg-muted)]">({auditLogs.length})</span>
        </TabsTrigger>
      </TabsList>

      <TabsContent value="reports" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="w-44">
            <Select
              aria-label="Filter reports by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: 'all', label: 'All statuses' },
                { value: 'open', label: 'Open' },
                { value: 'investigating', label: 'Investigating' },
                { value: 'resolved', label: 'Resolved' },
                { value: 'dismissed', label: 'Dismissed' },
              ]}
            />
          </div>
          <p className="num text-xs text-[var(--fg-muted)]">
            Showing {filteredReports.length} of {reports.length} reports
          </p>
        </div>

        <Panel className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-xs text-[var(--fg-muted)]">
                  <th className="px-5 py-3 font-medium">Reason &amp; Details</th>
                  <th className="px-4 py-3 font-medium">Target</th>
                  <th className="px-4 py-3 font-medium">Reporter</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Reported</th>
                  <th className="px-5 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {filteredReports.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-sm text-[var(--fg-muted)]">
                      No reports match this status filter.
                    </td>
                  </tr>
                ) : (
                  filteredReports.map((rep) => {
                    const busy = busyId === rep.id
                    const targetLabel =
                      rep.event_title || rep.club_name || rep.target_user_name || 'Platform'
                    return (
                      <tr key={rep.id}>
                        <td className="max-w-[300px] px-5 py-3">
                          <p className="font-medium text-[var(--fg)]">{rep.reason}</p>
                          <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
                            {rep.details || 'No additional details.'}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-xs font-medium text-[var(--fg)]">{targetLabel}</p>
                          {rep.event_status ? (
                            <p className="text-[11px] text-[var(--fg-muted)]">
                              Event status: {rep.event_status}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 text-xs text-[var(--fg-muted)]">
                          {rep.reporter_name}
                        </td>
                        <td className="px-4 py-3">{reportBadge(rep.status)}</td>
                        <td className="px-4 py-3 text-xs text-[var(--fg-muted)] whitespace-nowrap">
                          {formatISTDate(rep.created_at, { short: true })}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            {rep.status === 'open' ? (
                              <Button
                                size="sm"
                                variant="outline"
                                className="min-h-[34px] px-2.5"
                                disabled={busy}
                                onClick={() =>
                                  runReportAction(
                                    rep.id,
                                    'investigate',
                                    `Marked ${rep.id} investigating`
                                  )
                                }
                              >
                                <ShieldAlert className="size-3.5" />
                                Investigate
                              </Button>
                            ) : null}
                            {rep.status !== 'resolved' && rep.status !== 'dismissed' ? (
                              <>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="min-h-[34px] px-2.5"
                                  disabled={busy}
                                  onClick={() =>
                                    runReportAction(rep.id, 'resolve', `Resolved ${rep.id}`)
                                  }
                                >
                                  <Check className="size-3.5" />
                                  Resolve
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="min-h-[34px] px-2.5"
                                  disabled={busy}
                                  onClick={() =>
                                    runReportAction(rep.id, 'dismiss', `Dismissed ${rep.id}`)
                                  }
                                >
                                  <X className="size-3.5" />
                                  Dismiss
                                </Button>
                              </>
                            ) : null}
                            {rep.event_id && rep.event_status !== 'removed' ? (
                              <Button
                                size="sm"
                                variant="destructive"
                                className="min-h-[34px] px-2.5"
                                disabled={busy}
                                onClick={() =>
                                  runReportAction(
                                    rep.id,
                                    'remove_target_event',
                                    `Removed target event and resolved ${rep.id}`
                                  )
                                }
                              >
                                <Trash2 className="size-3.5" />
                                Remove Target Event
                              </Button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      </TabsContent>

      <TabsContent value="audit" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="w-full sm:w-80">
            <Input
              aria-label="Search audit log"
              placeholder="Search action, actor, or entity ID"
              value={auditQuery}
              leadingIcon={<Search className="size-4" />}
              onChange={(e) => setAuditQuery(e.target.value)}
            />
          </div>
          <p className="num text-xs text-[var(--fg-muted)]">
            Showing {filteredAudits.length} audit log records
          </p>
        </div>

        <Panel className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-xs text-[var(--fg-muted)]">
                  <th className="px-5 py-3 font-medium">ID</th>
                  <th className="px-4 py-3 font-medium">Action</th>
                  <th className="px-4 py-3 font-medium">Actor</th>
                  <th className="px-4 py-3 font-medium">Entity</th>
                  <th className="px-4 py-3 font-medium">Metadata</th>
                  <th className="px-5 py-3 text-right font-medium">Timestamp (IST)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {filteredAudits.map((row) => (
                  <tr key={row.id}>
                    <td className="num px-5 py-3 font-mono text-xs text-[var(--fg-muted)]">
                      #{row.id}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[var(--fg)]">{row.action}</td>
                    <td className="px-4 py-3 text-xs text-[var(--fg)]">
                      {row.actor_name || 'System'}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[var(--fg-muted)]">
                      {row.entity_type}:{row.entity_id}
                    </td>
                    <td className="max-w-[260px] truncate px-4 py-3 font-mono text-xs text-[var(--fg-muted)]">
                      {Object.keys(row.metadata || {}).length ? JSON.stringify(row.metadata) : '—'}
                    </td>
                    <td className="px-5 py-3 text-right text-xs text-[var(--fg-muted)] whitespace-nowrap">
                      {formatISTDate(row.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </TabsContent>
    </Tabs>
  )
}
