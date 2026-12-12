'use client'

import Link from 'next/link'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ArrowLeft } from 'lucide-react'
import { DashboardShell } from '@/components/layout/DashboardShell'
import { Button } from '@/components/ui/button'
import { StatCard, StatStrip } from '@/components/ui/stat-card'
import type { HostEventRow } from '@/lib/dashboard-data'
import { formatISTDate, moneyAlways, type Club, type Profile } from '@/lib/types'
import { getClubNavItems } from './ClubOverviewClient'

export interface ClubAnalyticsClientProps {
  user: Profile
  demoMode: boolean
  clubs: Club[]
  events: HostEventRow[]
  salesSeries: Array<{ date: string; gross_inr: number; tickets: number }>
  eventRevenue: Array<{ name: string; revenue_inr: number; tickets: number }>
  tierSplit: Array<{ name: string; count: number; revenue_inr: number }>
  funnel: { confirmed_tickets: number; checked_in: number }
}

const ACCENT_HEX = '#9d6bff'
const GRID_STROKE = '#2b2b2b'
const AXIS_TEXT = '#888888'

export function ClubAnalyticsClient({
  user,
  demoMode,
  clubs,
  events,
  salesSeries,
  eventRevenue,
  tierSplit,
  funnel,
}: ClubAnalyticsClientProps) {
  const totalGrossPaise = events.reduce((s, e) => s + e.gross_paise, 0)
  const totalNetPaise = events.reduce((s, e) => s + e.net_paise, 0)
  const totalSold = events.reduce((s, e) => s + e.sold_count, 0)
  const checkInRate =
    funnel.confirmed_tickets > 0
      ? Math.round((funnel.checked_in / funnel.confirmed_tickets) * 100)
      : 0

  const maxTierRevenue = Math.max(1, ...tierSplit.map((t) => t.revenue_inr))

  return (
    <DashboardShell
      workspace="club"
      title="Club Analytics"
      subtitle={`${clubs.map((c) => c.name).join(', ')} · Sales, check-in funnel, and tier mix`}
      navItems={getClubNavItems(0)}
      user={{ name: user.display_name, avatar: user.avatar, role: user.role }}
      demoMode={demoMode}
      actions={
        <Link href="/club">
          <Button size="sm" variant="outline">
            <ArrowLeft aria-hidden="true" className="size-3.5" />
            Club Portal
          </Button>
        </Link>
      }
    >
      <div className="grid gap-6">
        <StatStrip columns={4}>
          <StatCard label="Gross sales" value={moneyAlways(totalGrossPaise)} lead />
          <StatCard label="Net club earnings" value={moneyAlways(totalNetPaise)} />
          <StatCard label="Passes sold" value={totalSold.toLocaleString('en-IN')} />
          <StatCard
            label="Door check-in rate"
            value={`${checkInRate}%`}
            delta={`${funnel.checked_in} of ${funnel.confirmed_tickets} issued passes`}
          />
        </StatStrip>

        {/* Charts Row 1: Sales Over Time + Revenue by Event */}
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
            <div className="mb-4 flex items-baseline justify-between">
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--fg)]">
                  Sales Over Time
                </h2>
                <p className="text-xs text-[var(--fg-muted)]">Daily confirmed revenue (INR)</p>
              </div>
              <span className="num text-xs text-[var(--fg-muted)]">
                {salesSeries.length} active days
              </span>
            </div>
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={salesSeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke={GRID_STROKE} vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fill: AXIS_TEXT, fontSize: 11 }}
                    axisLine={{ stroke: GRID_STROKE }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: AXIS_TEXT, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={54}
                    tickFormatter={(v) => `₹${Math.round(Number(v) / 1000)}k`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#111111',
                      border: '1px solid #2e2e2e',
                      borderRadius: '6px',
                      fontSize: '12px',
                      color: '#ffffff',
                    }}
                    formatter={(val) => [`₹${Number(val ?? 0).toLocaleString('en-IN')}`, 'Gross']}
                  />
                  <Area
                    type="linear"
                    dataKey="gross_inr"
                    stroke={ACCENT_HEX}
                    strokeWidth={2}
                    fill={ACCENT_HEX}
                    fillOpacity={0.12}
                    dot={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
            <div className="mb-4 flex items-baseline justify-between">
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--fg)]">
                  Revenue by Event
                </h2>
                <p className="text-xs text-[var(--fg-muted)]">Gross INR per club night</p>
              </div>
              <span className="num text-xs text-[var(--fg-muted)]">
                {eventRevenue.length} events
              </span>
            </div>
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={eventRevenue} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke={GRID_STROKE} vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: AXIS_TEXT, fontSize: 11 }}
                    axisLine={{ stroke: GRID_STROKE }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: AXIS_TEXT, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={54}
                    tickFormatter={(v) => `₹${Math.round(Number(v) / 1000)}k`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#111111',
                      border: '1px solid #2e2e2e',
                      borderRadius: '6px',
                      fontSize: '12px',
                      color: '#ffffff',
                    }}
                    formatter={(val) => [`₹${Number(val ?? 0).toLocaleString('en-IN')}`, 'Revenue']}
                  />
                  <Bar dataKey="revenue_inr" fill={ACCENT_HEX} radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>

        {/* Row 2: Check-in Funnel + Tier Split */}
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="grid gap-4 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--fg)]">
                Check-In Funnel
              </h2>
              <p className="text-xs text-[var(--fg-muted)]">
                Confirmed QR passes vs scanned at club gates
              </p>
            </div>

            <div className="grid gap-3">
              <div className="grid gap-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-[var(--fg-muted)]">Confirmed passes</span>
                  <span className="num font-medium text-[var(--fg)]">
                    {funnel.confirmed_tickets}
                  </span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-[var(--bg-raised)]">
                  <div className="h-full w-full rounded-full bg-[#666666]" />
                </div>
              </div>

              <div className="grid gap-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-[var(--fg-muted)]">Checked in at door</span>
                  <span className="num font-medium text-[var(--fg)]">
                    {funnel.checked_in} ({checkInRate}%)
                  </span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-[var(--bg-raised)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent)]"
                    style={{ width: `${checkInRate}%` }}
                  />
                </div>
              </div>
            </div>
          </section>

          <section className="grid gap-4 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--fg)]">
                Tier Mix Breakdown
              </h2>
              <p className="text-xs text-[var(--fg-muted)]">
                Early Bird, Regular, VIP Passes &amp; VIP Tables
              </p>
            </div>

            {tierSplit.length === 0 ? (
              <p className="text-xs text-[var(--fg-muted)]">No confirmed tier sales yet.</p>
            ) : (
              <div className="grid gap-3">
                {tierSplit.map((tier) => {
                  const widthPct = Math.max(4, Math.round((tier.revenue_inr / maxTierRevenue) * 100))
                  return (
                    <div key={tier.name} className="grid gap-1">
                      <div className="flex items-baseline justify-between text-xs">
                        <span className="font-medium text-[var(--fg)]">{tier.name}</span>
                        <span className="num text-[var(--fg-muted)]">
                          {tier.count} orders · ₹{tier.revenue_inr.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-raised)]">
                        <div
                          className="h-full rounded-full bg-[var(--accent)]"
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        </div>

        {/* Period Detail Table */}
        <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)]">
          <div className="border-b border-[var(--border)] px-5 py-4">
            <h2 className="font-display text-base font-semibold text-[var(--fg)]">
              Event Performance Ledger
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-xs font-normal text-[var(--fg-muted)]">
                  <th className="px-5 py-2.5 font-normal">Event</th>
                  <th className="px-4 py-2.5 font-normal">Date (IST)</th>
                  <th className="num px-4 py-2.5 font-normal">Sold</th>
                  <th className="num px-4 py-2.5 font-normal">Checked In</th>
                  <th className="num px-4 py-2.5 font-normal">Gross</th>
                  <th className="num px-4 py-2.5 font-normal">Fees</th>
                  <th className="num px-5 py-2.5 font-normal">Net</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {events.map((ev) => (
                  <tr key={ev.id} className="hover:bg-[var(--bg-raised)]/40">
                    <td className="px-5 py-3 font-medium text-[var(--fg)]">
                      <Link href={`/club/events/${ev.id}`} className="hover:underline">
                        {ev.title}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--fg-muted)] whitespace-nowrap">
                      {formatISTDate(ev.starts_at, { short: true })}
                    </td>
                    <td className="num px-4 py-3 text-[var(--fg)]">{ev.sold_count}</td>
                    <td className="num px-4 py-3 text-[var(--fg-muted)]">{ev.checked_in_count}</td>
                    <td className="num px-4 py-3 text-[var(--fg)]">{moneyAlways(ev.gross_paise)}</td>
                    <td className="num px-4 py-3 text-[var(--fg-muted)]">
                      {moneyAlways(ev.platform_fee_paise)}
                    </td>
                    <td className="num px-5 py-3 font-medium text-[var(--fg)]">
                      {moneyAlways(ev.net_paise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </DashboardShell>
  )
}
