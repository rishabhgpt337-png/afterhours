'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Check, RotateCcw, Search, SlidersHorizontal } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { StatCard, StatStrip } from '@/components/ui/stat-card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useToast } from '@/components/ui/toast'
import { formatISTDate, moneyAlways } from '@/lib/types'
import { postAdminAction } from './admin-client-api'
import type { AdminFinancePayload, AdminOrderRow, AdminPayoutRow } from './admin-types'

function payoutBadge(status: AdminPayoutRow['status']) {
  if (status === 'processed') return <Badge variant="success">Processed</Badge>
  if (status === 'on_hold') return <Badge variant="warning">On Hold</Badge>
  if (status === 'pending') return <Badge variant="info">Pending</Badge>
  if (status === 'reversed') return <Badge variant="default">Reversed</Badge>
  return <Badge variant="destructive">Failed</Badge>
}

function orderBadge(status: AdminOrderRow['status']) {
  if (status === 'confirmed') return <Badge variant="success">Confirmed</Badge>
  if (status === 'refunded') return <Badge variant="default">Refunded</Badge>
  if (status === 'pending' || status === 'approved') return <Badge variant="info">{status}</Badge>
  if (status === 'requested') return <Badge variant="warning">Requested</Badge>
  return <Badge variant="destructive">{status}</Badge>
}

export function AdminFinanceClient({ data }: { data: AdminFinancePayload }) {
  const router = useRouter()
  const { toast } = useToast()
  const [payoutFilter, setPayoutFilter] = useState<string>('all')
  const [orderQuery, setOrderQuery] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  const { stats, revenueMix, payouts, orders, config } = data

  const filteredPayouts = useMemo(
    () => payouts.filter((p) => payoutFilter === 'all' || p.status === payoutFilter),
    [payouts, payoutFilter]
  )

  const filteredOrders = useMemo(() => {
    const q = orderQuery.trim().toLowerCase()
    if (!q) return orders
    return orders.filter(
      (o) =>
        o.id.toLowerCase().includes(q) ||
        o.buyer_name.toLowerCase().includes(q) ||
        (o.event_title || '').toLowerCase().includes(q) ||
        (o.club_name || '').toLowerCase().includes(q)
    )
  }, [orders, orderQuery])

  async function handlePayout(payoutId: string, operation: 'approve' | 'fail' | 'hold') {
    setBusyId(payoutId)
    try {
      await postAdminAction({ action: 'payout-action', payoutId, operation })
      toast({
        title: operation === 'approve' ? 'Payout released' : `Payout marked ${operation}`,
        variant: 'success',
      })
      router.refresh()
    } catch (err) {
      toast({
        title: 'Payout update failed',
        description: err instanceof Error ? err.message : 'Unable to update payout.',
        variant: 'destructive',
      })
    } finally {
      setBusyId(null)
    }
  }

  async function handleRefund(orderId: string) {
    setBusyId(orderId)
    try {
      await postAdminAction({ action: 'refund-order', orderId })
      toast({
        title: 'Refund issued',
        description: `Order ${orderId} refunded and inventory/payouts updated.`,
        variant: 'success',
      })
      router.refresh()
    } catch (err) {
      toast({
        title: 'Refund failed',
        description: err instanceof Error ? err.message : 'Unable to refund order.',
        variant: 'destructive',
      })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-6">
      {/* Financial KPIs */}
      <StatStrip columns={4}>
        <StatCard
          bordered={false}
          lead
          label="Confirmed GMV"
          value={moneyAlways(stats.totalGmvPaise)}
          delta={`${orders.filter((o) => o.status === 'confirmed').length} confirmed orders`}
        />
        <StatCard
          bordered={false}
          label="Commission revenue"
          value={moneyAlways(stats.platformRevenuePaise)}
          delta={`${(config.default_commission_bps / 100).toFixed(1)}% host / ${(config.club_commission_bps / 100).toFixed(1)}% club`}
          deltaTone="positive"
        />
        <StatCard
          bordered={false}
          label="Club & host MRR"
          value={moneyAlways(stats.subscriptionMrrPaise)}
          delta="Active recurring subscriptions"
        />
        <StatCard
          bordered={false}
          label="Gateway pass-through"
          value={moneyAlways(stats.gatewayPassThroughPaise)}
          delta={`${(config.gateway_fee_bps / 100).toFixed(2)}% configured rate`}
        />
      </StatStrip>

      {/* Revenue Breakdown Chart + Fee Summary */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel className="lg:col-span-2">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--fg)]">Revenue breakdown</h2>
              <p className="text-xs text-[var(--fg-muted)]">
                Platform commission &amp; subscription revenue by source (INR)
              </p>
            </div>
            <Link href="/admin/settings">
              <Button size="sm" variant="outline" className="min-h-[34px]">
                <SlidersHorizontal className="size-3.5" />
                Edit rates
              </Button>
            </Link>
          </div>
          <div className="h-[200px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={revenueMix} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#222222" vertical={false} />
                <XAxis
                  dataKey="source"
                  tick={{ fill: '#888888', fontSize: 11 }}
                  axisLine={{ stroke: '#2a2a2a' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#888888', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                  tickFormatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`}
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
                  formatter={(val) => [`₹${Number(val ?? 0).toLocaleString('en-IN')}`, 'Revenue']}
                />
                <Bar dataKey="amountInr" fill="var(--accent)" radius={[3, 3, 0, 0]} maxBarSize={56} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-[var(--fg)]">Active fee schedule</h2>
            <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
              Live rates applied to new orders
            </p>
            <dl className="mt-4 divide-y divide-[var(--border)] text-xs">
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[var(--fg-muted)]">Default host commission</dt>
                <dd className="num font-mono text-[var(--fg)]">
                  {(config.default_commission_bps / 100).toFixed(2)}% ({config.default_commission_bps} bps)
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[var(--fg-muted)]">Club default commission</dt>
                <dd className="num font-mono text-[var(--fg)]">
                  {(config.club_commission_bps / 100).toFixed(2)}% ({config.club_commission_bps} bps)
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[var(--fg-muted)]">Gateway pass-through</dt>
                <dd className="num font-mono text-[var(--fg)]">
                  {(config.gateway_fee_bps / 100).toFixed(2)}% ({config.gateway_fee_bps} bps)
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[var(--fg-muted)]">Payout hold window</dt>
                <dd className="num font-mono text-[var(--fg)]">{config.payout_hold_hours}h post-event</dd>
              </div>
            </dl>
          </div>
          <div className="mt-4 border-t border-[var(--border)] pt-3 text-xs text-[var(--fg-muted)]">
            Payouts held: <span className="num font-mono text-[var(--fg)]">{moneyAlways(stats.pendingPayoutsPaise)}</span>
          </div>
        </Panel>
      </div>

      {/* Payouts & Orders Tabs */}
      <Tabs defaultValue="payouts">
        <TabsList variant="underline">
          <TabsTrigger value="payouts">
            Payout approval queue
            <span className="num text-xs text-[var(--fg-muted)]">({payouts.length})</span>
          </TabsTrigger>
          <TabsTrigger value="orders">
            Orders &amp; refunds
            <span className="num text-xs text-[var(--fg-muted)]">({orders.length})</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="payouts" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="w-48">
              <Select
                aria-label="Filter payouts by status"
                value={payoutFilter}
                onChange={(e) => setPayoutFilter(e.target.value)}
                options={[
                  { value: 'all', label: 'All payout statuses' },
                  { value: 'on_hold', label: 'On Hold' },
                  { value: 'pending', label: 'Pending' },
                  { value: 'processed', label: 'Processed' },
                  { value: 'reversed', label: 'Reversed' },
                  { value: 'failed', label: 'Failed' },
                ]}
              />
            </div>
            <p className="num text-xs text-[var(--fg-muted)]">
              Showing {filteredPayouts.length} payout entries
            </p>
          </div>

          <Panel className="overflow-hidden p-0">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-xs text-[var(--fg-muted)]">
                    <th className="px-5 py-3 font-medium">Recipient</th>
                    <th className="px-4 py-3 font-medium">Order / Transfer</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Hold until (IST)</th>
                    <th className="px-4 py-3 text-right font-medium">Net payout</th>
                    <th className="px-5 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {filteredPayouts.map((p) => {
                    const busy = busyId === p.id
                    return (
                      <tr key={p.id}>
                        <td className="px-5 py-3">
                          <p className="font-medium text-[var(--fg)]">
                            {p.club_name || p.recipient_name}
                          </p>
                          <p className="text-xs capitalize text-[var(--fg-muted)]">
                            {p.recipient_type} · {p.recipient_name}
                          </p>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-[var(--fg-muted)]">
                          <div>{p.order_id || '—'}</div>
                          {p.transfer_id ? (
                            <div className="text-[11px] text-[var(--fg)]">{p.transfer_id}</div>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">{payoutBadge(p.status)}</td>
                        <td className="px-4 py-3 text-xs text-[var(--fg-muted)] whitespace-nowrap">
                          {p.hold_until ? formatISTDate(p.hold_until, { short: true }) : '—'}
                        </td>
                        <td className="num px-4 py-3 text-right font-mono text-xs font-medium text-[var(--fg)]">
                          {moneyAlways(p.amount_paise)}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {p.status === 'on_hold' || p.status === 'pending' ? (
                              <Button
                                size="sm"
                                variant="inverted"
                                className="min-h-[34px] px-2.5"
                                disabled={busy}
                                onClick={() => handlePayout(p.id, 'approve')}
                              >
                                <Check className="size-3.5" />
                                Approve Payout
                              </Button>
                            ) : null}
                            {p.status === 'pending' ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="min-h-[34px] px-2.5"
                                disabled={busy}
                                onClick={() => handlePayout(p.id, 'hold')}
                              >
                                Hold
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

        <TabsContent value="orders" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="w-full sm:w-80">
              <Input
                aria-label="Search orders"
                placeholder="Search order ID, buyer, event, club"
                value={orderQuery}
                leadingIcon={<Search className="size-4" />}
                onChange={(e) => setOrderQuery(e.target.value)}
              />
            </div>
            <p className="num text-xs text-[var(--fg-muted)]">
              Showing {filteredOrders.length} recent orders
            </p>
          </div>

          <Panel className="overflow-hidden p-0">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-xs text-[var(--fg-muted)]">
                    <th className="px-5 py-3 font-medium">Order &amp; Buyer</th>
                    <th className="px-4 py-3 font-medium">Event / Club</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 text-right font-medium">Total</th>
                    <th className="px-4 py-3 text-right font-medium">Platform fee</th>
                    <th className="px-4 py-3 text-right font-medium">Net</th>
                    <th className="px-5 py-3 text-right font-medium">Refund</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {filteredOrders.map((o) => {
                    const busy = busyId === o.id
                    return (
                      <tr key={o.id}>
                        <td className="px-5 py-3">
                          <p className="font-mono text-xs font-medium text-[var(--fg)]">{o.id}</p>
                          <p className="text-xs text-[var(--fg-muted)]">
                            {o.buyer_name} · {o.quantity}x {o.order_type.replace('_', ' ')}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="max-w-[220px] truncate text-xs font-medium text-[var(--fg)]">
                            {o.event_title || o.club_name || 'Subscription'}
                          </p>
                          <p className="text-[11px] text-[var(--fg-muted)]">
                            {formatISTDate(o.created_at, { short: true })}
                          </p>
                        </td>
                        <td className="px-4 py-3">{orderBadge(o.status)}</td>
                        <td className="num px-4 py-3 text-right font-mono text-xs text-[var(--fg)]">
                          {moneyAlways(o.total_paise)}
                        </td>
                        <td className="num px-4 py-3 text-right font-mono text-xs text-[var(--fg-muted)]">
                          {moneyAlways(o.platform_fee_paise)}
                        </td>
                        <td className="num px-4 py-3 text-right font-mono text-xs text-[var(--fg)]">
                          {moneyAlways(o.organizer_net_paise)}
                        </td>
                        <td className="px-5 py-3 text-right">
                          {o.status === 'confirmed' ? (
                            <Button
                              size="sm"
                              variant="destructive"
                              className="min-h-[34px] px-2.5"
                              disabled={busy}
                              onClick={() => handleRefund(o.id)}
                            >
                              <RotateCcw className="size-3.5" />
                              Refund
                            </Button>
                          ) : (
                            <span className="text-xs text-[var(--fg-muted)]">—</span>
                          )}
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
