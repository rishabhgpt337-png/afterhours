'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Flag,
  ShieldCheck,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/card'
import { StatCard, StatStrip } from '@/components/ui/stat-card'
import { useToast } from '@/components/ui/toast'
import { formatISTDate, formatRelativeOrIST, moneyAlways } from '@/lib/types'
import { cn } from '@/lib/utils'
import { postAdminAction } from './admin-client-api'
import type { AdminOverviewPayload } from './admin-types'

type ChartMetric = 'gmvInr' | 'tickets' | 'revenueInr'

const METRIC_LABELS: Record<ChartMetric, string> = {
  gmvInr: 'GMV (INR)',
  tickets: 'Tickets sold',
  revenueInr: 'Commission (INR)',
}

export function AdminOverviewClient({ data }: { data: AdminOverviewPayload }) {
  const router = useRouter()
  const { toast } = useToast()
  const [metric, setMetric] = useState<ChartMetric>('gmvInr')
  const [busyId, setBusyId] = useState<string | null>(null)

  const { stats, dailySeries, revenueMix, pendingClubs, pendingHosts, openReports, pendingPayouts, recentActivity } =
    data

  const totalMixPaise = revenueMix.reduce((sum, item) => sum + item.amountPaise, 0)

  async function quickAction(key: string, payload: Record<string, unknown>, successMsg: string) {
    setBusyId(key)
    try {
      await postAdminAction(payload)
      toast({ title: successMsg, variant: 'success' })
      router.refresh()
    } catch (err) {
      toast({
        title: 'Action failed',
        description: err instanceof Error ? err.message : 'Unable to apply update.',
        variant: 'destructive',
      })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-6">
      {/* Primary KPI Strip */}
      <StatStrip columns={4}>
        <StatCard
          bordered={false}
          lead
          label="Platform GMV"
          value={moneyAlways(stats.totalGmvPaise)}
          delta={`${stats.totalTicketsSold.toLocaleString('en-IN')} tickets`}
          deltaWindow="confirmed across Mumbai"
          deltaTone="neutral"
        />
        <StatCard
          bordered={false}
          label="Commission revenue"
          value={moneyAlways(stats.platformRevenuePaise)}
          delta={`${stats.publishedEvents} live events`}
          deltaTone="positive"
        />
        <StatCard
          bordered={false}
          label="Active club MRR"
          value={moneyAlways(stats.subscriptionMrrPaise)}
          delta={`${stats.totalClubs} clubs · ${stats.totalUsers} users`}
          deltaTone="neutral"
        />
        <StatCard
          bordered={false}
          label="Action queues"
          value={stats.pendingVerifications + stats.openReports}
          unit="items"
          delta={`${stats.pendingVerifications} KYC · ${stats.openReports} reports`}
          deltaTone={stats.pendingVerifications + stats.openReports > 0 ? 'negative' : 'neutral'}
        />
      </StatStrip>

      {/* Row 1: Growth Chart (2/3) + Revenue Mix (1/3) */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel className="lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--fg)]">
                14-day platform volume
              </h2>
              <p className="text-xs text-[var(--fg-muted)]">
                Confirmed ticket &amp; VIP table orders in IST
              </p>
            </div>
            <div className="inline-flex rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] p-0.5">
              {(Object.keys(METRIC_LABELS) as ChartMetric[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setMetric(key)}
                  className={cn(
                    'min-h-[32px] rounded-[6px] px-2.5 text-xs font-medium transition-colors',
                    metric === key
                      ? 'bg-[var(--bg-raised)] text-[var(--fg)]'
                      : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
                  )}
                >
                  {METRIC_LABELS[key]}
                </button>
              ))}
            </div>
          </div>

          <div className="h-[220px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              {metric === 'tickets' ? (
                <BarChart data={dailySeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="#222222" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#888888', fontSize: 11 }}
                    axisLine={{ stroke: '#2a2a2a' }}
                    tickLine={false}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    tick={{ fill: '#888888', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={42}
                    allowDecimals={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                    contentStyle={{
                      backgroundColor: '#141414',
                      border: '1px solid #2e2e2e',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#fafafa',
                    }}
                    formatter={(val) => [`${Number(val ?? 0).toLocaleString('en-IN')} tickets`, 'Volume']}
                  />
                  <Bar dataKey="tickets" fill="var(--accent)" radius={[3, 3, 0, 0]} maxBarSize={28} />
                </BarChart>
              ) : (
                <LineChart data={dailySeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="#222222" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#888888', fontSize: 11 }}
                    axisLine={{ stroke: '#2a2a2a' }}
                    tickLine={false}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    tick={{ fill: '#888888', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={54}
                    tickFormatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#141414',
                      border: '1px solid #2e2e2e',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#fafafa',
                    }}
                    formatter={(val) => [
                      `₹${Number(val ?? 0).toLocaleString('en-IN')}`,
                      METRIC_LABELS[metric],
                    ]}
                  />
                  <Line
                    type="linear"
                    dataKey={metric}
                    stroke="var(--accent)"
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 4, fill: 'var(--accent)' }}
                  />
                </LineChart>
              )}
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[var(--fg)]">Revenue mix</h2>
              <Link
                href="/admin/finance"
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]"
              >
                Finance
                <ArrowUpRight className="size-3.5" />
              </Link>
            </div>
            <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
              Platform fees &amp; recurring SaaS MRR
            </p>

            <div className="mt-5 space-y-4">
              {revenueMix.map((row, idx) => {
                const share = totalMixPaise > 0 ? Math.round((row.amountPaise / totalMixPaise) * 100) : 0
                return (
                  <div key={row.source} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-medium text-[var(--fg)]">{row.source}</span>
                      <span className="num font-mono text-[var(--fg)]">
                        {moneyAlways(row.amountPaise)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-raised)]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(share, row.amountPaise > 0 ? 4 : 0)}%`,
                          backgroundColor: idx === 0 ? 'var(--accent)' : idx === 1 ? '#a3a3a3' : '#525252',
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[var(--fg-muted)]">
                      <span>{row.ordersCount} active items</span>
                      <span className="num">{share}% share</span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="mt-5 border-t border-[var(--border)] pt-3.5 text-xs text-[var(--fg-muted)]">
            <div className="flex items-center justify-between">
              <span>Pending payout hold</span>
              <span className="num font-mono font-medium text-[var(--fg)]">
                {moneyAlways(stats.pendingPayoutsPaise)}
              </span>
            </div>
          </div>
        </Panel>
      </div>

      {/* Row 2: Three Operational Queues */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Pending Hosts & Clubs */}
        <Panel className="flex flex-col">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-[var(--fg-muted)]" strokeWidth={1.5} />
              <h2 className="text-sm font-semibold text-[var(--fg)]">Verification queue</h2>
            </div>
            <Link
              href="/admin/clubs"
              className="text-xs font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]"
            >
              View all
            </Link>
          </div>
          <div className="divide-y divide-[var(--border)]">
            {pendingClubs.length === 0 && pendingHosts.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--fg-muted)]">
                All clubs and hosts verified.
              </p>
            ) : (
              <>
                {pendingClubs.map((club) => (
                  <div key={club.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[var(--fg)]">{club.name}</p>
                      <p className="truncate text-xs text-[var(--fg-muted)]">
                        Club · {club.area}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="min-h-[32px] px-2.5"
                      loading={busyId === club.id}
                      onClick={() =>
                        quickAction(
                          club.id,
                          { action: 'club-action', clubId: club.id, operation: 'approve' },
                          `Verified ${club.name}`
                        )
                      }
                    >
                      Approve
                    </Button>
                  </div>
                ))}
                {pendingHosts.map((host) => (
                  <div key={host.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[var(--fg)]">
                        {host.display_name}
                      </p>
                      <p className="truncate text-xs text-[var(--fg-muted)]">
                        Host · {host.instagram || host.area}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="min-h-[32px] px-2.5"
                      loading={busyId === host.id}
                      onClick={() =>
                        quickAction(
                          host.id,
                          { action: 'host-action', userId: host.id, operation: 'approve' },
                          `Verified host ${host.display_name}`
                        )
                      }
                    >
                      Approve
                    </Button>
                  </div>
                ))}
              </>
            )}
          </div>
        </Panel>

        {/* Open Reports */}
        <Panel className="flex flex-col">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Flag className="size-4 text-[var(--fg-muted)]" strokeWidth={1.5} />
              <h2 className="text-sm font-semibold text-[var(--fg)]">Flagged reports</h2>
            </div>
            <Link
              href="/admin/reports"
              className="text-xs font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]"
            >
              View all
            </Link>
          </div>
          <div className="divide-y divide-[var(--border)]">
            {openReports.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--fg-muted)]">
                No open safety reports.
              </p>
            ) : (
              openReports.map((rep) => (
                <div key={rep.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[var(--fg)]">{rep.reason}</p>
                    <p className="truncate text-xs text-[var(--fg-muted)]">
                      {rep.event_title || rep.club_name || rep.target_user_name || 'Platform'} · by{' '}
                      {rep.reporter_name}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="min-h-[32px] px-2.5"
                    loading={busyId === rep.id}
                    onClick={() =>
                      quickAction(
                        rep.id,
                        { action: 'report-action', reportId: rep.id, operation: 'resolve' },
                        `Resolved report ${rep.id}`
                      )
                    }
                  >
                    Resolve
                  </Button>
                </div>
              ))
            )}
          </div>
        </Panel>

        {/* Payout Release Queue */}
        <Panel className="flex flex-col">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="size-4 text-[var(--fg-muted)]" strokeWidth={1.5} />
              <h2 className="text-sm font-semibold text-[var(--fg)]">Pending payouts</h2>
            </div>
            <Link
              href="/admin/finance"
              className="text-xs font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]"
            >
              View all
            </Link>
          </div>
          <div className="divide-y divide-[var(--border)]">
            {pendingPayouts.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--fg-muted)]">
                No payouts waiting for release.
              </p>
            ) : (
              pendingPayouts.map((pay) => (
                <div key={pay.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[var(--fg)]">
                      {pay.club_name || pay.recipient_name}
                    </p>
                    <p className="num truncate font-mono text-xs text-[var(--fg-muted)]">
                      {moneyAlways(pay.amount_paise)} · {pay.status}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="min-h-[32px] px-2.5"
                    loading={busyId === pay.id}
                    onClick={() =>
                      quickAction(
                        pay.id,
                        { action: 'payout-action', payoutId: pay.id, operation: 'approve' },
                        `Approved payout ${pay.id}`
                      )
                    }
                  >
                    Release
                  </Button>
                </div>
              ))
            )}
          </div>
        </Panel>
      </div>

      {/* Row 3: Recent Audit & Platform Ledger Feed (15+ rows) */}
      <Panel className="overflow-hidden p-0">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--fg)]">
              Recent audit &amp; ledger activity
            </h2>
            <p className="text-xs text-[var(--fg-muted)]">
              Latest {recentActivity.length} immutable platform actions and settlement events
            </p>
          </div>
          <Link
            href="/admin/reports?tab=audit"
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]"
          >
            Full audit log
            <ArrowUpRight className="size-3.5" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] text-xs font-normal text-[var(--fg-muted)]">
                <th className="px-5 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium">Actor</th>
                <th className="px-4 py-3 font-medium">Entity</th>
                <th className="px-4 py-3 font-medium">Details</th>
                <th className="px-5 py-3 text-right font-medium">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {recentActivity.map((row) => (
                <tr key={`${row.source ?? 'audit'}-${row.id}`}>
                  <td className="px-5 py-3 font-mono text-xs text-[var(--fg)]">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="size-3.5 text-[var(--fg-muted)]" />
                      {row.action}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-[var(--fg)]">
                    {row.actor_name || 'System'}
                    {row.actor_role ? (
                      <span className="ml-1.5 text-[var(--fg-muted)]">({row.actor_role})</span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant="default" className="font-mono text-[11px]">
                      {row.entity_type}:{row.entity_id.slice(0, 14)}
                    </Badge>
                  </td>
                  <td className="max-w-[280px] truncate px-4 py-3 font-mono text-xs text-[var(--fg-muted)]">
                    {Object.keys(row.metadata || {}).length
                      ? JSON.stringify(row.metadata)
                      : '—'}
                  </td>
                  <td
                    className="num px-5 py-3 text-right text-xs text-[var(--fg-muted)]"
                    title={formatISTDate(row.created_at)}
                  >
                    {formatRelativeOrIST(row.created_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  )
}
