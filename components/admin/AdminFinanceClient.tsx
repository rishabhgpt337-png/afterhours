'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Check, MoreHorizontal, RotateCcw, Search, SlidersHorizontal } from 'lucide-react'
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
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
  const [activePayout, setActivePayout] = useState<AdminPayoutRow | null>(null)
  const [activeOrder, setActiveOrder] = useState<AdminOrderRow | null>(null)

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
        title: operation === 'approve' ? 'Mock settlement recorded' : `Payout marked ${operation}`,
        variant: 'success',
      })
      setActivePayout(null)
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
        description: `Order ${orderId} refunded.`,
        variant: 'success',
      })
      setActiveOrder(null)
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
      <StatStrip columns={4}>
        <StatCard
          bordered={false}
          lead
          label="Confirmed GMV"
          value={moneyAlways(stats.totalGmvPaise)}
          delta={`${orders.filter((o) => o.status === 'confirmed').length} confirmed`}
        />
        <StatCard
          bordered={false}
          label="Commission"
          value={moneyAlways(stats.platformRevenuePaise)}
          delta={`${(config.default_commission_bps / 100).toFixed(1)}% host / ${(config.club_commission_bps / 100).toFixed(1)}% club`}
          deltaTone="positive"
        />
        <StatCard
          bordered={false}
          label="Club & host MRR"
          value={moneyAlways(stats.subscriptionMrrPaise)}
          delta="Recurring plans"
        />
        <StatCard
          bordered={false}
          label="Gateway fee"
          value={moneyAlways(stats.gatewayPassThroughPaise)}
          delta={`${(config.gateway_fee_bps / 100).toFixed(2)}% rate`}
        />
      </StatStrip>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel className="lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-poster text-xl text-[var(--fg)]">REVENUE BREAKDOWN</h2>
              <p className="text-xs text-[var(--fg-muted)]">Commission &amp; subscriptions (INR)</p>
            </div>
            <Link href="/admin/settings">
              <Button size="sm" variant="outline">
                <SlidersHorizontal className="size-3.5" />
                Edit rates
              </Button>
            </Link>
          </div>
          <div className="h-[200px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={revenueMix} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.1)" vertical={false} />
                <XAxis
                  dataKey="source"
                  tick={{ fill: '#A9A39A', fontSize: 11 }}
                  axisLine={{ stroke: 'rgba(255,255,255,0.14)' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#A9A39A', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={54}
                  tickFormatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                  contentStyle={{
                    backgroundColor: '#131316',
                    border: '1px solid rgba(255,255,255,0.24)',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#F7F5F0',
                  }}
                  formatter={(val) => [`₹${Number(val ?? 0).toLocaleString('en-IN')}`, 'Revenue']}
                />
                <Bar dataKey="amountInr" fill="#FF5B1F" radius={[3, 3, 0, 0]} maxBarSize={56} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="flex flex-col justify-between">
          <div>
            <h2 className="font-poster text-xl text-[var(--fg)]">ACTIVE FEE SCHEDULE</h2>
            <dl className="mt-4 divide-y divide-[var(--line)] text-xs">
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[var(--fg-muted)]">Host commission</dt>
                <dd className="num font-bold text-[var(--fg)]">
                  {(config.default_commission_bps / 100).toFixed(2)}%
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[var(--fg-muted)]">Club commission</dt>
                <dd className="num font-bold text-[var(--fg)]">
                  {(config.club_commission_bps / 100).toFixed(2)}%
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[var(--fg-muted)]">Gateway rate</dt>
                <dd className="num font-bold text-[var(--fg)]">
                  {(config.gateway_fee_bps / 100).toFixed(2)}%
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[var(--fg-muted)]">Hold window</dt>
                <dd className="num font-bold text-[var(--fg)]">{config.payout_hold_hours}h</dd>
              </div>
            </dl>
          </div>
          <div className="mt-4 border-t border-[var(--line)] pt-3 text-xs text-[var(--fg-muted)]">
            Payouts held:{' '}
            <span className="num font-bold text-[var(--acid)]">
              {moneyAlways(stats.pendingPayoutsPaise)}
            </span>
          </div>
        </Panel>
      </div>

      <Panel className="space-y-2">
        <Link href="/host/safety" className="text-[#ff70b9]">Review paid events and disputes →</Link>
        <p className="text-sm text-white/70">Live payouts and refunds are unavailable. Release requires independent attendance, venue proof, cleared disputes, reconciled receipts and at least 48 hours after the event ends.</p>
      </Panel>
      <Tabs defaultValue="payouts">
        <TabsList variant="pill">
          <TabsTrigger value="payouts">Payouts ({payouts.length})</TabsTrigger>
          <TabsTrigger value="orders">Orders ({orders.length})</TabsTrigger>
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
              {filteredPayouts.length} payout entries
            </p>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {filteredPayouts.map((p) => (
              <div
                key={p.id}
                className="flex flex-col justify-between gap-3 rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold text-[var(--fg)]">{p.club_name || p.recipient_name}</p>
                      {payoutBadge(p.status)}
                    </div>
                    <p className="text-xs capitalize text-[var(--fg-muted)]">
                      {p.recipient_type} · {p.recipient_name}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setActivePayout(p)}
                    aria-label={`Manage payout ${p.id}`}
                  >
                    <MoreHorizontal className="size-4" />
                  </Button>
                </div>

                <div className="flex items-center justify-between border-t border-[var(--line)] pt-2.5 text-xs">
                  <span className="num text-[var(--fg-muted)]">
                    {p.hold_until ? `Hold until ${formatISTDate(p.hold_until, { short: true })}` : p.order_id || '—'}
                  </span>
                  <span className="num text-base font-extrabold text-[var(--acid)]">
                    {moneyAlways(p.amount_paise)}
                  </span>
                </div>
              </div>
            ))}
          </div>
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
            <p className="num text-xs text-[var(--fg-muted)]">{filteredOrders.length} orders</p>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {filteredOrders.map((o) => (
              <div
                key={o.id}
                className="flex flex-col justify-between gap-3 rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="num text-xs font-bold text-[var(--fg)]">{o.id}</span>
                      {orderBadge(o.status)}
                    </div>
                    <p className="mt-1 truncate text-sm font-semibold text-[var(--fg)]">
                      {o.event_title || o.club_name || 'Subscription'}
                    </p>
                    <p className="text-xs text-[var(--fg-muted)]">
                      {o.buyer_name} · {o.quantity}× · {formatISTDate(o.created_at, { short: true })}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setActiveOrder(o)}
                    aria-label={`Manage order ${o.id}`}
                  >
                    <MoreHorizontal className="size-4" />
                  </Button>
                </div>

                <div className="flex items-center justify-between border-t border-[var(--line)] pt-2.5 text-xs">
                  <span className="num text-[var(--fg-muted)]">
                    Fee {moneyAlways(o.platform_fee_paise)}
                  </span>
                  <span className="num text-base font-extrabold text-[var(--acid)]">
                    {moneyAlways(o.total_paise)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      {/* Payout Action Sheet */}
      <Sheet open={Boolean(activePayout)} onOpenChange={(open) => !open && setActivePayout(null)}>
        <SheetContent side="bottom">
          {activePayout ? (
            <>
              <SheetHeader>
                <SheetTitle>{activePayout.club_name || activePayout.recipient_name}</SheetTitle>
                <SheetDescription>
                  {activePayout.id} · {moneyAlways(activePayout.amount_paise)}
                </SheetDescription>
              </SheetHeader>
              <div className="grid gap-2.5">
                {activePayout.status === 'on_hold' || activePayout.status === 'pending' ? (
                  <Button
                    variant="primary"
                    fullWidth
                    disabled
                    loading={busyId === activePayout.id}
                    onClick={() => void handlePayout(activePayout.id, 'approve')}
                  >
                    <Check className="size-4" />
                    Payouts unavailable
                  </Button>
                ) : null}
                {activePayout.status === 'pending' ? (
                  <Button
                    variant="outline"
                    fullWidth
                    disabled
                    loading={busyId === activePayout.id}
                    onClick={() => void handlePayout(activePayout.id, 'hold')}
                  >
                    Place On Hold
                  </Button>
                ) : null}
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>

      {/* Order Action Sheet */}
      <Sheet open={Boolean(activeOrder)} onOpenChange={(open) => !open && setActiveOrder(null)}>
        <SheetContent side="bottom">
          {activeOrder ? (
            <>
              <SheetHeader>
                <SheetTitle>Order {activeOrder.id}</SheetTitle>
                <SheetDescription>
                  {activeOrder.buyer_name} · {moneyAlways(activeOrder.total_paise)}
                </SheetDescription>
              </SheetHeader>
              <div className="space-y-3 text-sm">
                <p className="text-[var(--fg-muted)]">
                  Event: <strong className="text-[var(--fg)]">{activeOrder.event_title || activeOrder.club_name || 'Subscription'}</strong>
                </p>
                <p className="num text-xs text-[var(--fg-muted)]">
                  Platform fee: {moneyAlways(activeOrder.platform_fee_paise)} · Organizer net:{' '}
                  {moneyAlways(activeOrder.organizer_net_paise)}
                </p>
                {activeOrder.status === 'confirmed' ? (
                  <Button
                    variant="destructive"
                    fullWidth
                    disabled
                    loading={busyId === activeOrder.id}
                    onClick={() => void handleRefund(activeOrder.id)}
                  >
                    <RotateCcw className="size-4" />
                    Refunds unavailable
                  </Button>
                ) : (
                  <p className="text-xs text-[var(--fg-muted)]">Order is {activeOrder.status}.</p>
                )}
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  )
}
