'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowUpRight, CheckCircle2, Clock, Flag, ShieldCheck } from 'lucide-react'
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
  gmvInr: 'GMV (₹)',
  tickets: 'Tickets',
  revenueInr: 'Cut (₹)',
}

export function AdminOverviewClient({ data }: { data: AdminOverviewPayload }) {
  const router = useRouter()
  const { toast } = useToast()
  const [metric, setMetric] = useState<ChartMetric>('gmvInr')
  const [busyId, setBusyId] = useState<string | null>(null)

  const {
    stats,
    dailySeries,
    revenueMix,
    pendingClubs,
    pendingHosts,
    openReports,
    pendingPayouts,
    recentActivity,
  } = data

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
      <StatStrip columns={4}>
        <StatCard
          bordered={false}
          lead
          label="Platform GMV"
          value={moneyAlways(stats.totalGmvPaise)}
          delta={`${stats.totalTicketsSold.toLocaleString('en-IN')} passes`}
          deltaTone="neutral"
        />
        <StatCard
          bordered={false}
          label="Commission"
          value={moneyAlways(stats.platformRevenuePaise)}
          delta={`${stats.publishedEvents} live flyers`}
          deltaTone="positive"
        />
        <StatCard
          bordered={false}
          label="Club MRR"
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

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel className="lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-poster text-xl text-[var(--fg)]">14-DAY VOLUME</h2>
              <p className="text-xs text-[var(--fg-muted)]">Confirmed orders in IST</p>
            </div>
            <div className="inline-flex rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg)] p-0.5">
              {(Object.keys(METRIC_LABELS) as ChartMetric[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setMetric(key)}
                  className={cn(
                    'min-h-[36px] rounded-[4px] px-2.5 text-xs font-bold transition-colors',
                    metric === key
                      ? 'bg-[var(--orange)] text-[var(--ink)]'
                      : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
                  )}
                >
                  {METRIC_LABELS[key]}
                </button>
              ))}
            </div>
          </div>

          <div className="h-[210px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              {metric === 'tickets' ? (
                <BarChart data={dailySeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="rgba(255,255,255,0.1)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#A9A39A', fontSize: 11 }}
                    axisLine={{ stroke: 'rgba(255,255,255,0.14)' }}
                    tickLine={false}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    tick={{ fill: '#A9A39A', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={38}
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#131316',
                      border: '1px solid rgba(255,255,255,0.24)',
                      borderRadius: '6px',
                      fontSize: '12px',
                      color: '#F7F5F0',
                    }}
                    formatter={(val) => [`${Number(val ?? 0).toLocaleString('en-IN')} tickets`, 'Volume']}
                  />
                  <Bar dataKey="tickets" fill="#FF5B1F" radius={[3, 3, 0, 0]} maxBarSize={28} />
                </BarChart>
              ) : (
                <LineChart data={dailySeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="rgba(255,255,255,0.1)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#A9A39A', fontSize: 11 }}
                    axisLine={{ stroke: 'rgba(255,255,255,0.14)' }}
                    tickLine={false}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    tick={{ fill: '#A9A39A', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={50}
                    tickFormatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#131316',
                      border: '1px solid rgba(255,255,255,0.24)',
                      borderRadius: '6px',
                      fontSize: '12px',
                      color: '#F7F5F0',
                    }}
                    formatter={(val) => [
                      `₹${Number(val ?? 0).toLocaleString('en-IN')}`,
                      METRIC_LABELS[metric],
                    ]}
                  />
                  <Line
                    type="linear"
                    dataKey={metric}
                    stroke="#E9FF3D"
                    strokeWidth={2.5}
                    dot={false}
                    activeDot={{ r: 4, fill: '#FF5B1F' }}
                  />
                </LineChart>
              )}
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-poster text-xl text-[var(--fg)]">REVENUE MIX</h2>
              <Link
                href="/admin/finance"
                className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[var(--acid)] uppercase hover:underline"
              >
                Finance <ArrowUpRight className="size-3.5" />
              </Link>
            </div>
            <div className="mt-4 space-y-4">
              {revenueMix.map((row, idx) => {
                const share =
                  totalMixPaise > 0 ? Math.round((row.amountPaise / totalMixPaise) * 100) : 0
                return (
                  <div key={row.source} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-semibold text-[var(--fg)]">{row.source}</span>
                      <span className="num font-bold text-[var(--fg)]">
                        {moneyAlways(row.amountPaise)}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-raised)]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(share, row.amountPaise > 0 ? 4 : 0)}%`,
                          backgroundColor: idx === 0 ? '#FF5B1F' : idx === 1 ? '#E9FF3D' : '#A9A39A',
                        }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="mt-4 border-t border-[var(--line)] pt-3 text-xs text-[var(--fg-muted)]">
            <div className="flex items-center justify-between">
              <span>Pending payout hold</span>
              <span className="num font-bold text-[var(--acid)]">
                {moneyAlways(stats.pendingPayoutsPaise)}
              </span>
            </div>
          </div>
        </Panel>
      </div>

      {/* Three Operational Queues */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel className="flex flex-col">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-[var(--orange)]" />
              <h2 className="font-poster text-lg text-[var(--fg)]">KYC QUEUE</h2>
            </div>
            <Link href="/admin/clubs" className="font-mono text-xs text-[var(--acid)] uppercase">
              All →
            </Link>
          </div>
          <div className="divide-y divide-[var(--line)]">
            {pendingClubs.length === 0 && pendingHosts.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--fg-muted)]">
                All clubs &amp; hosts verified.
              </p>
            ) : (
              <>
                {pendingClubs.map((club) => (
                  <div key={club.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[var(--fg)]">{club.name}</p>
                      <p className="truncate text-xs text-[var(--fg-muted)]">Club · {club.area}</p>
                    </div>
                    <Button
                      size="sm"
                      variant="primary"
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
                      <p className="truncate text-sm font-bold text-[var(--fg)]">
                        {host.display_name}
                      </p>
                      <p className="truncate text-xs text-[var(--fg-muted)]">
                        Host · {host.instagram || host.area}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="primary"
                      loading={busyId === host.id}
                      onClick={() =>
                        quickAction(
                          host.id,
                          { action: 'host-action', userId: host.id, operation: 'approve' },
                          `Verified ${host.display_name}`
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

        <Panel className="flex flex-col">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Flag className="size-4 text-[#FF3355]" />
              <h2 className="font-poster text-lg text-[var(--fg)]">REPORTS</h2>
            </div>
            <Link href="/admin/reports" className="font-mono text-xs text-[var(--acid)] uppercase">
              All →
            </Link>
          </div>
          <div className="divide-y divide-[var(--line)]">
            {openReports.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--fg-muted)]">No open reports.</p>
            ) : (
              openReports.map((rep) => (
                <div key={rep.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[var(--fg)]">{rep.reason}</p>
                    <p className="truncate text-xs text-[var(--fg-muted)]">
                      {rep.event_title || rep.club_name || rep.target_user_name || 'Platform'}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    loading={busyId === rep.id}
                    onClick={() =>
                      quickAction(
                        rep.id,
                        { action: 'report-action', reportId: rep.id, operation: 'resolve' },
                        `Resolved ${rep.id}`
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

        <Panel className="flex flex-col">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="size-4 text-[var(--acid)]" />
              <h2 className="font-poster text-lg text-[var(--fg)]">PAYOUTS</h2>
            </div>
            <Link href="/admin/finance" className="font-mono text-xs text-[var(--acid)] uppercase">
              All →
            </Link>
          </div>
          <div className="divide-y divide-[var(--line)]">
            {pendingPayouts.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--fg-muted)]">No payouts waiting.</p>
            ) : (
              pendingPayouts.map((pay) => (
                <div key={pay.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[var(--fg)]">
                      {pay.club_name || pay.recipient_name}
                    </p>
                    <p className="num truncate text-xs text-[var(--acid)]">
                      {moneyAlways(pay.amount_paise)} · {pay.status}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="primary"
                    loading={busyId === pay.id}
                    onClick={() =>
                      quickAction(
                        pay.id,
                        { action: 'payout-action', payoutId: pay.id, operation: 'approve' },
                        `Approved ${pay.id}`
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

      {/* Card-ified Recent Audit Activity */}
      <Panel className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-poster text-xl text-[var(--fg)]">RECENT AUDIT LOG</h2>
          <Link
            href="/admin/reports?tab=audit"
            className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[var(--acid)] uppercase hover:underline"
          >
            Full log <ArrowUpRight className="size-3.5" />
          </Link>
        </div>

        <div className="grid gap-2 md:grid-cols-2">
          {recentActivity.map((row) => (
            <div
              key={`${row.source ?? 'audit'}-${row.id}`}
              className="flex items-center justify-between gap-3 rounded-[4px] border border-[var(--line)] bg-[var(--bg)] p-3"
            >
              <div className="min-w-0">
                <p className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-[var(--fg)]">
                  <CheckCircle2 className="size-3.5 shrink-0 text-[var(--acid)]" />
                  <span className="truncate">{row.action}</span>
                </p>
                <p className="truncate text-xs text-[var(--fg-muted)]">
                  {row.actor_name || 'System'} · {row.entity_type}:{row.entity_id.slice(0, 12)}
                </p>
              </div>
              <span
                className="num shrink-0 text-xs text-[var(--fg-muted)]"
                title={formatISTDate(row.created_at)}
              >
                {formatRelativeOrIST(row.created_at)}
              </span>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  )
}
