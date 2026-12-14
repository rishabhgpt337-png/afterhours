'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, MoreHorizontal, Search, ShieldAlert, Trash2, X } from 'lucide-react'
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
  const [activeReport, setActiveReport] = useState<AdminReportRow | null>(null)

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
      setActiveReport(null)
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
      <TabsList variant="pill">
        <TabsTrigger value="reports">Reports ({reports.length})</TabsTrigger>
        <TabsTrigger value="audit">Audit Log ({auditLogs.length})</TabsTrigger>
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
            Showing {filteredReports.length} of {reports.length}
          </p>
        </div>

        {filteredReports.length === 0 ? (
          <div className="rounded-[var(--radius-card)] border border-dashed border-[var(--border-bright)] p-8 text-center text-sm text-[var(--fg-muted)]">
            No reports match this status.
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {filteredReports.map((rep) => {
              const targetLabel =
                rep.event_title || rep.club_name || rep.target_user_name || 'Platform'
              return (
                <div
                  key={rep.id}
                  className="flex flex-col justify-between gap-3 rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {reportBadge(rep.status)}
                        <span className="num text-xs text-[var(--fg-muted)]">
                          {formatISTDate(rep.created_at, { short: true })}
                        </span>
                      </div>
                      <p className="font-bold text-[var(--fg)]">{rep.reason}</p>
                      <p className="text-xs text-[var(--fg-muted)]">
                        {rep.details || 'No additional details.'}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setActiveReport(rep)}
                      aria-label={`Moderate report ${rep.id}`}
                    >
                      <MoreHorizontal className="size-4" />
                    </Button>
                  </div>

                  <p className="border-t border-[var(--line)] pt-2 text-xs text-[var(--fg-muted)]">
                    Target: <strong className="text-[var(--fg)]">{targetLabel}</strong> · By{' '}
                    {rep.reporter_name}
                  </p>
                </div>
              )
            })}
          </div>
        )}
      </TabsContent>

      <TabsContent value="audit" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="w-full sm:w-80">
            <Input
              aria-label="Search audit log"
              placeholder="Search action, actor, or entity"
              value={auditQuery}
              leadingIcon={<Search className="size-4" />}
              onChange={(e) => setAuditQuery(e.target.value)}
            />
          </div>
          <p className="num text-xs text-[var(--fg-muted)]">
            {filteredAudits.length} records
          </p>
        </div>

        <div className="grid gap-2.5">
          {filteredAudits.map((row) => (
            <div
              key={row.id}
              className="flex flex-col justify-between gap-1.5 rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg-elevated)] p-3.5 sm:flex-row sm:items-center"
            >
              <div className="min-w-0">
                <p className="font-mono text-xs font-bold text-[var(--acid)]">
                  #{row.id} · {row.action}
                </p>
                <p className="text-xs text-[var(--fg)]">
                  {row.actor_name || 'System'} →{' '}
                  <span className="font-mono text-[var(--fg-muted)]">
                    {row.entity_type}:{row.entity_id}
                  </span>
                </p>
              </div>
              <span className="num shrink-0 text-xs text-[var(--fg-muted)]">
                {formatISTDate(row.created_at, { short: true })}
              </span>
            </div>
          ))}
        </div>
      </TabsContent>

      <Sheet open={Boolean(activeReport)} onOpenChange={(open) => !open && setActiveReport(null)}>
        <SheetContent side="bottom">
          {activeReport ? (
            <>
              <SheetHeader>
                <SheetTitle>{activeReport.reason}</SheetTitle>
                <SheetDescription>
                  Target: {activeReport.event_title || activeReport.club_name || activeReport.target_user_name || 'Platform'}
                </SheetDescription>
              </SheetHeader>
              <p className="text-sm text-[var(--fg-muted)]">
                {activeReport.details || 'No additional details.'}
              </p>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {activeReport.status === 'open' ? (
                  <Button
                    variant="outline"
                    loading={busyId === activeReport.id}
                    onClick={() =>
                      void runReportAction(
                        activeReport.id,
                        'investigate',
                        `Marked ${activeReport.id} investigating`
                      )
                    }
                  >
                    <ShieldAlert className="size-4" /> Investigate
                  </Button>
                ) : null}
                {activeReport.status !== 'resolved' && activeReport.status !== 'dismissed' ? (
                  <>
                    <Button
                      variant="primary"
                      loading={busyId === activeReport.id}
                      onClick={() =>
                        void runReportAction(activeReport.id, 'resolve', `Resolved ${activeReport.id}`)
                      }
                    >
                      <Check className="size-4" /> Resolve
                    </Button>
                    <Button
                      variant="outline"
                      loading={busyId === activeReport.id}
                      onClick={() =>
                        void runReportAction(activeReport.id, 'dismiss', `Dismissed ${activeReport.id}`)
                      }
                    >
                      <X className="size-4" /> Dismiss
                    </Button>
                  </>
                ) : null}
                {activeReport.event_id && activeReport.event_status !== 'removed' ? (
                  <Button
                    variant="destructive"
                    loading={busyId === activeReport.id}
                    onClick={() =>
                      void runReportAction(
                        activeReport.id,
                        'remove_target_event',
                        `Removed target event and resolved ${activeReport.id}`
                      )
                    }
                  >
                    <Trash2 className="size-4" /> Remove Target Event
                  </Button>
                ) : null}
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </Tabs>
  )
}
